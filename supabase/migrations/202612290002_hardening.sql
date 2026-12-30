-- Additive hardening for the foundation schema. No score bands or syllabus content are invented.

create table public.devotee_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  from_date date not null,
  to_date date,
  center_id uuid not null references public.centers(id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (to_date is null or to_date >= from_date)
);
create index devotee_assignments_lookup_idx on public.devotee_assignments(user_id, from_date, to_date);

create table public.unlocked_dates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  card_date date not null,
  unlocked_by uuid not null references public.profiles(user_id) on delete restrict,
  reason text not null check (length(trim(reason)) between 2 and 500),
  created_at timestamptz not null default now(),
  unique(user_id, card_date)
);

create table public.profile_views (
  staff_id uuid not null references public.profiles(user_id) on delete cascade,
  devotee_id uuid not null references public.profiles(user_id) on delete cascade,
  view_date date not null,
  viewed_at timestamptz not null default now(),
  primary key(staff_id, devotee_id, view_date),
  check (staff_id <> devotee_id)
);

alter table public.devotee_assignments enable row level security;
alter table public.unlocked_dates enable row level security;
alter table public.profile_views enable row level security;

create or replace function private.can_access_center(p_center_id uuid)
returns boolean language sql stable security definer set search_path = public, private, auth
as $$
  select exists (
    select 1 from public.staff_members s
    join public.profiles p on p.user_id = s.user_id
    where s.user_id = auth.uid() and p.status = 'active'
      and (p.access_until is null or p.access_until >= (now() at time zone 'Asia/Kolkata')::date)
      and (s.role = 'admin' or s.center_id = p_center_id)
      and private.is_staff_aal2()
  );
$$;

create or replace function private.can_access_user(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public, private, auth
as $$
  select p_user_id = auth.uid() or exists (
    select 1 from public.profiles target
    join public.staff_members s on s.user_id = auth.uid()
    join public.profiles viewer on viewer.user_id = s.user_id
    where target.user_id = p_user_id and viewer.status = 'active'
      and (viewer.access_until is null or viewer.access_until >= (now() at time zone 'Asia/Kolkata')::date)
      and private.is_staff_aal2()
      and (s.role = 'admin' or s.center_id = target.center_id)
  );
$$;

create policy staff_members_self_or_admin on public.staff_members for select to authenticated using (
  user_id = auth.uid() or (private.is_staff_aal2() and exists(select 1 from public.staff_members me where me.user_id = auth.uid() and me.role = 'admin'))
);
create policy score_rules_active_read on public.score_rules for select to authenticated using (
  private.current_user_active() and exists(select 1 from public.profiles p where p.user_id = auth.uid() and p.batch_id = score_rules.batch_id)
  or private.can_access_center((select b.center_id from public.batches b where b.id = score_rules.batch_id))
);
create policy assignments_scoped_read on public.devotee_assignments for select to authenticated using (private.can_access_user(user_id));
create policy unlocked_dates_scoped_read on public.unlocked_dates for select to authenticated using (private.can_access_user(user_id));
create policy profile_views_staff_read on public.profile_views for select to authenticated using (staff_id = auth.uid() and private.is_staff_aal2());
create policy center_stats_scoped_read on public.center_stats for select to authenticated using (
  private.can_access_center(center_id) or exists(select 1 from public.profiles p where p.user_id = auth.uid() and p.center_id = center_stats.center_id and p.status = 'active')
);
create policy entry_revisions_scoped_read on public.entry_revisions for select to authenticated using (private.can_access_user(user_id));
create policy invitations_scoped_read on public.invitations for select to authenticated using (private.is_staff_aal2() and private.can_access_center(center_id));
create policy login_events_staff_read on public.login_events for select to authenticated using (private.can_access_user(user_id));
create policy channels_scoped_read on public.channels for select to authenticated using (
  private.current_user_active() and (center_id is null or exists(select 1 from public.profiles p where p.user_id = auth.uid() and p.center_id = channels.center_id) or private.can_access_center(center_id))
);
create policy posts_scoped_read on public.posts for select to authenticated using (
  exists(select 1 from public.channels c where c.id = posts.channel_id and (c.center_id is null or exists(select 1 from public.profiles p where p.user_id = auth.uid() and p.center_id = c.center_id and p.status = 'active') or private.can_access_center(c.center_id)))
);
create policy push_runs_admin_read on public.push_runs for select to authenticated using (
  exists(select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin' and private.is_staff_aal2())
);
create policy syllabus_progress_staff_read on public.syllabus_progress for select to authenticated using (private.can_access_user(user_id));

create or replace function private.required_fields_present(p_rules jsonb, p_entry jsonb)
returns boolean language sql immutable
as $$
  select coalesce((select bool_and(p_entry ? value) from jsonb_array_elements_text(coalesce(p_rules->'required_fields', '[]'::jsonb))), true);
$$;

create or replace function public.save_sadhana_entry(
  p_card_date date,
  p_entry jsonb,
  p_mark_complete boolean,
  p_client_version bigint default null
)
returns jsonb language plpgsql security definer set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
  v_center uuid;
  v_batch uuid;
  v_rules public.score_rules;
  v_card public.cards;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_complete boolean;
  v_score jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(p_entry) <> 'object' or jsonb_object_length(p_entry) > 40 then raise exception 'invalid_payload'; end if;
  select * into v_profile from public.profiles where user_id = auth.uid();
  if not found or v_profile.status <> 'active' or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  if p_card_date > v_today or p_card_date < v_today - 2 then
    if not exists(select 1 from public.unlocked_dates where user_id = auth.uid() and card_date = p_card_date) then raise exception 'date_locked' using errcode = '42501'; end if;
  end if;
  select a.center_id, a.batch_id into v_center, v_batch from public.devotee_assignments a
    where a.user_id = auth.uid() and a.from_date <= p_card_date and (a.to_date is null or a.to_date >= p_card_date)
    order by a.from_date desc limit 1;
  if v_center is null then v_center := v_profile.center_id; v_batch := v_profile.batch_id; end if;
  if v_center is null or v_batch is null then raise exception 'no_assignment' using errcode = '42501'; end if;
  select * into v_rules from public.score_rules r where r.batch_id = v_batch and r.effective_from <= p_card_date order by r.effective_from desc limit 1;
  if not found then raise exception 'score_rule_missing'; end if;
  v_complete := p_mark_complete and private.required_fields_present(v_rules.rules, p_entry);
  v_score := jsonb_build_object('blocked', true, 'reason', 'official_score_chart_missing', 'test_only', coalesce((v_rules.rules->>'test_only')::boolean, true));
  select * into v_card from public.cards where user_id = auth.uid() and card_date = p_card_date for update;
  if found then
    if p_client_version is not null and p_client_version <> v_card.client_version then raise exception 'stale_card' using errcode = '40001'; end if;
    if v_card.entry = p_entry and v_card.is_complete = v_complete then return jsonb_build_object('state', 'saved', 'id', v_card.id, 'version', v_card.client_version, 'score', v_card.score); end if;
    insert into public.entry_revisions(card_id, user_id, client_version, entry, score) values(v_card.id, auth.uid(), v_card.client_version, v_card.entry, v_card.score);
    update public.cards set entry = p_entry, score = v_score, is_complete = v_complete, client_version = v_card.client_version + 1,
      center_id = v_center, batch_id = v_batch, last_saved_at = now() where id = v_card.id returning * into v_card;
  else
    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, is_complete, client_version)
      values(auth.uid(), p_card_date, v_center, v_batch, p_entry, v_score, v_complete, 1) returning * into v_card;
  end if;
  update public.profiles set last_seen_at = now(), last_entry_date = greatest(coalesce(last_entry_date, p_card_date), p_card_date) where user_id = auth.uid();
  return jsonb_build_object('state', 'saved', 'id', v_card.id, 'version', v_card.client_version, 'is_complete', v_card.is_complete, 'score', v_card.score);
end;
$$;

create or replace function public.log_profile_view(p_devotee_id uuid)
returns void language plpgsql security definer set search_path = public, private, auth
as $$
declare v_day date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.is_staff_aal2() or not private.can_access_user(p_devotee_id) then raise exception 'staff_scope_denied' using errcode = '42501'; end if;
  insert into public.profile_views(staff_id, devotee_id, view_date) values(auth.uid(), p_devotee_id, v_day) on conflict do nothing;
end;
$$;

create or replace function public.clear_deleted_post()
returns trigger language plpgsql set search_path = public
as $$ begin if new.deleted_at is not null and old.deleted_at is null then new.title := '[deleted]'; new.body := ''; new.media_key := null; end if; return new; end $$;
create trigger posts_clear_deleted before update on public.posts for each row execute function public.clear_deleted_post();

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant select on public.legal_documents to anon, authenticated;
grant select on public.centers, public.batches, public.profiles, public.staff_members, public.invitations,
  public.consents, public.login_events, public.user_days, public.score_rules, public.cards,
  public.entry_revisions, public.center_stats, public.audit_log, public.channels, public.posts,
  public.post_ack, public.channel_read, public.device_tokens, public.syllabus_items,
  public.syllabus_progress, public.devotee_assignments, public.unlocked_dates, public.profile_views,
  public.push_runs to authenticated;
grant execute on function public.save_sadhana_entry(date, jsonb, boolean, bigint) to authenticated;
grant execute on function public.log_profile_view(uuid) to authenticated;
grant execute on function public.confirm_guardian(uuid, text, text) to authenticated;
grant execute on function private.current_user_active() to authenticated;
grant execute on function private.is_staff_aal2() to authenticated;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
