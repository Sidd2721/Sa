-- 2,000-devotee scale benchmark using a pg_temp function with an internal
-- rollback savepoint (ERRCODE P0099) so ZERO test rows persist while returning
-- real EXPLAIN (ANALYZE, BUFFERS) plans and execution timings.

create or replace function pg_temp.run_scale_bench()
returns jsonb
language plpgsql
as $$
declare
  v_ctr1 uuid := '10000000-0000-0000-0000-000000000001';
  v_ctr2 uuid := '10000000-0000-0000-0000-000000000002';
  v_b1 uuid;
  v_b2 uuid;
  v_admin uuid := gen_random_uuid();
  v_today date := private.ist_today();
  v_week date := date_trunc('week', private.ist_today()::timestamp)::date;
  v_t0 timestamptz;
  v_t1 timestamptz;
  v_ms_refresh numeric;
  v_ms_overview numeric;
  v_ms_devotees numeric;
  v_ms_home numeric;
  v_sample_user uuid;
  v_res_overview jsonb;
  v_res_devotees jsonb;
  v_plan_profiles jsonb;
  v_plan_cards jsonb;
  v_out jsonb := '{}'::jsonb;
begin
  begin
    select id into v_b1 from public.batches where center_id = v_ctr1 and name = 'Nakula' limit 1;
    select id into v_b2 from public.batches where center_id = v_ctr2 and name = 'Arjuna' limit 1;

    insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
    select
      gen_random_uuid(),
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'scale-' || g || '@test.invalid',
      'x',
      now(),
      '{}',
      '{}'
    from generate_series(1, 2000) as g;

    insert into public.profiles(user_id, email, full_name, birth_date, status, center_id, batch_id, joined_on, last_entry_date)
    select
      u.id,
      u.email,
      'Scale User ' || row_number() over (),
      date '1992-01-01',
      'active',
      case when row_number() over () <= 1000 then v_ctr1 else v_ctr2 end,
      case when row_number() over () <= 1000 then v_b1 else v_b2 end,
      v_week - 14,
      v_today
    from auth.users u
    where u.email like 'scale-%@test.invalid'
    on conflict (user_id) do update set
      full_name = excluded.full_name,
      birth_date = excluded.birth_date,
      status = excluded.status,
      center_id = excluded.center_id,
      batch_id = excluded.batch_id,
      joined_on = excluded.joined_on,
      last_entry_date = excluded.last_entry_date;

    select user_id into v_sample_user from public.profiles where email = 'scale-1@test.invalid' limit 1;

    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    select p.user_id, p.joined_on, p.center_id, p.batch_id
    from public.profiles p
    where p.email like 'scale-%@test.invalid';

    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version)
    select
      p.user_id,
      v_week + d,
      p.center_id,
      p.batch_id,
      '{"schema_version":2,"sleep":"22:25","wake":"04:30","chanting":16,"day_rest":30,"reading":40,"sp_lecture":20,"seva":30}'::jsonb,
      '{"percentage":90}'::jsonb,
      '2026-12-28',
      true,
      1
    from public.profiles p
    cross join generate_series(0, 3) as d
    where p.email like 'scale-%@test.invalid'
      and (v_week + d) <= v_today;

    insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
    values (v_admin, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'scale-admin@test.invalid', 'x', now(), '{}', '{}');
    insert into public.profiles(user_id, email, full_name, birth_date, status, center_id, batch_id, joined_on)
    values (v_admin, 'scale-admin@test.invalid', 'Scale Admin', date '1980-01-01', 'active', v_ctr1, v_b1, v_week - 30)
    on conflict (user_id) do update set
      full_name = excluded.full_name,
      birth_date = excluded.birth_date,
      status = excluded.status,
      center_id = excluded.center_id,
      batch_id = excluded.batch_id,
      joined_on = excluded.joined_on;
    insert into public.staff_members(user_id, role, center_id, totp_enrolled_at)
    values (v_admin, 'admin', null, now());

    v_t0 := clock_timestamp();
    perform private.refresh_center_stats_internal(v_week, null);
    v_t1 := clock_timestamp();
    v_ms_refresh := round(extract(epoch from (v_t1 - v_t0)) * 1000, 1);

    perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    v_t0 := clock_timestamp();
    v_res_overview := public.get_staff_dashboard_overview(v_week, null);
    v_t1 := clock_timestamp();
    v_ms_overview := round(extract(epoch from (v_t1 - v_t0)) * 1000, 1);

    v_t0 := clock_timestamp();
    v_res_devotees := public.get_staff_devotees(null, null, null, null, 50, 0, 'name_asc', null, v_week);
    v_t1 := clock_timestamp();
    v_ms_devotees := round(extract(epoch from (v_t1 - v_t0)) * 1000, 1);

    perform set_config('request.jwt.claims', json_build_object('sub', v_sample_user::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
    v_t0 := clock_timestamp();
    perform public.get_my_home_snapshot(v_today);
    v_t1 := clock_timestamp();
    v_ms_home := round(extract(epoch from (v_t1 - v_t0)) * 1000, 1);

    execute 'explain (analyze, buffers, format json)
      select p.user_id, p.full_name, p.status, p.last_entry_date
      from public.profiles p
      where p.center_id = $1 and p.status = ''active''
      order by p.full_name asc
      limit 50' into v_plan_profiles using v_ctr1;

    execute 'explain (analyze, buffers, format json)
      select c.card_date, c.entry, c.score, c.is_complete
      from public.cards c
      where c.center_id = $1 and c.card_date >= date ''2026-12-28''' into v_plan_cards using v_ctr1;

    v_out := jsonb_build_object(
      'devotees_inserted', 2000,
      'refresh_center_stats_ms', v_ms_refresh,
      'get_staff_dashboard_overview_ms', v_ms_overview,
      'overview_filled_of_total', (v_res_overview->>'filled_count') || '/' || (v_res_overview->>'total_count'),
      'get_staff_devotees_page50_ms', v_ms_devotees,
      'devotees_total', (v_res_devotees->>'total')::int,
      'get_my_home_snapshot_ms', v_ms_home,
      'profiles_query_ms', v_plan_profiles->0->'Execution Time',
      'profiles_plan_node', v_plan_profiles->0->'Plan'->>'Node Type',
      'cards_query_ms', v_plan_cards->0->'Execution Time',
      'cards_plan_node', v_plan_cards->0->'Plan'->>'Node Type'
    );

    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then
    return v_out;
  end;
end;
$$;

select pg_temp.run_scale_bench() as scale_benchmark_rolled_back;
