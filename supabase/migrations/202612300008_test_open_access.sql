-- TEST-only open access switch.
-- The hosted TEST seed turns this on; production must leave it false.
-- Open access creates a devotee assignment only. It never creates staff access.

alter table public.app_config
  drop constraint if exists app_config_key_check;

alter table public.app_config
  add constraint app_config_key_check check (key in (
    'min_android_version',
    'min_android_code',
    'apk_download_url',
    'maintenance_message',
    'pause_reminders',
    'pause_announcements',
    'pause_signup',
    'open_test_access'
  ));

insert into public.app_config(key, value)
values ('open_test_access', 'false'::jsonb)
on conflict (key) do nothing;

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
  v_open_test_access boolean := false;
  v_default_center uuid;
  v_default_batch uuid;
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

  if v_profile.status <> 'pending' or v_profile.center_id is not null then
    return false;
  end if;

  select * into v_invite
  from public.invitations
  where email = v_email
    and accepted_at is null
    and expires_at > now()
  for update;

  if found then
    return private.apply_invite_for_verified_user(
      p_user_id,
      v_invite.center_id,
      v_invite.batch_id,
      v_invite.invite_role,
      v_invite.id
    );
  end if;

  select coalesce((value #>> '{}')::boolean, false)
    into v_open_test_access
  from public.app_config
  where key = 'open_test_access';

  if not v_open_test_access then
    return false;
  end if;

  select c.id, b.id
    into v_default_center, v_default_batch
  from public.centers c
  join public.batches b on b.center_id = c.id
  where not b.exclude_from_averages
  order by c.id, b.id
  limit 1;

  if v_default_center is null or v_default_batch is null then
    raise exception 'test_access_seed_missing' using errcode = 'P0002';
  end if;

  update public.profiles
  set status = 'active',
      center_id = v_default_center,
      batch_id = v_default_batch,
      joined_on = v_today,
      updated_at = now()
  where user_id = p_user_id;

  if not exists (
    select 1
    from public.devotee_assignments
    where user_id = p_user_id
      and from_date = v_today
  ) then
    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    values (p_user_id, v_today, v_default_center, v_default_batch);
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (
    null,
    'test_open_access_auto_activate',
    p_user_id,
    jsonb_build_object(
      'test_only', true,
      'center_id', v_default_center,
      'batch_id', v_default_batch
    )
  );

  return true;
end;
$$;

revoke all on function public.link_verified_account(uuid) from public, anon;
grant execute on function public.link_verified_account(uuid) to authenticated, service_role;
