-- Round 2 reconciliation: fixes T4, T5, T8, T10, T11, T12, T13, T14, T15, T16, T17
-- without modifying earlier applied migrations.

-- ============================================================================
-- T5: Allow staff deletion by making unlocked_by and marked_by nullable ON DELETE SET NULL
-- ============================================================================
alter table public.unlocked_dates alter column unlocked_by drop not null;
alter table public.syllabus_progress alter column marked_by drop not null;

do $$
declare
  v_conname text;
begin
  select c.conname into v_conname
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
  where n.nspname = 'public' and t.relname = 'unlocked_dates' and c.contype = 'f' and a.attname = 'unlocked_by'
  limit 1;
  if v_conname is not null then
    execute format('alter table public.unlocked_dates drop constraint %I', v_conname);
  end if;
  alter table public.unlocked_dates
    add constraint unlocked_dates_unlocked_by_fkey
    foreign key (unlocked_by) references public.profiles(user_id) on delete set null;

  v_conname := null;
  select c.conname into v_conname
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
  where n.nspname = 'public' and t.relname = 'syllabus_progress' and c.contype = 'f' and a.attname = 'marked_by'
  limit 1;
  if v_conname is not null then
    execute format('alter table public.syllabus_progress drop constraint %I', v_conname);
  end if;
  alter table public.syllabus_progress
    add constraint syllabus_progress_marked_by_fkey
    foreign key (marked_by) references auth.users(id) on delete set null;
end;
$$;

-- ============================================================================
-- T10 + T12 + T13 + T14 + T16: Profile constraints & normalization triggers
-- ============================================================================
update public.profiles
set email = lower(trim(email)),
    full_name = trim(full_name)
where email <> lower(trim(email))
   or full_name <> trim(full_name);

update public.invitations
set email = lower(trim(email))
where email <> lower(trim(email));

alter table public.profiles alter column birth_date drop not null;

do $$
declare
  v_con record;
begin
  -- Replace the foundation joined_on/status check that allowed active with null joined_on
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'profiles'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%joined_on%'
  loop
    execute format('alter table public.profiles drop constraint %I', v_con.conname);
  end loop;
end;
$$;

alter table public.profiles
  add constraint profiles_status_joined_on_check
  check ((status <> 'active' or joined_on is not null) and (status <> 'pending' or joined_on is null));

alter table public.profiles drop constraint if exists profiles_full_name_trimmed_check;
alter table public.profiles
  add constraint profiles_full_name_trimmed_check
  check (full_name = trim(full_name));

create or replace function private.ist_today()
returns date
language sql
stable
set search_path = public, private
as $$
  select (now() at time zone 'Asia/Kolkata')::date;
$$;

create or replace function private.is_minor_ist(p_birth_date date)
returns boolean
language sql
stable
set search_path = public, private
as $$
  select p_birth_date is not null
    and extract(year from age((now() at time zone 'Asia/Kolkata')::date, p_birth_date)) < 18;
$$;

create or replace function private.try_uuid(p_val text)
returns uuid
language plpgsql
immutable
set search_path = public, private
as $$
begin
  if p_val is null or trim(p_val) = '' then
    return null;
  end if;
  return trim(p_val)::uuid;
exception when others then
  return null;
end;
$$;

-- T12: Normalize email and full_name before insert/update
create or replace function private.normalize_profile_fields()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.email := lower(trim(new.email));
  new.full_name := trim(new.full_name);
  return new;
end;
$$;

drop trigger if exists profiles_normalize_fields on public.profiles;
create trigger profiles_normalize_fields
before insert or update on public.profiles
for each row execute function private.normalize_profile_fields();

create or replace function private.normalize_invitation_email()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.email := lower(trim(new.email));
  return new;
end;
$$;

drop trigger if exists invitations_normalize_email on public.invitations;
create trigger invitations_normalize_email
before insert or update on public.invitations
for each row execute function private.normalize_invitation_email();

-- T16: last_entry_date never moves backwards
create or replace function private.enforce_monotonic_last_entry_date()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  if old.last_entry_date is not null
     and (new.last_entry_date is null or new.last_entry_date < old.last_entry_date) then
    raise exception 'last_entry_date_cannot_move_backwards' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_monotonic_last_entry_date on public.profiles;
create trigger profiles_monotonic_last_entry_date
before update of last_entry_date on public.profiles
for each row execute function private.enforce_monotonic_last_entry_date();

-- T13: Re-run under-18 guardian consent check when birth_date changes
create or replace function private.recheck_minor_guardian_on_birth_date()
returns trigger
language plpgsql
security definer
set search_path = public, private, auth
as $$
begin
  if new.birth_date is distinct from old.birth_date and new.birth_date is not null then
    if private.is_minor_ist(new.birth_date)
       and new.status = 'active'
       and not exists (
         select 1 from public.consents c
         where c.user_id = new.user_id
           and c.kind = 'guardian'
           and c.confirmed_at is not null
       ) then
      new.status := 'pending';
      new.joined_on := null;
      insert into public.audit_log(actor_id, action, target_user_id, detail)
      values (
        auth.uid(),
        'birth_date_recheck_pending',
        new.user_id,
        jsonb_build_object('reason', 'under_18_without_guardian_consent')
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_recheck_birth_date on public.profiles;
create trigger profiles_recheck_birth_date
before update of birth_date on public.profiles
for each row execute function private.recheck_minor_guardian_on_birth_date();

-- ============================================================================
-- T10 + T13 + T14: Shared invite linking, link_verified_account, confirm_guardian, update_my_profile
-- ============================================================================
create or replace function private.apply_invite_for_verified_user(
  p_user_id uuid,
  p_center_id uuid,
  p_batch_id uuid,
  p_invite_role text,
  p_invite_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
  v_today date := private.ist_today();
  v_has_guardian boolean;
begin
  select * into v_profile
  from public.profiles
  where user_id = p_user_id
  for update;

  if not found or v_profile.status <> 'pending' or v_profile.center_id is not null then
    return false;
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = p_user_id and u.email_confirmed_at is not null
  ) then
    return false;
  end if;

  -- Do not invent birth_date or activate until valid birth_date is provided.
  if v_profile.birth_date is null then
    return false;
  end if;

  v_has_guardian := exists (
    select 1 from public.consents c
    where c.user_id = p_user_id
      and c.kind = 'guardian'
      and c.confirmed_at is not null
  );

  -- T13: under-18 stays pending until guardian consent is confirmed.
  -- Assign center_id/batch_id so center staff can confirm guardian and approve.
  if private.is_minor_ist(v_profile.birth_date) and not v_has_guardian then
    update public.profiles
    set center_id = p_center_id,
        batch_id = p_batch_id,
        status = 'pending',
        joined_on = null,
        updated_at = now()
    where user_id = p_user_id;

    if p_invite_id is not null then
      update public.invitations set accepted_at = now() where id = p_invite_id;
    end if;

    insert into public.audit_log(actor_id, action, target_user_id, detail)
    values (
      auth.uid(),
      'link_verified_invitation_pending_guardian',
      p_user_id,
      jsonb_build_object('center_id', p_center_id, 'batch_id', p_batch_id)
    );
    return false;
  end if;

  update public.profiles
  set center_id = p_center_id,
      batch_id = p_batch_id,
      joined_on = v_today,
      status = 'active',
      updated_at = now()
  where user_id = p_user_id;

  if p_invite_role in ('in_charge', 'admin') then
    insert into public.staff_members(user_id, role, center_id)
    values (
      p_user_id,
      p_invite_role::public.staff_role,
      case when p_invite_role = 'in_charge' then p_center_id else null end
    )
    on conflict (user_id) do update
      set role = excluded.role,
          center_id = excluded.center_id;
  end if;

  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
  select p_user_id, v_today, p_center_id, p_batch_id
  where not exists (
    select 1 from public.devotee_assignments a where a.user_id = p_user_id
  );

  if p_invite_id is not null then
    update public.invitations set accepted_at = now() where id = p_invite_id;
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (
    auth.uid(),
    'link_verified_invitation',
    p_user_id,
    jsonb_build_object('center_id', p_center_id, 'batch_id', p_batch_id)
  );
  return true;
end;
$$;

create or replace function public.link_verified_account(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_user auth.users;
  v_profile public.profiles;
  v_invite public.invitations;
  v_email text;
  v_raw_name text;
  v_name text;
  v_birth_text text;
  v_birth_date date;
  v_today date := private.ist_today();
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then
    raise exception 'user_mismatch' using errcode = '42501';
  end if;

  select * into v_user from auth.users where id = p_user_id;
  if not found or v_user.email is null or v_user.email_confirmed_at is null then
    return false;
  end if;

  v_email := lower(trim(v_user.email));
  v_raw_name := trim(coalesce(v_user.raw_user_meta_data->>'full_name', ''));
  if length(v_raw_name) < 2 then
    v_name := 'New devotee';
  else
    v_name := left(v_raw_name, 80);
  end if;

  v_birth_text := trim(coalesce(v_user.raw_user_meta_data->>'birth_date', ''));
  if v_birth_text ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      v_birth_date := v_birth_text::date;
      if v_birth_date > v_today or v_birth_date < date '1900-01-01' then
        v_birth_date := null;
      end if;
    exception when others then
      v_birth_date := null;
    end;
  end if;

  insert into public.profiles(user_id, email, full_name, birth_date)
  values (p_user_id, v_email, v_name, v_birth_date)
  on conflict (user_id) do nothing;

  select * into v_profile
  from public.profiles
  where user_id = p_user_id
  for update;

  if v_profile.email is distinct from v_email then
    update public.profiles
    set email = v_email,
        updated_at = now()
    where user_id = p_user_id;
    v_profile.email := v_email;
  end if;

  select * into v_invite
  from public.invitations
  where email = v_email
    and accepted_at is null
    and expires_at > now()
  for update;

  if not found or v_profile.status <> 'pending' or v_profile.center_id is not null then
    return false;
  end if;

  return private.apply_invite_for_verified_user(
    p_user_id,
    v_invite.center_id,
    v_invite.batch_id,
    v_invite.invite_role,
    v_invite.id
  );
end;
$$;

create or replace function public.confirm_guardian(p_user_id uuid, p_name text, p_contact text)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_target public.profiles;
  v_name text := trim(coalesce(p_name, ''));
  v_contact text := trim(coalesce(p_contact, ''));
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  if length(v_name) not between 2 and 80 or length(v_contact) not between 5 and 200 then
    raise exception 'invalid_guardian_details' using errcode = '22023';
  end if;
  select * into v_target from public.profiles where user_id = p_user_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.staff_members s
    where s.user_id = auth.uid()
      and (s.role = 'admin' or (s.center_id is not null and s.center_id = v_target.center_id))
  ) then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;

  insert into public.consents(user_id, kind, version, granted, guardian_name, guardian_contact, confirmed_by, confirmed_at)
  values (p_user_id, 'guardian', 'confirmed', true, v_name, v_contact, auth.uid(), now())
  on conflict (user_id, kind, version) do update
    set guardian_name = excluded.guardian_name,
        guardian_contact = excluded.guardian_contact,
        confirmed_by = excluded.confirmed_by,
        confirmed_at = excluded.confirmed_at,
        granted = true,
        created_at = now();

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (auth.uid(), 'confirm_guardian', p_user_id, jsonb_build_object('guardian_confirmed', true));
end;
$$;

create or replace function public.update_my_profile(
  p_full_name text,
  p_birth_date date,
  p_phone text default null,
  p_phone_sharing_consent boolean default false
)
returns public.profiles
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_today date := private.ist_today();
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if length(trim(coalesce(p_full_name, ''))) not between 2 and 80 then
    raise exception 'invalid_full_name' using errcode = '22023';
  end if;
  if p_birth_date is null or p_birth_date > v_today or p_birth_date < date '1900-01-01' then
    raise exception 'invalid_birth_date' using errcode = '22023';
  end if;
  if v_phone is not null and not coalesce(p_phone_sharing_consent, false) then
    raise exception 'phone_consent_required' using errcode = '42501';
  end if;

  update public.profiles
  set full_name = trim(p_full_name),
      birth_date = p_birth_date,
      phone = v_phone,
      updated_at = now()
  where user_id = auth.uid()
  returning * into v_profile;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  if v_phone is not null then
    insert into public.consents(user_id, kind, version, granted)
    values (auth.uid(), 'phone_sharing', 'v1', true)
    on conflict (user_id, kind, version) do update set granted = true, created_at = now();
  end if;

  if v_profile.status = 'pending' and v_profile.center_id is null then
    perform public.link_verified_account(auth.uid());
    select * into v_profile from public.profiles where user_id = auth.uid();
  end if;

  perform public.record_app_open();
  return v_profile;
end;
$$;

create or replace function public.submit_guardian_request(
  p_guardian_name text,
  p_guardian_contact text
)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_today date := private.ist_today();
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if length(trim(coalesce(p_guardian_name, ''))) not between 2 and 80 then
    raise exception 'invalid_guardian_name' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_guardian_contact, ''))) not between 5 and 200 then
    raise exception 'invalid_guardian_contact' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid()
      and p.birth_date is not null
      and date_part('year', age(v_today, p.birth_date)) < 18
  ) then raise exception 'guardian_not_required' using errcode = '42501'; end if;

  insert into public.consents(user_id, kind, version, granted, guardian_name, guardian_contact)
  values (auth.uid(), 'guardian', 'requested', true, trim(p_guardian_name), trim(p_guardian_contact))
  on conflict (user_id, kind, version) do update
    set guardian_name = excluded.guardian_name,
        guardian_contact = excluded.guardian_contact,
        granted = true,
        created_at = now();

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (auth.uid(), 'submit_guardian_request', auth.uid(), jsonb_build_object('requested', true));
end;
$$;

-- ============================================================================
-- T4 + T10 + T11 + T13 + T14: staff_actions and staff_bulk_invite
-- ============================================================================
create or replace function public.staff_actions(p_action text, p_target_user_id uuid default null, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_target public.profiles;
  v_center uuid;
  v_batch uuid;
  v_email text;
  v_invite_role text;
  v_invite_id uuid;
  v_today date := private.ist_today();
  v_from_date date;
  v_target_user uuid;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;

  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s
  where s.user_id = auth.uid();

  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if p_action in ('invite', 'create_center', 'create_batch', 'appoint_in_charge', 'scoring_rule') and v_role <> 'admin' then
    if p_action <> 'invite' or coalesce(nullif(trim(p_payload->>'invite_role'), ''), 'devotee') <> 'devotee' then
      raise exception 'admin_required' using errcode = '42501';
    end if;
  end if;

  if p_target_user_id is not null then
    select * into v_target from public.profiles where user_id = p_target_user_id;
    if not found then
      raise exception 'target_not_found' using errcode = 'P0002';
    end if;
  end if;

  if v_role = 'in_charge' and p_target_user_id is not null and v_target.center_id is distinct from v_actor_center then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;

  if p_action = 'invite' then
    v_email := lower(trim(coalesce(p_payload->>'email', '')));
    if v_email = '' or length(v_email) > 320 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      raise exception 'invalid_email' using errcode = '22023';
    end if;
    v_center := private.try_uuid(p_payload->>'center_id');
    v_batch := private.try_uuid(p_payload->>'batch_id');
    if v_center is null or v_batch is null then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;
    v_invite_role := coalesce(nullif(trim(p_payload->>'invite_role'), ''), 'devotee');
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
      where p.email = v_email
        and (p.status <> 'pending' or p.center_id is not null)
    ) then
      raise exception 'account_already_active_or_assigned' using errcode = '42501';
    end if;

    insert into public.invitations(email, center_id, batch_id, role, invite_role, invited_by, expires_at, accepted_at)
    values (
      v_email,
      v_center,
      v_batch,
      case when v_invite_role in ('admin', 'in_charge') then v_invite_role::public.staff_role else null end,
      v_invite_role,
      auth.uid(),
      coalesce((p_payload->>'expires_at')::timestamptz, now() + interval '14 days'),
      null
    )
    on conflict (email) do update
      set center_id = excluded.center_id,
          batch_id = excluded.batch_id,
          role = excluded.role,
          invite_role = excluded.invite_role,
          expires_at = excluded.expires_at,
          invited_by = excluded.invited_by,
          accepted_at = null
    returning id into v_invite_id;

    select p.user_id into v_target_user
    from public.profiles p
    where p.email = v_email
      and p.status = 'pending'
      and p.center_id is null;

    if v_target_user is not null then
      perform private.apply_invite_for_verified_user(v_target_user, v_center, v_batch, v_invite_role, v_invite_id);
    end if;

  elsif p_action = 'approve' then
    if v_target.status <> 'pending' or v_target.center_id is null or v_target.batch_id is null then
      raise exception 'not_approvable';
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
    set status = 'active',
        joined_on = coalesce(joined_on, v_today),
        updated_at = now()
    where user_id = p_target_user_id;

    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    select p_target_user_id, coalesce(v_target.joined_on, v_today), v_target.center_id, v_target.batch_id
    where not exists (select 1 from public.devotee_assignments a where a.user_id = p_target_user_id);

  elsif p_action = 'confirm_guardian' then
    perform public.confirm_guardian(p_target_user_id, trim(p_payload->>'guardian_name'), trim(p_payload->>'guardian_contact'));

  elsif p_action = 'suspend' then
    if p_target_user_id = auth.uid() then
      raise exception 'cannot_suspend_self';
    end if;
    update public.profiles set status = 'suspended', updated_at = now() where user_id = p_target_user_id;

  elsif p_action = 'access_until' then
    update public.profiles set access_until = (p_payload->>'access_until')::date, updated_at = now() where user_id = p_target_user_id;

  elsif p_action = 'move' then
    if v_role <> 'admin' then
      raise exception 'admin_required' using errcode = '42501';
    end if;
    v_center := private.try_uuid(p_payload->>'center_id');
    v_batch := private.try_uuid(p_payload->>'batch_id');
    v_from_date := coalesce((p_payload->>'from_date')::date, v_today);
    if v_center is null or v_batch is null or not exists (
      select 1 from public.batches b where b.id = v_batch and b.center_id = v_center
    ) then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;

    update public.devotee_assignments
    set to_date = v_from_date - 1
    where user_id = p_target_user_id
      and from_date < v_from_date
      and (to_date is null or to_date >= v_from_date);

    delete from public.devotee_assignments
    where user_id = p_target_user_id
      and from_date >= v_from_date;

    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    values (p_target_user_id, v_from_date, v_center, v_batch);

    if v_from_date <= v_today then
      update public.profiles
      set center_id = v_center,
          batch_id = v_batch,
          updated_at = now()
      where user_id = p_target_user_id;
    end if;

  elsif p_action = 'create_center' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.centers(name) values (trim(p_payload->>'name')) returning id into v_center;

  elsif p_action = 'create_batch' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.batches(center_id, name, exclude_from_averages)
    values ((p_payload->>'center_id')::uuid, trim(p_payload->>'name'), coalesce((p_payload->>'exclude_from_averages')::boolean, false))
    returning id into v_batch;

  elsif p_action = 'appoint_in_charge' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.staff_members(user_id, role, center_id)
    values (p_target_user_id, 'in_charge', (p_payload->>'center_id')::uuid)
    on conflict (user_id) do update set role = 'in_charge', center_id = excluded.center_id;

  elsif p_action = 'scoring_rule' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.score_rules(batch_id, effective_from, rules, created_by)
    values ((p_payload->>'batch_id')::uuid, (p_payload->>'effective_from')::date, p_payload->'rules', auth.uid());

  elsif p_action = 'unlock_date' then
    insert into public.unlocked_dates(user_id, card_date, unlocked_by, reason)
    values (p_target_user_id, (p_payload->>'card_date')::date, auth.uid(), trim(p_payload->>'reason'))
    on conflict (user_id, card_date) do update set reason = excluded.reason, unlocked_by = excluded.unlocked_by;

  elsif p_action = 'lost_email_help' then
    null;

  else
    raise exception 'unknown_staff_action';
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (
    auth.uid(),
    p_action,
    p_target_user_id,
    jsonb_build_object(
      'center_id', coalesce(v_center::text, p_payload->>'center_id'),
      'batch_id', coalesce(v_batch::text, p_payload->>'batch_id'),
      'date', p_payload->>'card_date'
    )
  );

  return jsonb_build_object('ok', true, 'action', p_action, 'center_id', v_center, 'batch_id', v_batch);
end;
$$;

create or replace function public.staff_move_assignment(
  p_user_id uuid,
  p_center_id uuid,
  p_batch_id uuid,
  p_from_date date default null
)
returns jsonb
language sql
security definer
set search_path = public, private, auth
as $$
  select public.staff_actions(
    'move',
    p_user_id,
    jsonb_build_object('center_id', p_center_id, 'batch_id', p_batch_id, 'from_date', coalesce(p_from_date, (now() at time zone 'Asia/Kolkata')::date))
  );
$$;

create or replace function public.staff_bulk_invite(
  p_rows jsonb,
  p_dry_run boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_dry_run boolean := coalesce(p_dry_run, true);
  v_seen text[] := '{}'::text[];
  v_results jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_idx integer := 0;
  v_email text;
  v_invite_role text;
  v_center uuid;
  v_batch uuid;
  v_err text;
  v_valid_count integer := 0;
  v_invalid_count integer := 0;
  v_applied_count integer := 0;
  v_invite_id uuid;
  v_target_user uuid;
  v_existing public.profiles;
  v_activated boolean;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s
  where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'invalid_rows_array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 2500 then
    raise exception 'bulk_invite_limit_exceeded' using errcode = '22023';
  end if;

  for v_elem in select value from jsonb_array_elements(p_rows)
  loop
    v_idx := v_idx + 1;
    v_err := null;
    v_email := lower(trim(coalesce(v_elem->>'email', '')));
    v_invite_role := coalesce(nullif(trim(v_elem->>'invite_role'), ''), nullif(trim(v_elem->>'role'), ''), 'devotee');
    v_center := private.try_uuid(v_elem->>'center_id');
    v_batch := private.try_uuid(v_elem->>'batch_id');

    if v_center is null and nullif(trim(coalesce(v_elem->>'center_name', v_elem->>'center', '')), '') is not null then
      select c.id into v_center
      from public.centers c
      where lower(trim(c.name)) = lower(trim(coalesce(v_elem->>'center_name', v_elem->>'center')))
      limit 1;
    end if;

    if v_batch is null and v_center is not null and nullif(trim(coalesce(v_elem->>'batch_name', v_elem->>'batch', '')), '') is not null then
      select b.id into v_batch
      from public.batches b
      where b.center_id = v_center
        and lower(trim(b.name)) = lower(trim(coalesce(v_elem->>'batch_name', v_elem->>'batch')))
      limit 1;
    end if;

    if jsonb_typeof(v_elem) <> 'object' then
      v_err := 'invalid_row';
    elsif v_email = '' or length(v_email) > 320 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      v_err := 'invalid_email';
    elsif v_email = any(v_seen) then
      v_err := 'duplicate_email';
    elsif v_invite_role not in ('devotee', 'in_charge', 'admin') then
      v_err := 'invalid_invite_role';
    elsif v_center is null or not exists (select 1 from public.centers c where c.id = v_center) then
      v_err := 'center_not_found';
    elsif v_batch is null or not exists (select 1 from public.batches b where b.id = v_batch and b.center_id = v_center) then
      v_err := 'batch_center_mismatch';
    elsif v_role = 'in_charge' and (v_center is distinct from v_actor_center or v_invite_role <> 'devotee') then
      v_err := 'invite_scope_denied';
    else
      select * into v_existing from public.profiles p where p.email = v_email;
      if found and (v_existing.status <> 'pending' or v_existing.center_id is not null) then
        v_err := 'account_already_active_or_assigned';
      end if;
    end if;

    if v_email <> '' then
      v_seen := array_append(v_seen, v_email);
    end if;

    if v_err is not null then
      v_invalid_count := v_invalid_count + 1;
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'row', v_idx,
        'email', v_email,
        'valid', false,
        'applied', false,
        'error', v_err
      ));
    else
      v_valid_count := v_valid_count + 1;
      if not v_dry_run then
        insert into public.invitations(email, center_id, batch_id, role, invite_role, invited_by, expires_at, accepted_at)
        values (
          v_email,
          v_center,
          v_batch,
          case when v_invite_role in ('admin', 'in_charge') then v_invite_role::public.staff_role else null end,
          v_invite_role,
          auth.uid(),
          now() + interval '14 days',
          null
        )
        on conflict (email) do update
          set center_id = excluded.center_id,
              batch_id = excluded.batch_id,
              role = excluded.role,
              invite_role = excluded.invite_role,
              expires_at = excluded.expires_at,
              invited_by = excluded.invited_by,
              accepted_at = null
        returning id into v_invite_id;

        v_target_user := null;
        v_activated := false;
        select p.user_id into v_target_user
        from public.profiles p
        where p.email = v_email and p.status = 'pending' and p.center_id is null;

        if v_target_user is not null then
          v_activated := private.apply_invite_for_verified_user(v_target_user, v_center, v_batch, v_invite_role, v_invite_id);
        end if;

        v_applied_count := v_applied_count + 1;
        v_results := v_results || jsonb_build_array(jsonb_build_object(
          'row', v_idx,
          'email', v_email,
          'valid', true,
          'applied', true,
          'activated', v_activated
        ));
      else
        v_results := v_results || jsonb_build_array(jsonb_build_object(
          'row', v_idx,
          'email', v_email,
          'valid', true,
          'applied', false
        ));
      end if;
    end if;
  end loop;

  if not v_dry_run then
    insert into public.audit_log(actor_id, action, detail)
    values (
      auth.uid(),
      'staff_bulk_invite',
      jsonb_build_object(
        'center_id', v_actor_center,
        'total', v_idx,
        'valid_count', v_valid_count,
        'invalid_count', v_invalid_count,
        'applied_count', v_applied_count
      )
    );
  end if;

  return jsonb_build_object(
    'dry_run', v_dry_run,
    'total', v_idx,
    'valid_count', v_valid_count,
    'invalid_count', v_invalid_count,
    'applied_count', v_applied_count,
    'results', v_results
  );
end;
$$;

-- ============================================================================
-- T4: Fix refresh_center_stats & add get_center_scores RPC
-- ============================================================================
create or replace function public.refresh_center_stats(p_week_start date)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_today date := private.ist_today();
  v_week_end date := least(p_week_start + 6, v_today);
  v_is_service boolean := (
    coalesce(current_setting('role', true), '') = 'service_role'
    or coalesce((auth.jwt()->>'role'), '') = 'service_role'
    or current_user in ('postgres', 'service_role')
  );
begin
  if not v_is_service then
    if not (
      private.is_staff_aal2()
      and exists (
        select 1 from public.staff_members s
        where s.user_id = auth.uid() and s.role = 'admin'
      )
    ) then
      raise exception 'admin_aal2_required' using errcode = '42501';
    end if;
  end if;

  if p_week_start is null then
    raise exception 'invalid_week_start' using errcode = '22023';
  end if;

  with day_assignments as (
    select
      p.user_id,
      d::date as day_date,
      a.center_id,
      a.batch_id,
      coalesce(b.exclude_from_averages, false) as exclude_from_averages,
      c.id as card_id,
      case
        when jsonb_typeof(c.score->'percentage') = 'number' then (c.score->>'percentage')::numeric
        when (c.score->>'percentage') ~ '^-?\d+(\.\d+)?$' then (c.score->>'percentage')::numeric
        else null
      end as card_pct
    from generate_series(p_week_start, v_week_end, interval '1 day') as d
    join public.profiles p
      on p.status = 'active'
     and (p.joined_on is null or p.joined_on <= d::date)
     and (p.access_until is null or p.access_until >= d::date)
    cross join lateral (
      select a1.center_id, a1.batch_id
      from public.devotee_assignments a1
      where a1.user_id = p.user_id
        and a1.from_date <= d::date
        and (a1.to_date is null or a1.to_date >= d::date)
      order by a1.from_date desc
      limit 1
    ) a
    join public.batches b on b.id = a.batch_id
    left join public.cards c
      on c.user_id = p.user_id
     and c.card_date = d::date
  ),
  per_user_center as (
    select
      da.center_id,
      da.user_id,
      bool_or(not da.exclude_from_averages) as is_eligible,
      bool_or(da.card_id is not null) as has_card,
      case
        when max(da.card_pct) filter (where not da.exclude_from_averages) is null then null
        else avg(coalesce(da.card_pct, 0)) filter (where not da.exclude_from_averages)
      end as user_weekly_pct
    from day_assignments da
    group by da.center_id, da.user_id
  ),
  aggregated as (
    select
      ctr.id as center_id,
      count(distinct puc.user_id) filter (where puc.is_eligible)::integer as eligible_count,
      case
        when count(distinct puc.user_id) filter (where puc.is_eligible) < 5 then null
        else round(avg(puc.user_weekly_pct) filter (where puc.is_eligible), 2)
      end as average_percentage,
      count(distinct puc.user_id) filter (where puc.has_card)::integer as filled_count
    from public.centers ctr
    left join per_user_center puc on puc.center_id = ctr.id
    group by ctr.id
  )
  insert into public.center_stats(center_id, week_start, eligible_count, average_percentage, filled_count, computed_at)
  select agg.center_id, p_week_start, agg.eligible_count, agg.average_percentage, agg.filled_count, now()
  from aggregated agg
  on conflict (center_id, week_start) do update
    set eligible_count = excluded.eligible_count,
        average_percentage = excluded.average_percentage,
        filled_count = excluded.filled_count,
        computed_at = now();
end;
$$;

drop policy if exists center_stats_scoped_read on public.center_stats;
create policy center_stats_scoped_read on public.center_stats for select to authenticated using (
  private.can_access_center(center_id)
  or (
    private.current_user_active()
    and exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid() and p.center_id = center_stats.center_id
    )
  )
);

create or replace function public.get_center_scores(p_week_start date default null)
returns table (
  center_id uuid,
  center_name text,
  week_start date,
  eligible_count integer,
  average_percentage numeric(6, 2),
  filled_count integer,
  computed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_is_admin boolean := false;
  v_my_center uuid;
begin
  if not private.current_user_active() then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  v_is_admin := private.is_staff_aal2() and exists (
    select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin'
  );

  select p.center_id into v_my_center from public.profiles p where p.user_id = auth.uid();

  return query
  select
    cs.center_id,
    ctr.name as center_name,
    cs.week_start,
    cs.eligible_count,
    case when cs.eligible_count < 5 then null else cs.average_percentage end as average_percentage,
    cs.filled_count,
    cs.computed_at
  from public.center_stats cs
  join public.centers ctr on ctr.id = cs.center_id
  where (p_week_start is null or cs.week_start = p_week_start)
    and (v_is_admin or cs.center_id = v_my_center)
  order by cs.week_start desc, ctr.name asc;
end;
$$;

-- ============================================================================
-- T5: Fix delete_my_account (OAuth/Google + password recency + anonymized audit)
-- ============================================================================
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, auth.jwt());
  v_cutoff bigint := extract(epoch from now() - interval '15 minutes')::bigint;
  v_recent_reauth boolean := false;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if coalesce((v_claims->>'reauthenticated')::boolean, false) then
    v_recent_reauth := coalesce((v_claims->>'iat')::bigint, v_cutoff) >= v_cutoff;
  elsif jsonb_typeof(v_claims->'amr') = 'array' then
    select exists (
      select 1
      from jsonb_array_elements(v_claims->'amr') as elem
      where (elem->>'method') in ('password', 'oauth', 'google', 'otp', 'totp', 'sso/saml')
        and (
          case
            when elem ? 'timestamp' and (elem->>'timestamp') ~ '^\d+$' then (elem->>'timestamp')::bigint >= v_cutoff
            else coalesce((v_claims->>'iat')::bigint, 0) >= v_cutoff
          end
        )
    ) into v_recent_reauth;
  end if;

  if not v_recent_reauth then
    raise exception 'reauthentication_required' using errcode = '42501';
  end if;

  delete from auth.users where id = v_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (null, 'account_deleted', null, jsonb_build_object('reason', 'self_service'));
end;
$$;

-- ============================================================================
-- T8 + T15 + T17: required_fields_present, save_sadhana_entry, get_card_lock_status, get_my_streak
-- ============================================================================
create or replace function private.required_fields_present(p_rules jsonb, p_entry jsonb)
returns boolean
language sql
immutable
as $$
  select case
    when p_rules is null or jsonb_typeof(p_rules->'required_fields') <> 'array' then false
    when p_entry is null or jsonb_typeof(p_entry) <> 'object' then false
    else coalesce((
      select bool_and(
        jsonb_typeof(elem) = 'string'
        and (p_entry ? (elem #>> '{}'))
        and jsonb_typeof(p_entry -> (elem #>> '{}')) <> 'null'
        and (
          jsonb_typeof(p_entry -> (elem #>> '{}')) <> 'string'
          or length(trim(p_entry ->> (elem #>> '{}'))) > 0
        )
      )
      from jsonb_array_elements(p_rules->'required_fields') as elem
    ), true)
  end;
$$;

create or replace function public.save_sadhana_entry(
  p_card_date date,
  p_entry jsonb,
  p_mark_complete boolean,
  p_client_version bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_profile public.profiles;
  v_center uuid;
  v_batch uuid;
  v_rules public.score_rules;
  v_card public.cards;
  v_today date := private.ist_today();
  v_complete boolean := coalesce(p_mark_complete, false);
  v_score jsonb;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_entry is null
     or jsonb_typeof(p_entry) <> 'object'
     or jsonb_object_length(p_entry) > 40
     or octet_length(p_entry::text) > 16384 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where user_id = auth.uid();
  if not found
     or v_profile.status <> 'active'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if p_card_date is null or p_card_date > v_today or p_card_date < v_today - 2 then
    if p_card_date is null
       or p_card_date > v_today
       or not exists (
         select 1 from public.unlocked_dates
         where user_id = auth.uid() and card_date = p_card_date
       ) then
      raise exception 'date_locked' using errcode = '42501';
    end if;
  end if;

  select a.center_id, a.batch_id into v_center, v_batch
  from public.devotee_assignments a
  where a.user_id = auth.uid()
    and a.from_date <= p_card_date
    and (a.to_date is null or a.to_date >= p_card_date)
  order by a.from_date desc
  limit 1;

  if v_center is null then
    v_center := v_profile.center_id;
    v_batch := v_profile.batch_id;
  end if;
  if v_center is null or v_batch is null then
    raise exception 'no_assignment' using errcode = '42501';
  end if;

  select * into v_rules
  from public.score_rules r
  where r.batch_id = v_batch and r.effective_from <= p_card_date
  order by r.effective_from desc
  limit 1;
  if not found then
    raise exception 'score_rule_missing';
  end if;

  if v_complete and not private.required_fields_present(v_rules.rules, p_entry) then
    raise exception 'required_fields_missing' using errcode = '22023';
  end if;

  v_score := jsonb_build_object(
    'blocked', true,
    'reason', 'official_score_chart_missing',
    'test_only', coalesce((v_rules.rules->>'test_only')::boolean, true)
  );

  select * into v_card
  from public.cards
  where user_id = auth.uid() and card_date = p_card_date
  for update;

  if found then
    -- T8: Idempotent retry returns 'saved' BEFORE checking version mismatch.
    if v_card.entry = p_entry and v_card.is_complete = v_complete then
      return jsonb_build_object(
        'state', 'saved',
        'id', v_card.id,
        'version', v_card.client_version,
        'is_complete', v_card.is_complete,
        'score', v_card.score
      );
    end if;

    -- T8: Null or mismatched client_version returns structured conflict without overwriting.
    if p_client_version is null or p_client_version <> v_card.client_version then
      return jsonb_build_object(
        'state', 'conflict',
        'status', 'conflict',
        'id', v_card.id,
        'server_version', v_card.client_version,
        'server_entry', v_card.entry,
        'server_is_complete', v_card.is_complete,
        'server_score', v_card.score
      );
    end if;

    insert into public.entry_revisions(card_id, user_id, client_version, entry, score)
    values (v_card.id, auth.uid(), v_card.client_version, v_card.entry, v_card.score);

    update public.cards
    set entry = p_entry,
        score = v_score,
        is_complete = v_complete,
        client_version = v_card.client_version + 1,
        center_id = v_center,
        batch_id = v_batch,
        last_saved_at = now()
    where id = v_card.id
    returning * into v_card;
  else
    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, is_complete, client_version)
    values (auth.uid(), p_card_date, v_center, v_batch, p_entry, v_score, v_complete, 1)
    returning * into v_card;
  end if;

  update public.profiles
  set last_seen_at = now(),
      last_entry_date = greatest(coalesce(last_entry_date, p_card_date), p_card_date)
  where user_id = auth.uid();

  return jsonb_build_object(
    'state', 'saved',
    'id', v_card.id,
    'version', v_card.client_version,
    'is_complete', v_card.is_complete,
    'score', v_card.score
  );
end;
$$;

create or replace function public.get_card_lock_status(p_card_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_today date := private.ist_today();
  v_target date := coalesce(p_card_date, v_today);
  v_profile public.profiles;
  v_unlocked date[];
  v_reason text := null;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where user_id = auth.uid();
  select coalesce(array_agg(u.card_date order by u.card_date desc), '{}'::date[])
    into v_unlocked
  from public.unlocked_dates u
  where u.user_id = auth.uid();

  if not found or v_profile.user_id is null then
    v_reason := 'profile_missing';
  elsif v_profile.status = 'pending' then
    v_reason := 'account_pending';
  elsif v_profile.status = 'suspended' then
    v_reason := 'account_suspended';
  elsif v_profile.status = 'blocked' then
    v_reason := 'account_blocked';
  elsif v_profile.status = 'expired'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    v_reason := 'account_expired';
  elsif v_profile.center_id is null or v_profile.batch_id is null then
    v_reason := 'no_assignment';
  elsif v_target > v_today then
    v_reason := 'future_date';
  elsif v_target < v_today - 2 and not (v_target = any(v_unlocked)) then
    v_reason := 'date_locked';
  end if;

  return jsonb_build_object(
    'today', v_today,
    'card_date', v_target,
    'editable', v_reason is null,
    'unlocked_dates', to_jsonb(v_unlocked),
    'locked_reason', v_reason,
    'account_status', v_profile.status,
    'access_until', v_profile.access_until
  );
end;
$$;

create or replace function public.get_my_streak()
returns integer
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_today date := private.ist_today();
  v_cursor date;
  v_streak integer := 0;
  v_date date;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.cards
    where user_id = auth.uid() and is_complete = true and card_date = v_today
  ) then
    v_cursor := v_today;
  elsif exists (
    select 1 from public.cards
    where user_id = auth.uid() and is_complete = true and card_date = v_today - 1
  ) then
    v_cursor := v_today - 1;
  else
    return 0;
  end if;

  for v_date in
    select card_date
    from public.cards
    where user_id = auth.uid()
      and is_complete = true
      and card_date <= v_cursor
    order by card_date desc
  loop
    if v_date = v_cursor then
      v_streak := v_streak + 1;
      v_cursor := v_cursor - 1;
    else
      exit;
    end if;
  end loop;

  return v_streak;
end;
$$;

-- ============================================================================
-- T14: score_rules RLS includes historical devotee_assignments
-- ============================================================================
drop policy if exists score_rules_active_read on public.score_rules;
create policy score_rules_active_read on public.score_rules for select to authenticated using (
  (
    private.current_user_active()
    and (
      exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.batch_id = score_rules.batch_id)
      or exists (select 1 from public.devotee_assignments a where a.user_id = auth.uid() and a.batch_id = score_rules.batch_id)
    )
  )
  or private.can_access_center((select b.center_id from public.batches b where b.id = score_rules.batch_id))
);

-- ============================================================================
-- T11: Announcements, channels, posts, syllabus, and audit_log scoping
-- ============================================================================
create or replace function public.create_announcement(
  p_title text,
  p_body text,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_publish_at timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_channel_id uuid;
  v_post_id uuid;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_title, ''))) not between 1 and 200 or length(coalesce(p_body, '')) > 10000 then
    raise exception 'invalid_announcement';
  end if;
  if lower(concat(p_title, ' ', p_body)) ~ '(score|percentage|marks|full[_ ]?name|email|phone|birth[_ ]?date)' then
    raise exception 'personal_push_content_forbidden';
  end if;

  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s
  where s.user_id = auth.uid();

  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  -- T11: in_charge may post ONLY to their own center channel (never all-center, never batch).
  if v_role = 'in_charge' and (
    p_center_id is null
    or p_center_id is distinct from v_actor_center
    or p_batch_id is not null
  ) then
    raise exception 'center_scope_denied' using errcode = '42501';
  end if;

  if p_batch_id is not null and not exists (
    select 1 from public.batches b
    where b.id = p_batch_id and (p_center_id is null or b.center_id = p_center_id)
  ) then
    raise exception 'batch_center_mismatch';
  end if;

  if p_center_id is not null and not exists (
    select 1 from public.centers c where c.id = p_center_id
  ) then
    raise exception 'center_not_found';
  end if;

  select c.id into v_channel_id
  from public.channels c
  where c.center_id is not distinct from p_center_id
    and c.batch_id is not distinct from p_batch_id
    and c.name = case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
  order by c.created_at
  limit 1;

  if v_channel_id is null then
    insert into public.channels(center_id, batch_id, name)
    values (
      p_center_id,
      p_batch_id,
      case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
    )
    returning id into v_channel_id;
  end if;

  insert into public.posts(channel_id, title, body, publish_at, created_by)
  values (v_channel_id, trim(p_title), p_body, coalesce(p_publish_at, now()), auth.uid())
  returning id into v_post_id;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'create_announcement',
    jsonb_build_object('post_id', v_post_id, 'center_id', p_center_id, 'batch_id', p_batch_id, 'publish_at', p_publish_at)
  );

  return v_post_id;
end;
$$;

create or replace function private.can_read_channel(p_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private, auth
as $$
  select exists (
    select 1
    from public.channels c
    left join public.batches b on b.id = c.batch_id
    where c.id = p_channel_id
      and (
        (
          private.current_user_active()
          and exists (
            select 1 from public.profiles me
            where me.user_id = auth.uid()
              and (c.center_id is null or me.center_id = c.center_id)
              and (c.batch_id is null or me.batch_id = c.batch_id)
          )
        )
        or (
          private.is_staff_aal2()
          and exists (
            select 1 from public.staff_members s
            where s.user_id = auth.uid()
              and (
                s.role = 'admin'
                or (c.center_id is null and c.batch_id is null)
                or s.center_id = coalesce(c.center_id, b.center_id)
              )
          )
        )
      )
  );
$$;

drop policy if exists channels_scoped_read on public.channels;
create policy channels_scoped_read on public.channels for select to authenticated using (
  private.can_read_channel(id)
);

drop policy if exists posts_scoped_read on public.posts;
create policy posts_scoped_read on public.posts for select to authenticated using (
  private.can_read_channel(channel_id)
  and (
    publish_at <= now()
    or (
      private.is_staff_aal2()
      and exists (
        select 1 from public.channels c
        left join public.batches b on b.id = c.batch_id
        join public.staff_members s on s.user_id = auth.uid()
        where c.id = posts.channel_id
          and (s.role = 'admin' or s.center_id = coalesce(c.center_id, b.center_id))
      )
    )
  )
);

create or replace function public.acknowledge_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
begin
  if not private.current_user_active() then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.posts p
    where p.id = p_post_id
      and p.deleted_at is null
      and p.publish_at <= now()
      and private.can_read_channel(p.channel_id)
  ) then
    raise exception 'post_scope_denied' using errcode = '42501';
  end if;
  insert into public.post_ack(post_id, user_id)
  values (p_post_id, auth.uid())
  on conflict (post_id, user_id) do update set acknowledged_at = now();
end;
$$;

create or replace function public.mark_channel_read(p_channel_id uuid, p_seen_at timestamptz default now())
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
begin
  if not private.current_user_active() then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  if not private.can_read_channel(p_channel_id) then
    raise exception 'channel_scope_denied' using errcode = '42501';
  end if;
  insert into public.channel_read(channel_id, user_id, last_seen_at)
  values (p_channel_id, auth.uid(), coalesce(p_seen_at, now()))
  on conflict (channel_id, user_id) do update
    set last_seen_at = greatest(channel_read.last_seen_at, excluded.last_seen_at);
end;
$$;

drop policy if exists active_syllabus_select on public.syllabus_items;
create policy active_syllabus_select on public.syllabus_items for select to authenticated using (
  (
    private.current_user_active()
    and (
      center_id is null
      or exists (
        select 1 from public.profiles p
        where p.user_id = auth.uid() and p.center_id = syllabus_items.center_id
      )
    )
  )
  or private.can_access_center(center_id)
);

drop policy if exists staff_audit_select on public.audit_log;
create policy staff_audit_select on public.audit_log for select to authenticated using (
  private.is_staff_aal2()
  and exists (
    select 1 from public.staff_members s
    where s.user_id = auth.uid()
      and (
        s.role = 'admin'
        or (
          s.role = 'in_charge'
          and s.center_id is not null
          and (
            (audit_log.target_user_id is not null and exists (
              select 1 from public.profiles tp
              where tp.user_id = audit_log.target_user_id
                and tp.center_id = s.center_id
            ))
            or (audit_log.target_user_id is null and (audit_log.detail->>'center_id') = s.center_id::text)
            or audit_log.actor_id = auth.uid()
          )
        )
      )
  )
);

create or replace function public.admin_upsert_syllabus_item(
  p_id uuid default null,
  p_kind text default 'camp',
  p_title text default '',
  p_center_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_id uuid;
  v_title text := trim(coalesce(p_title, ''));
begin
  if not private.is_staff_aal2() or not exists (
    select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin'
  ) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_kind not in ('camp', 'vani') then
    raise exception 'invalid_syllabus_kind' using errcode = '22023';
  end if;
  if length(v_title) not between 2 and 200 then
    raise exception 'invalid_syllabus_title' using errcode = '22023';
  end if;
  if p_center_id is not null and not exists (select 1 from public.centers c where c.id = p_center_id) then
    raise exception 'center_not_found' using errcode = 'P0002';
  end if;

  if p_id is null then
    insert into public.syllabus_items(kind, title, center_id)
    values (p_kind, v_title, p_center_id)
    returning id into v_id;
  else
    update public.syllabus_items
    set kind = p_kind,
        title = v_title,
        center_id = p_center_id
    where id = p_id
    returning id into v_id;
    if not found then
      raise exception 'syllabus_item_not_found' using errcode = 'P0002';
    end if;
  end if;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'admin_upsert_syllabus_item',
    jsonb_build_object('item_id', v_id, 'kind', p_kind, 'center_id', p_center_id)
  );
  return v_id;
end;
$$;

create or replace function public.admin_delete_syllabus_item(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
begin
  if not private.is_staff_aal2() or not exists (
    select 1 from public.staff_members s where s.user_id = auth.uid() and s.role = 'admin'
  ) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  delete from public.syllabus_items where id = p_id;
  if not found then
    raise exception 'syllabus_item_not_found' using errcode = 'P0002';
  end if;
  insert into public.audit_log(actor_id, action, detail)
  values (auth.uid(), 'admin_delete_syllabus_item', jsonb_build_object('item_id', p_id));
end;
$$;

create or replace function public.mark_syllabus_progress(
  p_item_id uuid,
  p_user_id uuid,
  p_completed boolean default true
)
returns void
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_item public.syllabus_items;
  v_target public.profiles;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s
  where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  select * into v_item from public.syllabus_items where id = p_item_id;
  if not found then
    raise exception 'syllabus_item_not_found' using errcode = 'P0002';
  end if;

  select * into v_target from public.profiles where user_id = p_user_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  if v_role = 'in_charge' and (
    v_target.center_id is distinct from v_actor_center
    or (v_item.center_id is not null and v_item.center_id is distinct from v_actor_center)
  ) then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;

  if coalesce(p_completed, true) then
    insert into public.syllabus_progress(item_id, user_id, marked_by, completed_at)
    values (p_item_id, p_user_id, auth.uid(), now())
    on conflict (item_id, user_id) do update
      set marked_by = auth.uid(),
          completed_at = now();
  else
    delete from public.syllabus_progress where item_id = p_item_id and user_id = p_user_id;
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (
    auth.uid(),
    'mark_syllabus_progress',
    p_user_id,
    jsonb_build_object('item_id', p_item_id, 'completed', coalesce(p_completed, true), 'center_id', v_target.center_id)
  );
end;
$$;

-- ============================================================================
-- Explicit grants (never expose to public or anon)
-- ============================================================================
revoke all on function
  private.ist_today(),
  private.is_minor_ist(date),
  private.try_uuid(text),
  private.apply_invite_for_verified_user(uuid, uuid, uuid, text, uuid),
  private.can_read_channel(uuid),
  private.required_fields_present(jsonb, jsonb),
  public.link_verified_account(uuid),
  public.confirm_guardian(uuid, text, text),
  public.update_my_profile(text, date, text, boolean),
  public.submit_guardian_request(text, text),
  public.staff_actions(text, uuid, jsonb),
  public.staff_move_assignment(uuid, uuid, uuid, date),
  public.staff_bulk_invite(jsonb, boolean),
  public.refresh_center_stats(date),
  public.get_center_scores(date),
  public.delete_my_account(),
  public.save_sadhana_entry(date, jsonb, boolean, bigint),
  public.get_card_lock_status(date),
  public.get_my_streak(),
  public.create_announcement(text, text, uuid, uuid, timestamptz),
  public.acknowledge_post(uuid),
  public.mark_channel_read(uuid, timestamptz),
  public.admin_upsert_syllabus_item(uuid, text, text, uuid),
  public.admin_delete_syllabus_item(uuid),
  public.mark_syllabus_progress(uuid, uuid, boolean)
from public, anon, authenticated;

grant execute on function
  private.can_read_channel(uuid),
  public.link_verified_account(uuid),
  public.confirm_guardian(uuid, text, text),
  public.update_my_profile(text, date, text, boolean),
  public.submit_guardian_request(text, text),
  public.staff_actions(text, uuid, jsonb),
  public.staff_move_assignment(uuid, uuid, uuid, date),
  public.staff_bulk_invite(jsonb, boolean),
  public.refresh_center_stats(date),
  public.get_center_scores(date),
  public.delete_my_account(),
  public.save_sadhana_entry(date, jsonb, boolean, bigint),
  public.get_card_lock_status(date),
  public.get_my_streak(),
  public.create_announcement(text, text, uuid, uuid, timestamptz),
  public.acknowledge_post(uuid),
  public.mark_channel_read(uuid, timestamptz),
  public.admin_upsert_syllabus_item(uuid, text, text, uuid),
  public.admin_delete_syllabus_item(uuid),
  public.mark_syllabus_progress(uuid, uuid, boolean)
to authenticated;

grant execute on function public.refresh_center_stats(date) to service_role;
grant execute on all functions in schema public to service_role;
