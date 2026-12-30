-- Auth linking and app-open/consent writes. Direct table writes remain revoked.
alter table public.consents add column if not exists granted boolean not null default true;

create or replace function public.link_verified_account(p_user_id uuid default auth.uid())
returns boolean language plpgsql security definer set search_path = public, private, auth
as $$
declare
  v_user auth.users;
  v_profile public.profiles;
  v_invite public.invitations;
  v_name text;
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then raise exception 'user_mismatch' using errcode = '42501'; end if;
  select * into v_user from auth.users where id = p_user_id;
  if not found or v_user.email is null or v_user.email_confirmed_at is null then return false; end if;
  v_name := coalesce(nullif(trim(v_user.raw_user_meta_data->>'full_name'), ''), 'New devotee');
  insert into public.profiles(user_id, email, full_name, birth_date)
    values(p_user_id, lower(trim(v_user.email)), left(v_name, 80), current_date)
    on conflict (user_id) do nothing;
  select * into v_profile from public.profiles where user_id = p_user_id;
  select * into v_invite from public.invitations where email = lower(trim(v_user.email)) and accepted_at is null and expires_at > now() for update;
  if not found or v_profile.status <> 'pending' or v_profile.center_id is not null then return false; end if;
  update public.profiles set center_id = v_invite.center_id, batch_id = v_invite.batch_id, joined_on = (now() at time zone 'Asia/Kolkata')::date, status = 'active', updated_at = now() where user_id = p_user_id;
  if v_invite.invite_role in ('in_charge', 'admin') then
    insert into public.staff_members(user_id, role, center_id) values(p_user_id, v_invite.invite_role::public.staff_role, v_invite.center_id) on conflict (user_id) do nothing;
  end if;
  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    select p_user_id, (now() at time zone 'Asia/Kolkata')::date, v_invite.center_id, v_invite.batch_id
    where not exists(select 1 from public.devotee_assignments a where a.user_id = p_user_id);
  update public.invitations set accepted_at = now() where id = v_invite.id;
  insert into public.audit_log(actor_id, action, target_user_id, detail) values(auth.uid(), 'link_verified_invitation', p_user_id, jsonb_build_object('center_id', v_invite.center_id));
  return true;
end;
$$;

create or replace function public.handle_verified_auth_user()
returns trigger language plpgsql security definer set search_path = public, private, auth
as $$ begin perform public.link_verified_account(new.id); return new; end $$;
drop trigger if exists auth_user_verified_link on auth.users;
create trigger auth_user_verified_link after insert or update of email_confirmed_at, email on auth.users
for each row when (new.email_confirmed_at is not null) execute function public.handle_verified_auth_user();

create or replace function public.record_app_open()
returns void language plpgsql security definer set search_path = public, private, auth
as $$ begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.user_days(user_id, day) values(auth.uid(), (now() at time zone 'Asia/Kolkata')::date)
    on conflict (user_id, day) do update set opened_at = now();
  update public.profiles set last_seen_at = now(), updated_at = now() where user_id = auth.uid();
end $$;

create or replace function public.record_consent(p_kind public.consent_kind, p_version text, p_granted boolean)
returns void language plpgsql security definer set search_path = public, private, auth
as $$ begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_kind = 'guardian' then raise exception 'guardian_staff_only' using errcode = '42501'; end if;
  if length(trim(p_version)) not between 1 and 64 then raise exception 'invalid_consent_version'; end if;
  insert into public.consents(user_id, kind, version, granted) values(auth.uid(), p_kind, trim(p_version), p_granted)
    on conflict (user_id, kind, version) do update set granted = excluded.granted, created_at = now();
end $$;

revoke all on function public.link_verified_account(uuid), public.record_app_open(), public.record_consent(public.consent_kind, text, boolean) from public, anon;
grant execute on function public.link_verified_account(uuid), public.record_app_open(), public.record_consent(public.consent_kind, text, boolean) to authenticated;
grant execute on all functions in schema public to service_role;
