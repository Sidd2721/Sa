-- Non-R2 operations: pruning and center-stat refresh hooks.
create or replace function public.prune_old_login_events(p_before timestamptz default now() - interval '12 months')
returns bigint language plpgsql security definer set search_path = public, private, auth
as $$
declare v_count bigint;
begin
  if not exists(select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin' and private.is_staff_aal2()) then raise exception 'admin_aal2_required' using errcode = '42501'; end if;
  delete from public.login_events where created_at < p_before;
  get diagnostics v_count = row_count;
  insert into public.audit_log(actor_id, action, detail) values(auth.uid(), 'prune_login_events', jsonb_build_object('before', p_before, 'count', v_count));
  return v_count;
end;
$$;

create or replace function public.refresh_center_stats(p_week_start date)
returns void language sql security definer set search_path = public, private, auth
as $$
  insert into public.center_stats(center_id, week_start, eligible_count, average_percentage, filled_count)
  select p.center_id, p_week_start,
    count(*) filter (where not b.exclude_from_averages),
    case when count(*) filter (where not b.exclude_from_averages) < 5 then null else round(avg((c.score->>'percentage')::numeric) filter (where not b.exclude_from_averages), 2) end,
    count(distinct c.user_id)
  from public.profiles p
  left join public.batches b on b.id = p.batch_id
  left join public.cards c on c.user_id = p.user_id and c.card_date between p_week_start and p_week_start + 6
  where p.status = 'active' and p.center_id is not null
  group by p.center_id
  on conflict(center_id, week_start) do update set eligible_count = excluded.eligible_count, average_percentage = excluded.average_percentage, filled_count = excluded.filled_count, computed_at = now();
$$;

revoke all on function public.prune_old_login_events(timestamptz), public.refresh_center_stats(date) from public, anon, authenticated;
grant execute on function public.prune_old_login_events(timestamptz), public.refresh_center_stats(date) to authenticated;
