-- B5 notification delivery, announcement authorization and audit evidence.
-- Firebase credentials never enter this schema or any client bundle.

alter table public.channels drop constraint if exists channels_check;
alter table public.channels add constraint channels_check check (
  center_id is not null or batch_id is not null or name = 'Organization announcements'
);

alter table public.device_tokens add column if not exists revoked_at timestamptz;
alter table public.device_tokens add column if not exists last_error text;
alter table public.push_runs add column if not exists failed_count integer not null default 0;
alter table public.push_runs add column if not exists completed_at timestamptz;
alter table public.push_runs add constraint push_runs_counts_nonnegative check (sent_count >= 0 and failed_count >= 0);

create table if not exists public.notification_deliveries (
  id bigint generated always as identity primary key,
  push_run_id bigint not null references public.push_runs(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  token_hash text not null,
  state text not null check (state in ('sent', 'failed')),
  error_code text,
  attempted_at timestamptz not null default now(),
  unique(push_run_id, user_id, token_hash)
);
create index if not exists notification_deliveries_post_idx on public.notification_deliveries(post_id, state);
create index if not exists notification_deliveries_user_idx on public.notification_deliveries(user_id, attempted_at desc);

alter table public.notification_deliveries enable row level security;

create or replace function public.register_device(p_token_hash text, p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public, private, auth
as $$
begin
  if not private.current_user_active() then raise exception 'account_not_active' using errcode = '42501'; end if;
  if length(p_token_hash) not between 16 and 128 or length(p_token) > 4096 or p_platform not in ('android', 'web') then raise exception 'invalid_device'; end if;
  insert into public.device_tokens(user_id, token_hash, token, platform, revoked_at, last_error)
    values(auth.uid(), p_token_hash, p_token, p_platform, null, null)
    on conflict(user_id, token_hash) do update set token = excluded.token, platform = excluded.platform, updated_at = now(), revoked_at = null, last_error = null;
end;
$$;

create or replace function public.unregister_device(p_token_hash text)
returns void language plpgsql security definer set search_path = public, private, auth
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  delete from public.device_tokens where user_id = auth.uid() and token_hash = p_token_hash;
end;
$$;

create or replace function public.current_staff_context()
returns jsonb language plpgsql security definer set search_path = public, private, auth
as $$
declare v_role public.staff_role; v_center uuid;
begin
  if not private.is_staff_aal2() then raise exception 'staff_aal2_required' using errcode = '42501'; end if;
  select role, center_id into v_role, v_center from public.staff_members where user_id = auth.uid();
  if v_role is null then raise exception 'staff_required' using errcode = '42501'; end if;
  return jsonb_build_object('role', v_role, 'center_id', v_center);
end;
$$;

create or replace function public.create_announcement(
  p_title text,
  p_body text,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_publish_at timestamptz default now()
)
returns uuid language plpgsql security definer set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_channel_id uuid;
  v_post_id uuid;
begin
  if not private.is_staff_aal2() then raise exception 'staff_aal2_required' using errcode = '42501'; end if;
  if length(trim(coalesce(p_title, ''))) not between 1 and 200 or length(coalesce(p_body, '')) > 10000 then
    raise exception 'invalid_announcement';
  end if;
  if lower(concat(p_title, ' ', p_body)) ~ '(score|percentage|marks|full[_ ]?name|email|phone|birth[_ ]?date)' then
    raise exception 'personal_push_content_forbidden';
  end if;
  select s.role, s.center_id into v_role, v_actor_center from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then raise exception 'staff_required' using errcode = '42501'; end if;
  if v_role = 'in_charge' and (p_center_id is null or p_center_id is distinct from v_actor_center) then
    raise exception 'center_scope_denied' using errcode = '42501';
  end if;
  if p_batch_id is not null and not exists(select 1 from public.batches b where b.id = p_batch_id and (p_center_id is null or b.center_id = p_center_id)) then
    raise exception 'batch_center_mismatch';
  end if;
  if p_center_id is not null and not exists(select 1 from public.centers c where c.id = p_center_id) then
    raise exception 'center_not_found';
  end if;
  select c.id into v_channel_id from public.channels c
    where c.center_id is not distinct from p_center_id and c.batch_id is not distinct from p_batch_id
      and c.name = case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
    order by c.created_at limit 1;
  if v_channel_id is null then
    insert into public.channels(center_id, batch_id, name) values(p_center_id, p_batch_id, case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end)
      returning id into v_channel_id;
  end if;
  insert into public.posts(channel_id, title, body, publish_at, created_by)
    values(v_channel_id, trim(p_title), p_body, coalesce(p_publish_at, now()), auth.uid()) returning id into v_post_id;
  insert into public.audit_log(actor_id, action, detail)
    values(auth.uid(), 'create_announcement', jsonb_build_object('post_id', v_post_id, 'center_id', p_center_id, 'batch_id', p_batch_id, 'publish_at', p_publish_at));
  return v_post_id;
end;
$$;

create or replace function public.notification_stats(p_post_id uuid)
returns jsonb language plpgsql security definer set search_path = public, private, auth
as $$
declare
  v_channel public.channels;
  v_post public.posts;
  v_sent integer := 0;
  v_failed integer := 0;
  v_reached integer := 0;
  v_seen integer := 0;
  v_acknowledged integer := 0;
begin
  if not private.is_staff_aal2() then raise exception 'staff_aal2_required' using errcode = '42501'; end if;
  select * into v_post from public.posts where id = p_post_id;
  if not found then raise exception 'post_not_found'; end if;
  select * into v_channel from public.channels where id = v_post.channel_id;
  if not exists(select 1 from public.staff_members s where s.user_id = auth.uid() and (s.role = 'admin' or s.center_id = v_channel.center_id)) then
    raise exception 'center_scope_denied' using errcode = '42501';
  end if;
  select coalesce(sum(sent_count), 0), coalesce(sum(failed_count), 0) into v_sent, v_failed from public.push_runs where post_id = p_post_id;
  select count(distinct user_id) into v_reached from public.notification_deliveries where post_id = p_post_id and state = 'sent';
  select count(distinct r.user_id) into v_seen from public.channel_read r where r.channel_id = v_channel.id and r.last_seen_at >= v_post.publish_at;
  select count(distinct a.user_id) into v_acknowledged from public.post_ack a where a.post_id = p_post_id;
  return jsonb_build_object('sent', v_sent, 'reached', v_reached, 'failed', v_failed, 'seen', v_seen, 'acknowledged', v_acknowledged);
end;
$$;

revoke all on function public.unregister_device(text), public.current_staff_context(), public.create_announcement(text, text, uuid, uuid, timestamptz), public.notification_stats(uuid) from public, anon, authenticated;
grant execute on function public.unregister_device(text), public.current_staff_context(), public.create_announcement(text, text, uuid, uuid, timestamptz), public.notification_stats(uuid) to authenticated;
grant select on public.notification_deliveries to authenticated;
grant all privileges on public.notification_deliveries to service_role;

create policy notification_deliveries_staff_read on public.notification_deliveries for select to authenticated using (
  exists(select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin' and private.is_staff_aal2())
  or exists(
    select 1 from public.staff_members s
    join public.posts p on p.id = notification_deliveries.post_id
    join public.channels c on c.id = p.channel_id
    where s.user_id = auth.uid() and s.role = 'in_charge' and private.is_staff_aal2()
      and c.center_id = s.center_id
  )
);

