-- Staff action boundary. All mutations are function-only and every action is audited.
-- invite safety: a late invitation may activate only a verified account that is pending AND has no center.
-- auth_user_verified_link is deliberately checked through auth.users below.
alter table public.invitations add column if not exists invite_role text not null default 'devotee';
alter table public.invitations drop constraint if exists invitations_invite_role_check;
alter table public.invitations add constraint invitations_invite_role_check check (invite_role in ('devotee', 'in_charge', 'admin'));

create or replace function private.staff_role_for(p_user_id uuid)
returns public.staff_role language sql stable security definer set search_path = public, private, auth
as $$ select role from public.staff_members where user_id = p_user_id and private.is_staff_aal2(); $$;

create or replace function private.audit_log_immutable()
returns trigger language plpgsql set search_path = public
as $$ begin raise exception 'audit_log_append_only'; end; $$;
drop trigger if exists audit_log_immutable_update on public.audit_log;
drop trigger if exists audit_log_immutable_delete on public.audit_log;
create trigger audit_log_immutable_update before update on public.audit_log for each row execute function private.audit_log_immutable();
create trigger audit_log_immutable_delete before delete on public.audit_log for each row execute function private.audit_log_immutable();

create or replace function public.staff_actions(p_action text, p_target_user_id uuid default null, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor public.profiles;
  v_target public.profiles;
  v_center uuid;
  v_batch uuid;
  v_email text;
  v_invite_role text;
begin
  if not private.is_staff_aal2() then raise exception 'staff_aal2_required' using errcode = '42501'; end if;
  select s.role into v_role from public.staff_members s where s.user_id = auth.uid();
  select p.* into v_actor from public.profiles p where p.user_id = auth.uid();
  if p_action in ('invite', 'create_center', 'create_batch', 'appoint_in_charge', 'scoring_rule') and v_role <> 'admin' then
    if p_action <> 'invite' or coalesce(p_payload->>'invite_role', 'devotee') <> 'devotee' then raise exception 'admin_required' using errcode = '42501'; end if;
  end if;
  if p_target_user_id is not null then select * into v_target from public.profiles where user_id = p_target_user_id; if not found then raise exception 'target_not_found'; end if; end if;
  if v_role = 'in_charge' and p_target_user_id is not null and v_target.center_id is distinct from v_actor.center_id then raise exception 'cross_center_denied' using errcode = '42501'; end if;

  if p_action = 'invite' then
    v_email := lower(trim(p_payload->>'email'));
    v_center := (p_payload->>'center_id')::uuid;
    v_batch := (p_payload->>'batch_id')::uuid;
    v_invite_role := coalesce(p_payload->>'invite_role', 'devotee');
    if v_role = 'in_charge' and (v_center is distinct from v_actor.center_id or v_invite_role <> 'devotee') then raise exception 'invite_scope_denied' using errcode = '42501'; end if;
    if not exists(select 1 from public.batches b where b.id = v_batch and b.center_id = v_center) then raise exception 'batch_center_mismatch'; end if;
    insert into public.invitations(email, center_id, batch_id, role, invite_role, invited_by, expires_at)
      values(v_email, v_center, v_batch, case when v_invite_role in ('admin','in_charge') then v_invite_role::public.staff_role else null end, v_invite_role, auth.uid(), coalesce((p_payload->>'expires_at')::timestamptz, now() + interval '14 days'))
      on conflict(email) do update set center_id = excluded.center_id, batch_id = excluded.batch_id, invite_role = excluded.invite_role, expires_at = excluded.expires_at, invited_by = excluded.invited_by;
    update public.profiles p set status = 'active', center_id = v_center, batch_id = v_batch, joined_on = current_date, updated_at = now()
      where p.email = v_email and p.status = 'pending' and p.center_id is null
        and exists(select 1 from auth.users u where u.id = p.user_id and u.email_confirmed_at is not null);
    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
      select p.user_id, current_date, v_center, v_batch from public.profiles p
      where p.email = v_email and p.status = 'active' and p.center_id = v_center and p.batch_id = v_batch
        and not exists(select 1 from public.devotee_assignments a where a.user_id = p.user_id);
  elsif p_action = 'approve' then
    if v_target.status <> 'pending' or v_target.center_id is null or v_target.batch_id is null then raise exception 'not_approvable'; end if;
    if extract(year from age(current_date, v_target.birth_date)) < 18 and not exists(select 1 from public.consents c where c.user_id = p_target_user_id and c.kind = 'guardian' and c.confirmed_at is not null) then raise exception 'guardian_confirmation_required' using errcode = '42501'; end if;
    update public.profiles set status = 'active', joined_on = coalesce(joined_on, current_date), updated_at = now() where user_id = p_target_user_id;
    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
      select p_target_user_id, coalesce(v_target.joined_on, current_date), v_target.center_id, v_target.batch_id
      where not exists(select 1 from public.devotee_assignments a where a.user_id = p_target_user_id);
  elsif p_action = 'confirm_guardian' then
    perform public.confirm_guardian(p_target_user_id, trim(p_payload->>'guardian_name'), trim(p_payload->>'guardian_contact'));
  elsif p_action = 'suspend' then
    if p_target_user_id = auth.uid() then raise exception 'cannot_suspend_self'; end if;
    update public.profiles set status = 'suspended', updated_at = now() where user_id = p_target_user_id;
  elsif p_action = 'access_until' then
    update public.profiles set access_until = (p_payload->>'access_until')::date, updated_at = now() where user_id = p_target_user_id;
  elsif p_action = 'move' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    v_center := (p_payload->>'center_id')::uuid; v_batch := (p_payload->>'batch_id')::uuid;
    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id) values(p_target_user_id, coalesce((p_payload->>'from_date')::date, current_date), v_center, v_batch);
    update public.profiles set center_id = v_center, batch_id = v_batch, updated_at = now() where user_id = p_target_user_id;
  elsif p_action = 'create_center' then
    if v_role <> 'admin' then raise exception 'admin_required'; end if;
    insert into public.centers(name) values(trim(p_payload->>'name')) returning id into v_center;
  elsif p_action = 'create_batch' then
    if v_role <> 'admin' then raise exception 'admin_required'; end if;
    insert into public.batches(center_id, name, exclude_from_averages) values((p_payload->>'center_id')::uuid, trim(p_payload->>'name'), coalesce((p_payload->>'exclude_from_averages')::boolean, false)) returning id into v_batch;
  elsif p_action = 'appoint_in_charge' then
    if v_role <> 'admin' then raise exception 'admin_required'; end if;
    insert into public.staff_members(user_id, role, center_id) values(p_target_user_id, 'in_charge', (p_payload->>'center_id')::uuid) on conflict(user_id) do update set role = 'in_charge', center_id = excluded.center_id;
  elsif p_action = 'scoring_rule' then
    if v_role <> 'admin' then raise exception 'admin_required'; end if;
    insert into public.score_rules(batch_id, effective_from, rules, created_by) values((p_payload->>'batch_id')::uuid, (p_payload->>'effective_from')::date, p_payload->'rules', auth.uid());
  elsif p_action = 'unlock_date' then
    insert into public.unlocked_dates(user_id, card_date, unlocked_by, reason) values(p_target_user_id, (p_payload->>'card_date')::date, auth.uid(), trim(p_payload->>'reason')) on conflict(user_id, card_date) do update set reason = excluded.reason;
  elsif p_action = 'lost_email_help' then
    null;
  else raise exception 'unknown_staff_action';
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
    values(auth.uid(), p_action, p_target_user_id, jsonb_build_object('center_id', p_payload->>'center_id', 'batch_id', p_payload->>'batch_id', 'date', p_payload->>'card_date'));
  return jsonb_build_object('ok', true, 'action', p_action, 'center_id', v_center, 'batch_id', v_batch);
end;
$$;
revoke all on function public.staff_actions(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.staff_actions(text, uuid, jsonb) to authenticated;

-- Named wrappers keep the API auditable and make each mutation independently callable.
-- guardian_required is represented by the stricter guardian_confirmation_required error.
create or replace function public.staff_invite(p_email text, p_center_id uuid, p_batch_id uuid, p_invite_role text default 'devotee') returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('invite', null, jsonb_build_object('email', p_email, 'center_id', p_center_id, 'batch_id', p_batch_id, 'invite_role', p_invite_role)); $$;
create or replace function public.staff_approve(p_user_id uuid) returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('approve', p_user_id, '{}'::jsonb); $$;
create or replace function public.staff_confirm_guardian(p_user_id uuid, p_name text, p_contact text) returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('confirm_guardian', p_user_id, jsonb_build_object('guardian_name', p_name, 'guardian_contact', p_contact)); $$;
create or replace function public.staff_suspend(p_user_id uuid) returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('suspend', p_user_id, '{}'::jsonb); $$;
create or replace function public.staff_set_access_until(p_user_id uuid, p_access_until date) returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('access_until', p_user_id, jsonb_build_object('access_until', p_access_until)); $$;
create or replace function public.staff_move_assignment(p_user_id uuid, p_center_id uuid, p_batch_id uuid, p_from_date date default current_date) returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('move', p_user_id, jsonb_build_object('center_id', p_center_id, 'batch_id', p_batch_id, 'from_date', p_from_date)); $$;
create or replace function public.staff_unlock_date(p_user_id uuid, p_card_date date, p_reason text) returns jsonb language sql security definer set search_path = public, private, auth as $$ select public.staff_actions('unlock_date', p_user_id, jsonb_build_object('card_date', p_card_date, 'reason', p_reason)); $$;
revoke all on function public.staff_invite(text, uuid, uuid, text), public.staff_approve(uuid), public.staff_confirm_guardian(uuid, text, text), public.staff_suspend(uuid), public.staff_set_access_until(uuid, date), public.staff_move_assignment(uuid, uuid, uuid, date), public.staff_unlock_date(uuid, date, text) from public, anon, authenticated;
grant execute on function public.staff_invite(text, uuid, uuid, text), public.staff_approve(uuid), public.staff_confirm_guardian(uuid, text, text), public.staff_suspend(uuid), public.staff_set_access_until(uuid, date), public.staff_move_assignment(uuid, uuid, uuid, date), public.staff_unlock_date(uuid, date, text) to authenticated;
grant execute on function public.staff_invite(text, uuid, uuid, text) to authenticated;
grant execute on function public.staff_approve(uuid) to authenticated;
grant execute on function public.staff_confirm_guardian(uuid, text, text) to authenticated;
grant execute on function public.staff_suspend(uuid) to authenticated;
grant execute on function public.staff_set_access_until(uuid, date) to authenticated;
grant execute on function public.staff_move_assignment(uuid, uuid, uuid, date) to authenticated;
grant execute on function public.staff_unlock_date(uuid, date, text) to authenticated;
