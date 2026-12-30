-- Consumer-owned writes that must stay caller-bound. No role/status/center/batch
-- fields are accepted from the client.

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
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if length(trim(coalesce(p_full_name, ''))) not between 2 and 80 then
    raise exception 'invalid_full_name' using errcode = '22023';
  end if;
  if p_birth_date is null or p_birth_date > (now() at time zone 'Asia/Kolkata')::date then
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
  if not found then raise exception 'profile_not_found' using errcode = 'P0002'; end if;
  if v_phone is not null then
    insert into public.consents(user_id, kind, version, granted)
    values (auth.uid(), 'phone_sharing', 'v1', true)
    on conflict (user_id, kind, version) do update set granted = true, created_at = now();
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
      and date_part('year', age((now() at time zone 'Asia/Kolkata')::date, p.birth_date)) < 18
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

revoke all on function public.update_my_profile(text, date, text, boolean) from public, anon;
revoke all on function public.submit_guardian_request(text, text) from public, anon;
grant execute on function public.update_my_profile(text, date, text, boolean) to authenticated;
grant execute on function public.submit_guardian_request(text, text) to authenticated;
