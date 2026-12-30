-- Version 1 forced first-login / reset temporary password change gate.
-- Never edits earlier migrations 0001..202612300006.

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

create or replace function public.complete_required_password_change()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_had_flag boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select p.must_change_password into v_had_flag
  from public.profiles p
  where p.user_id = v_uid
  for update;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  update public.profiles
  set must_change_password = false,
      updated_at = pg_catalog.now()
  where user_id = v_uid;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (
    v_uid,
    'complete_required_password_change',
    v_uid,
    pg_catalog.jsonb_build_object('cleared', true, 'was_required', coalesce(v_had_flag, false))
  );

  return pg_catalog.jsonb_build_object('ok', true, 'must_change_password', false);
end;
$$;

revoke all on function public.complete_required_password_change() from public, anon, authenticated;
grant execute on function public.complete_required_password_change() to authenticated, service_role;
