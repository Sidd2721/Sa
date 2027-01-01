-- Allow staff_actions('approve') to assign center_id and batch_id for pending accounts
-- (e.g. Google sign-in users landing in pending with center_id = null, batch_id = null)
-- while preserving in_charge own-center scope, batch-center validation, and T13 guardian checks.

create or replace function public.staff_actions(
  p_target_user_id uuid,
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_target public.profiles;
  v_today date := private.ist_today();
  v_cur_week date := date_trunc('week', private.ist_today()::timestamp)::date;
  v_center uuid;
  v_batch uuid;
  v_from_date date;
  v_email text;
  v_invite_role text;
  v_invite_id uuid;
  v_target_user uuid;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if p_target_user_id is not null then
    select * into v_target from public.profiles where user_id = p_target_user_id;
    if not found then
      raise exception 'target_not_found' using errcode = 'P0002';
    end if;
    if v_role = 'in_charge'
       and not (p_action = 'approve' and v_target.status = 'pending' and v_target.center_id is null)
       and v_target.center_id is distinct from v_actor_center then
      raise exception 'cross_center_denied' using errcode = '42501';
    end if;
  end if;

  if p_action = 'invite' then
    v_email := lower(pg_catalog.btrim(coalesce(v_payload->>'email', '')));
    if v_email = '' or pg_catalog.length(v_email) > 320 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      raise exception 'invalid_email' using errcode = '22023';
    end if;
    v_center := private.try_uuid(v_payload->>'center_id');
    v_batch := private.try_uuid(v_payload->>'batch_id');
    if v_center is null or v_batch is null then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;
    v_invite_role := coalesce(nullif(pg_catalog.btrim(v_payload->>'invite_role'), ''), 'devotee');
    if v_invite_role not in ('devotee', 'in_charge', 'admin') then
      raise exception 'invalid_invite_role' using errcode = '22023';
    end if;
    if v_role = 'in_charge' and (v_center is distinct from v_actor_center or v_invite_role <> 'devotee') then
      raise exception 'invite_scope_denied' using errcode = '42501';
    end if;
    if not exists (select 1 from public.batches b where b.id = v_batch and b.center_id = v_center) then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.profiles p
      where p.email = v_email and (p.status <> 'pending' or p.center_id is not null)
    ) then
      raise exception 'account_already_active_or_assigned' using errcode = '42501';
    end if;

    insert into public.invitations(email, center_id, batch_id, role, invite_role, invited_by, expires_at, accepted_at)
    values (
      v_email, v_center, v_batch,
      case when v_invite_role in ('admin', 'in_charge') then v_invite_role::public.staff_role else null end,
      v_invite_role, auth.uid(), coalesce((v_payload->>'expires_at')::timestamptz, now() + interval '14 days'), null
    )
    on conflict (email) do update
      set center_id = excluded.center_id, batch_id = excluded.batch_id, role = excluded.role,
          invite_role = excluded.invite_role, expires_at = excluded.expires_at,
          invited_by = excluded.invited_by, accepted_at = null
    returning id into v_invite_id;

    select p.user_id into v_target_user
    from public.profiles p
    where p.email = v_email and p.status = 'pending' and p.center_id is null;
    if v_target_user is not null then
      perform private.apply_invite_for_verified_user(v_target_user, v_center, v_batch, v_invite_role, v_invite_id);
    end if;

  elsif p_action = 'approve' then
    if p_target_user_id is null then
      raise exception 'target_not_found' using errcode = 'P0002';
    end if;
    if v_target.status <> 'pending' then
      raise exception 'not_approvable';
    end if;

    v_center := coalesce(private.try_uuid(v_payload->>'center_id'), v_target.center_id);
    v_batch := coalesce(private.try_uuid(v_payload->>'batch_id'), v_target.batch_id);

    if v_center is null or v_batch is null then
      raise exception 'not_approvable';
    end if;

    if v_role = 'in_charge' then
      if v_target.center_id is not null and v_target.center_id is distinct from v_actor_center then
        raise exception 'cross_center_denied' using errcode = '42501';
      end if;
      if v_center is distinct from v_actor_center then
        raise exception 'cross_center_denied' using errcode = '42501';
      end if;
    end if;

    if not exists (select 1 from public.batches b where b.id = v_batch and b.center_id = v_center) then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;

    if v_target.birth_date is null then
      raise exception 'birth_date_required' using errcode = '22023';
    end if;
    if private.is_minor_ist(v_target.birth_date)
       and not exists (
         select 1 from public.consents c
         where c.user_id = p_target_user_id and c.kind = 'guardian' and c.confirmed_at is not null
       ) then
      raise exception 'guardian_confirmation_required' using errcode = '42501';
    end if;

    update public.profiles
    set center_id = v_center,
        batch_id = v_batch,
        status = 'active',
        joined_on = coalesce(joined_on, v_today),
        updated_at = now()
    where user_id = p_target_user_id;

    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    select p_target_user_id, coalesce(v_target.joined_on, v_today), v_center, v_batch
    where not exists (select 1 from public.devotee_assignments a where a.user_id = p_target_user_id);

    perform private.refresh_center_stats_internal(v_cur_week, v_center);

  elsif p_action = 'confirm_guardian' then
    perform public.confirm_guardian(p_target_user_id, pg_catalog.btrim(v_payload->>'guardian_name'), pg_catalog.btrim(v_payload->>'guardian_contact'));

  elsif p_action = 'suspend' then
    if p_target_user_id = auth.uid() then
      raise exception 'cannot_suspend_self';
    end if;
    update public.profiles set status = 'suspended', updated_at = now() where user_id = p_target_user_id;
    if v_target.center_id is not null then
      perform private.refresh_center_stats_internal(v_cur_week, v_target.center_id);
    end if;

  elsif p_action = 'access_until' then
    update public.profiles set access_until = (v_payload->>'access_until')::date, updated_at = now() where user_id = p_target_user_id;
    if v_target.center_id is not null then
      perform private.refresh_center_stats_internal(v_cur_week, v_target.center_id);
    end if;

  elsif p_action = 'move' then
    v_center := private.try_uuid(v_payload->>'center_id');
    v_batch := private.try_uuid(v_payload->>'batch_id');
    v_from_date := coalesce((v_payload->>'from_date')::date, v_today);
    if v_role <> 'admin' and (v_center is distinct from v_actor_center or v_target.center_id is distinct from v_actor_center) then
      raise exception 'admin_required' using errcode = '42501';
    end if;
    perform public.staff_move_batch(p_target_user_id, v_batch, v_from_date, v_center);

  elsif p_action = 'create_center' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    perform public.admin_create_center_or_batch('center', v_payload->>'name', null, false);

  elsif p_action = 'create_batch' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    perform public.admin_create_center_or_batch('batch', v_payload->>'name', (v_payload->>'center_id')::uuid, coalesce((v_payload->>'exclude_from_averages')::boolean, false));

  elsif p_action = 'appoint_in_charge' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.staff_members(user_id, role, center_id)
    values (p_target_user_id, 'in_charge', (v_payload->>'center_id')::uuid)
    on conflict (user_id) do update set role = 'in_charge', center_id = excluded.center_id;

  elsif p_action = 'scoring_rule' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.score_rules(batch_id, effective_from, rules, created_by)
    values ((v_payload->>'batch_id')::uuid, (v_payload->>'effective_from')::date, v_payload->'rules', auth.uid());

  elsif p_action = 'unlock_date' then
    insert into public.unlocked_dates(user_id, card_date, unlocked_by, reason)
    values (p_target_user_id, (v_payload->>'card_date')::date, auth.uid(), pg_catalog.btrim(v_payload->>'reason'))
    on conflict (user_id, card_date) do update set reason = excluded.reason, unlocked_by = excluded.unlocked_by;

  elsif p_action = 'lost_email_help' then
    null;

  else
    raise exception 'unknown_staff_action';
  end if;

  if p_action <> 'move' then
    insert into public.audit_log(actor_id, action, target_user_id, detail)
    values (auth.uid(), 'staff_' || p_action, p_target_user_id, v_payload - 'temporaryPassword');
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'action', p_action);
end;
$$;
