-- Real Postgres verification suite for Release 1 Phase 1 & Phase 2.
-- Runs cleanly inside BEGIN; ... ROLLBACK; leaving ZERO permanent test mutations.
begin;

do $$
declare
  v_rules_nakula jsonb;
  v_rules_arjuna jsonb;
  v_score jsonb;
  v_val jsonb;
  v_ctr1 uuid := '10000000-0000-0000-0000-000000000001';
  v_batch_arjuna_w uuid;
  v_batch_nakula uuid;
  v_batch_sahadev uuid;
  v_uid_a uuid := gen_random_uuid();
  v_uid_b uuid := gen_random_uuid();
  v_uid_admin uuid := gen_random_uuid();
  v_week_start date := date '2026-12-28';
  v_summary jsonb;
  v_post_id uuid;
  v_home jsonb;
  v_overview jsonb;
  v_devotees jsonb;
begin
  -- 1. Check cron state, open_test_access removal, min_android_code=6, and strict anon privilege lock
  if exists (select 1 from public.app_config where key = 'open_test_access') then
    raise exception 'FAIL: open_test_access still present in app_config';
  end if;
  if coalesce((select (value #>> '{}')::int from public.app_config where key = 'min_android_code'), 0) <> 6 then
    raise exception 'FAIL: min_android_code expected 6';
  end if;
  if exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('public', p.oid, 'EXECUTE'))
      and not (n.nspname = 'public' and p.proname = 'get_app_runtime_config')
  ) then
    raise exception 'FAIL: non-prelogin function is callable by anon or public';
  end if;
  if exists (
    select 1 from cron.job
    where jobname in ('sadhana-send-push-every-minute', 'sadhana-reminders-1930-ist', 'sadhana-reminders-2100-ist', 'sadhana-reminders-2230-ist')
  ) then
    raise exception 'FAIL: legacy push/reminder cron job still scheduled';
  end if;
  if not exists (select 1 from cron.job where jobname = 'sadhana-refresh-center-stats-5min') then
    raise exception 'FAIL: sadhana-refresh-center-stats-5min not scheduled';
  end if;

  -- 2. Check all 10 official batches on TEST Center 1 & TEST_ONLY closure
  if (
    select count(*) from public.batches
    where center_id = v_ctr1
      and name in ('Sahadev','Sahadev Working','Nakula','Nakula Working','Arjuna','Arjuna Working','Bhima','Bhima Working','Yudhishthira','Brahmacharis')
  ) <> 10 then
    raise exception 'FAIL: center 1 does not have all 10 official batches';
  end if;
  if exists (
    select 1 from public.batches
    where center_id = v_ctr1 and name in ('Sahadev','Sahadev Working') and not exclude_from_averages
  ) then
    raise exception 'FAIL: Sahadev / Sahadev Working must exclude_from_averages = true';
  end if;
  if exists (
    select 1 from public.score_rules
    where coalesce((rules->>'test_only')::boolean, false) = true
      and (effective_to is null or effective_to >= date '2026-12-28')
  ) then
    raise exception 'FAIL: TEST_ONLY rules still open >= 2026-12-28';
  end if;

  -- 3. Golden tests in real Postgres
  if private.score_sleep_marks('22:29') <> 25
     or private.score_sleep_marks('22:30') <> 20
     or private.score_sleep_marks('22:45') <> 15
     or private.score_sleep_marks('23:15') <> 5
     or private.score_sleep_marks('23:30') <> 0
     or private.score_sleep_marks('23:45') <> -5
     or private.score_sleep_marks('00:10') <> -10
     or private.score_sleep_marks('01:00') <> -30 then
    raise exception 'FAIL: sleep golden bands mismatch';
  end if;

  if private.score_day_rest_marks(0, 'A') <> 25
     or private.score_day_rest_marks(59, 'A') <> 25
     or private.score_day_rest_marks(60, 'A') <> 20
     or private.score_day_rest_marks(90, 'A') <> 20
     or private.score_day_rest_marks(91, 'A') <> 0
     or private.score_day_rest_marks(0, 'B') <> 25
     or private.score_day_rest_marks(44, 'B') <> 25
     or private.score_day_rest_marks(45, 'B') <> 20
     or private.score_day_rest_marks(60, 'B') <> 20
     or private.score_day_rest_marks(61, 'B') <> 0 then
    raise exception 'FAIL: rest A/B golden bands mismatch';
  end if;

  select b.id, r.rules into v_batch_nakula, v_rules_nakula
  from public.batches b
  join public.score_rules r on r.batch_id = b.id and r.effective_from = date '2026-12-28'
  where b.center_id = v_ctr1 and b.name = 'Nakula' limit 1;

  select r.rules into v_rules_arjuna
  from public.batches b
  join public.score_rules r on r.batch_id = b.id and r.effective_from = date '2026-12-28'
  where b.center_id = v_ctr1 and b.name = 'Arjuna' limit 1;

  select b.id into v_batch_arjuna_w from public.batches b where b.center_id = v_ctr1 and b.name = 'Arjuna Working' limit 1;
  select b.id into v_batch_sahadev from public.batches b where b.center_id = v_ctr1 and b.name = 'Sahadev' limit 1;

  v_score := private.compute_card_score(v_rules_arjuna, '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40}'::jsonb);
  if (v_score->'body'->>'earned')::int <> 50 or (v_score->'body'->>'maximum')::int <> 50 then
    raise exception 'FAIL: Arjuna sleep 22:20 + rest 40 expected 50/50, got %', v_score;
  end if;

  v_score := private.compute_card_score(v_rules_nakula, '{"schema_version":2,"sleep":"22:45","wake":"04:45","chanting":16,"day_rest":60,"mangal_aarti":true,"morning_class":true}'::jsonb);
  if (v_score->'body'->>'earned')::int <> 35
     or (v_score->'body'->>'maximum')::int <> 50
     or (v_score->'morning'->>'earned')::int <> 30
     or (v_score->'morning'->>'maximum')::int <> 45 then
    raise exception 'FAIL: Nakula golden case mismatch: %', v_score;
  end if;

  -- 4. Strict validation tests
  v_val := private.validate_official_card_entry('{"schema_version":2,"sleep":"banana","wake":"05:00","chanting":16,"day_rest":0}'::jsonb, v_rules_nakula, true);
  if (v_val->>'valid')::boolean then raise exception 'FAIL: banana sleep accepted'; end if;
  v_val := private.validate_official_card_entry('{"schema_version":2,"sleep":"22:00","wake":"05:00","chanting":999999,"day_rest":0}'::jsonb, v_rules_nakula, true);
  if (v_val->>'valid')::boolean then raise exception 'FAIL: 999999 chanting accepted'; end if;
  v_val := private.validate_official_card_entry('{"schema_version":1,"sleep":"22:00","wake":"05:00","chanting":16,"day_rest":0}'::jsonb, v_rules_nakula, true);
  if (v_val->>'valid')::boolean or (v_val->>'code') <> 'app_update_required' then
    raise exception 'FAIL: schema_version=1 not rejected with app_update_required';
  end if;

  -- 5. Uninvited link_verified_account + save_sadhana_entry + weekly summary + PII announcement + overview + home snapshot
  insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  values
    (v_uid_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pg-uninvited@test.invalid', 'x', now(), '{}', '{"full_name":"Uninvited Minor","birth_date":"2012-01-01"}'),
    (v_uid_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pg-arjuna@test.invalid', 'x', now(), '{}', '{"full_name":"PG Arjuna"}'),
    (v_uid_admin, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pg-admin@test.invalid', 'x', now(), '{}', '{"full_name":"PG Admin"}');

  if public.link_verified_account(v_uid_a) then
    raise exception 'FAIL: uninvited minor auto-activated by link_verified_account';
  end if;
  if exists (select 1 from public.profiles where user_id = v_uid_a and status <> 'pending') then
    raise exception 'FAIL: uninvited minor status is not pending';
  end if;

  insert into public.profiles(user_id, email, full_name, birth_date, status, center_id, batch_id, joined_on)
  values
    (v_uid_b, 'pg-arjuna@test.invalid', 'PG Arjuna', '1995-01-01', 'active', v_ctr1, v_batch_arjuna_w, date '2026-12-28'),
    (v_uid_admin, 'pg-admin@test.invalid', 'PG Admin', '1985-01-01', 'active', v_ctr1, v_batch_nakula, date '2026-12-01')
  on conflict (user_id) do update set
    status = excluded.status,
    center_id = excluded.center_id,
    batch_id = excluded.batch_id,
    birth_date = excluded.birth_date,
    joined_on = excluded.joined_on;
  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
  values (v_uid_b, date '2026-12-28', v_ctr1, v_batch_arjuna_w);
  insert into public.staff_members(user_id, role, center_id, totp_enrolled_at)
  values (v_uid_admin, 'admin', null, now());

  -- Simulate Reading 150 of 300 on Arjuna Working
  insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version)
  values (
    v_uid_b, date '2026-12-28', v_ctr1, v_batch_arjuna_w,
    '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40,"reading":150}'::jsonb,
    private.compute_card_score(v_rules_arjuna, '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40,"reading":150}'::jsonb),
    '2026-12-28', true, 1
  );
  v_summary := private.compute_week_summary(v_uid_b, date '2026-12-28', date '2026-12-29');
  if (v_summary->'targets'->'reading'->>'percentage')::numeric <> 50.0 then
    raise exception 'FAIL: Reading 150/300 expected 50.0, got %', v_summary->'targets'->'reading';
  end if;

  -- Simulate authenticated admin aal2 for create_announcement + overview + devotees
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid_admin::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);

  v_post_id := public.create_announcement(
    'Chart Update 2026-12-28',
    'Please check your marks for chanting and ask your center via phone or email if needed.',
    v_ctr1, null, now(), null
  );
  if v_post_id is null then raise exception 'FAIL: valid announcement with words marks/phone/email failed'; end if;

  begin
    perform public.create_announcement('Bad', 'Email me at leak@example.com', v_ctr1, null, now(), null);
    raise exception 'FAIL: real email address in announcement was allowed';
  exception when sqlstate '22023' then null;
  end;

  begin
    perform public.create_announcement('Bad', 'Call +91 98765 43210 now', v_ctr1, null, now(), null);
    raise exception 'FAIL: real phone number in announcement was allowed';
  exception when sqlstate '22023' then null;
  end;

  v_overview := public.get_staff_dashboard_overview(v_week_start, v_ctr1);
  if (v_overview->>'filled_count')::int > (v_overview->>'total_count')::int then
    raise exception 'FAIL: filled_count > total_count';
  end if;

  v_devotees := public.get_staff_devotees(null, null, v_ctr1, null, 20, 0, 'name_asc', null, v_week_start);
  if jsonb_array_length(v_devotees->'rows') < 1 then
    raise exception 'FAIL: get_staff_devotees returned empty';
  end if;

  -- Test home snapshot & save_sadhana_entry validation / dirty marking as v_uid_b
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid_b::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  v_home := public.get_my_home_snapshot(date '2026-12-28');
  if (v_home->'week_summary'->'targets'->'reading'->>'done')::int <> 150 then
    raise exception 'FAIL: get_my_home_snapshot mismatch: %', v_home;
  end if;

  begin
    perform public.save_sadhana_entry(date '2026-12-27', '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":30}'::jsonb, true, null);
    raise exception 'FAIL: pre-2026-12-28 card write was allowed';
  exception when sqlstate '42501' then null;
  end;

  begin
    perform public.save_sadhana_entry(private.ist_today(), '{"schema_version":2,"sleep":"banana","wake":"04:30","chanting":16,"day_rest":30}'::jsonb, true, null);
    raise exception 'FAIL: banana sleep allowed in save_sadhana_entry';
  exception when sqlstate '22023' then null;
  end;

  begin
    perform public.save_sadhana_entry(private.ist_today(), '{"schema_version":1,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":30}'::jsonb, true, null);
    raise exception 'FAIL: schema_version=1 allowed in save_sadhana_entry';
  exception when sqlstate '22023' then null;
  end;

  -- Valid save marks center_stats_dirty without refreshing center_stats synchronously
  delete from public.center_stats_dirty where center_id = v_ctr1;
  v_score := public.save_sadhana_entry(
    private.ist_today(),
    '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40,"reading":30}'::jsonb,
    true,
    null
  );
  if (v_score->>'state') <> 'saved' then
    raise exception 'FAIL: valid save_sadhana_entry failed: %', v_score;
  end if;
  if not exists (
    select 1 from public.center_stats_dirty
    where center_id = v_ctr1 and week_start = date_trunc('week', private.ist_today()::timestamp)::date
  ) then
    raise exception 'FAIL: save_sadhana_entry did not mark center_stats_dirty';
  end if;

  -- Admin move batch works & updates assignment + profile
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid_admin::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform public.staff_move_batch(v_uid_b, v_batch_nakula, date '2026-12-28', v_ctr1);
  if not exists (select 1 from public.profiles where user_id = v_uid_b and batch_id = v_batch_nakula) then
    raise exception 'FAIL: staff_move_batch did not update profile batch_id';
  end if;

  raise notice 'ALL REAL POSTGRES RELEASE 1 ASSERTIONS PASSED!';
end;
$$;

rollback;
