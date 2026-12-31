-- Release 1 Phase 4: Raise min_android_code to 6 and lock down PUBLIC/anon function execution.
-- New forward migration only.

-- 1. Raise min_android_code to 6 (matches Android versionCode 6 / 1.0.5)
insert into public.app_config(key, value)
values ('min_android_code', '6'::jsonb)
on conflict (key) do update
  set value = '6'::jsonb,
      updated_at = now();

create or replace function public.get_app_runtime_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'min_android_version', coalesce((select value #>> '{}' from public.app_config where key = 'min_android_version'), '1.0.0'),
    'min_android_code', coalesce((select (value #>> '{}')::integer from public.app_config where key = 'min_android_code'), 6),
    'apk_download_url', coalesce((select value #>> '{}' from public.app_config where key = 'apk_download_url'), ''),
    'maintenance_message', coalesce((select value #>> '{}' from public.app_config where key = 'maintenance_message'), ''),
    'pause_reminders', coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'pause_reminders'), false),
    'pause_announcements', coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'pause_announcements'), false),
    'pause_signup', coalesce((select (value #>> '{}')::boolean from public.app_config where key = 'pause_signup'), false),
    'min_card_schema_version', coalesce((select (value #>> '{}')::integer from public.app_config where key = 'min_card_schema_version'), 2),
    'card_validation_bounds', coalesce(
      (select value from public.app_config where key = 'card_validation_bounds'),
      '{"chanting_min":0,"chanting_max":192,"sloka_min":0,"sloka_max":20,"minute_min":0,"minute_max":960,"total_minutes_max":1440,"max_seva_note_length":500}'::jsonb
    )
  );
$$;

-- 2. Drop obsolete single-arg refresh_center_stats_internal overload left from 202612300009
drop function if exists private.refresh_center_stats_internal(date);

-- 3. Revoke PUBLIC and anon EXECUTE on every non-extension function in public and private
do $$
declare
  v_fn record;
begin
  for v_fn in
    select
      format('%I.%I(%s)', n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid)) as fn_sig
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and not exists (
        select 1 from pg_catalog.pg_depend d
        where d.objid = p.oid and d.deptype = 'e'
      )
  loop
    execute format('revoke all on function %s from public, anon', v_fn.fn_sig);
  end loop;
end;
$$;

-- 4. Grant pre-login EXECUTE ONLY on public.get_app_runtime_config(), and authenticated grants for RLS helpers
grant execute on function public.get_app_runtime_config() to anon, authenticated, service_role;

grant execute on function
  private.current_user_active(),
  private.is_staff_aal2(),
  private.is_staff_admin(),
  private.can_access_center(uuid),
  private.can_access_user(uuid),
  private.staff_role_for(uuid),
  public.log_profile_view(uuid)
to authenticated, service_role;

-- 5. Prevent future functions in public/private from inheriting default PUBLIC execute
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema private revoke execute on functions from public, anon;
