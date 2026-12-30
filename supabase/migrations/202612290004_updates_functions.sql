-- B5 updates write paths. Clients cannot write these tables directly.
create or replace function public.sync_posts(p_cursor timestamptz default null)
returns setof public.posts language sql stable security invoker set search_path = public
as $$
  select p.* from public.posts p
  where greatest(p.updated_at, p.publish_at) >= coalesce(p_cursor - interval '60 seconds', '-infinity'::timestamptz)
  order by greatest(p.updated_at, p.publish_at), p.id;
$$;

create or replace function public.acknowledge_post(p_post_id uuid)
returns void language plpgsql security definer set search_path = public, private, auth
as $$
begin
  if not private.current_user_active() then raise exception 'account_not_active' using errcode = '42501'; end if;
  if not exists(select 1 from public.posts p join public.channels c on c.id = p.channel_id join public.profiles me on me.user_id = auth.uid() where p.id = p_post_id and (c.center_id is null or c.center_id = me.center_id)) then raise exception 'post_scope_denied' using errcode = '42501'; end if;
  insert into public.post_ack(post_id, user_id) values(p_post_id, auth.uid()) on conflict(post_id, user_id) do update set acknowledged_at = now();
end;
$$;

create or replace function public.mark_channel_read(p_channel_id uuid, p_seen_at timestamptz default now())
returns void language plpgsql security definer set search_path = public, private, auth
as $$
begin
  if not private.current_user_active() then raise exception 'account_not_active' using errcode = '42501'; end if;
  insert into public.channel_read(channel_id, user_id, last_seen_at) values(p_channel_id, auth.uid(), p_seen_at) on conflict(channel_id, user_id) do update set last_seen_at = greatest(channel_read.last_seen_at, excluded.last_seen_at);
end;
$$;

create or replace function public.register_device(p_token_hash text, p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public, private, auth
as $$
begin
  if not private.current_user_active() then raise exception 'account_not_active' using errcode = '42501'; end if;
  if length(p_token_hash) not between 16 and 128 or length(p_token) > 4096 or p_platform not in ('android', 'web') then raise exception 'invalid_device'; end if;
  insert into public.device_tokens(user_id, token_hash, token, platform) values(auth.uid(), p_token_hash, p_token, p_platform)
    on conflict(user_id, token_hash) do update set token = excluded.token, platform = excluded.platform, updated_at = now();
end;
$$;

revoke all on function public.sync_posts(timestamptz), public.acknowledge_post(uuid), public.mark_channel_read(uuid, timestamptz), public.register_device(text, text, text) from public, anon, authenticated;
grant execute on function public.sync_posts(timestamptz), public.acknowledge_post(uuid), public.mark_channel_read(uuid, timestamptz), public.register_device(text, text, text) to authenticated;
grant execute on function public.sync_posts(timestamptz) to authenticated;
grant execute on function public.acknowledge_post(uuid) to authenticated;
grant execute on function public.mark_channel_read(uuid, timestamptz) to authenticated;
grant execute on function public.register_device(text, text, text) to authenticated;
