-- Clean up TEST-only Google trial access objects introduced by aborted 202612310001
-- so account linking is strictly invitation-only everywhere (TEST and LIVE).

delete from public.app_config where key = 'test_google_trial';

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
    'min_card_schema_version',
    'card_validation_bounds'
  ));

create or replace function public.link_verified_account(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
security definer
set search_path = ''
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

  v_email := lower(pg_catalog.btrim(v_user.email));
  v_raw_name := pg_catalog.btrim(coalesce(v_user.raw_user_meta_data->>'full_name', ''));
  if pg_catalog.length(v_raw_name) < 2 then
    v_name := 'New devotee';
  else
    v_name := pg_catalog.left(v_raw_name, 80);
  end if;

  v_birth_text := pg_catalog.btrim(coalesce(v_user.raw_user_meta_data->>'birth_date', ''));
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

  if not found then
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

revoke all on function public.link_verified_account(uuid) from public, anon;
grant execute on function public.link_verified_account(uuid) to authenticated, service_role;
