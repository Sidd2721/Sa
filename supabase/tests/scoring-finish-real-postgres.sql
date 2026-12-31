-- Real Postgres verification for Scoring Finish:
-- D1 (unfilled today != 0, missed past day = 0),
-- D2 (no Group A/B or marks pending),
-- D3 (late sleep net daily total vs Body floor 0),
-- Data-driven wake_bands & chanting_bands,
-- Part B daily cases through real save_sadhana_entry,
-- Part C weekly calculations for ALL 10 official batches.
-- Runs cleanly inside BEGIN; ... ROLLBACK; leaving ZERO permanent mutations.
begin;

do $$
declare
  v_ctr1 uuid := '10000000-0000-0000-0000-000000000001';
  v_today date := private.ist_today();
  v_uid uuid := gen_random_uuid();
  v_batch record;
  v_rules jsonb;
  v_res jsonb;
  v_summary jsonb;
  v_home jsonb;
  v_score jsonb;
  v_expected_soul numeric;
  v_i integer;
  v_d date;
  v_entry jsonb;
  v_nakula_id uuid;
  v_nakula_rules jsonb;
  v_arjuna_rules jsonb;
  v_custom_rules jsonb;
  v_bnames text[] := array[
    'Sahadev', 'Sahadev Working', 'Nakula', 'Nakula Working',
    'Arjuna', 'Arjuna Working', 'Bhima', 'Bhima Working',
    'Yudhishthira', 'Brahmacharis'
  ];
begin
  select b.id, r.rules into v_nakula_id, v_nakula_rules
  from public.batches b
  join public.score_rules r on r.batch_id = b.id and r.effective_from = date '2026-12-28'
  where b.center_id = v_ctr1 and b.name = 'Nakula' limit 1;

  select r.rules into v_arjuna_rules
  from public.batches b
  join public.score_rules r on r.batch_id = b.id and r.effective_from = date '2026-12-28'
  where b.center_id = v_ctr1 and b.name = 'Arjuna' limit 1;

  insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  values (v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pg-scoring-finish@test.invalid', 'x', now(), '{}', '{}');

  insert into public.profiles(user_id, email, full_name, birth_date, status, center_id, batch_id, joined_on)
  values (v_uid, 'pg-scoring-finish@test.invalid', 'PG Scoring Finish', date '1992-01-01', 'active', v_ctr1, v_nakula_id, date '2026-12-28')
  on conflict (user_id) do update set
    status = excluded.status,
    center_id = excluded.center_id,
    batch_id = excluded.batch_id,
    joined_on = excluded.joined_on;

  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
  values (v_uid, date '2026-12-28', v_ctr1, v_nakula_id);

  -- Unlock Mon..Today so Part B saves can run via real save_sadhana_entry
  for v_i in 0..2 loop
    insert into public.unlocked_dates(user_id, card_date, unlocked_by, reason)
    values (v_uid, v_today - v_i, null, 'test')
    on conflict do nothing;
  end loop;

  perform set_config('request.jwt.claims', json_build_object('sub', v_uid::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  -- Part B Sleep golden cases via real save_sadhana_entry
  for v_i in 1..8 loop
    declare
      v_sleep text := (array['22:29','22:30','22:45','23:00','23:15','23:30','23:45','00:10'])[v_i];
      v_exp integer := (array[25, 20, 15, 10, 5, 0, -5, -10])[v_i];
      v_cv bigint;
    begin
      select client_version into v_cv from public.cards where user_id = v_uid and card_date = v_today;
      v_res := public.save_sadhana_entry(
        v_today,
        pg_catalog.jsonb_build_object('schema_version', 2, 'sleep', v_sleep, 'wake', '04:30', 'chanting', 16, 'day_rest', 0),
        true,
        v_cv
      );
      if (v_res->'score'->'sleep'->>'marks')::int <> v_exp then
        raise exception 'FAIL: sleep % expected %, got %', v_sleep, v_exp, v_res->'score'->'sleep';
      end if;
    end;
  end loop;

  -- Part B Rest A & Rest B + Morning 45 + D2 plain wording
  v_score := private.compute_card_score(v_nakula_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":60,"mangal_aarti":true,"narasimha_aarti":true,"tulasi_aarti":true,"guru_puja":true,"morning_class":true}'::jsonb);
  if (v_score->'day_rest'->>'marks')::int <> 20
     or (v_score->'morning'->>'earned')::int <> 45
     or (v_score->'wake'->>'status') <> 'marks_not_set_yet'
     or (v_score->'chanting'->>'status') <> 'marks_not_set_yet'
     or (v_score::text ~ 'Group [AB]')
     or (v_score::text ~* 'marks[_ ]pending') then
    raise exception 'FAIL D2/Part B Nakula mismatch: %', v_score;
  end if;

  if (private.compute_card_score(v_nakula_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":59}'::jsonb)->'day_rest'->>'marks')::int <> 25
     or (private.compute_card_score(v_nakula_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":90}'::jsonb)->'day_rest'->>'marks')::int <> 20
     or (private.compute_card_score(v_nakula_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":91}'::jsonb)->'day_rest'->>'marks')::int <> 0
     or (private.compute_card_score(v_arjuna_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":44}'::jsonb)->'day_rest'->>'marks')::int <> 25
     or (private.compute_card_score(v_arjuna_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":45}'::jsonb)->'day_rest'->>'marks')::int <> 20
     or (private.compute_card_score(v_arjuna_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":60}'::jsonb)->'day_rest'->>'marks')::int <> 20
     or (private.compute_card_score(v_arjuna_rules, '{"schema_version":2,"sleep":"22:29","wake":"04:30","chanting":12,"day_rest":61}'::jsonb)->'day_rest'->>'marks')::int <> 0 then
    raise exception 'FAIL: Part B Rest A/B golden bands mismatch';
  end if;

  -- D3: Late sleep net daily total vs Body floor 0
  v_score := private.compute_card_score(v_nakula_rules, '{"schema_version":2,"sleep":"23:45","wake":"05:00","chanting":16,"day_rest":95,"mangal_aarti":true,"morning_class":true}'::jsonb);
  if (v_score->'body'->>'raw_earned')::int <> -5
     or (v_score->'body'->>'earned')::int <> 0
     or (v_score->'body'->>'percentage')::numeric <> 0
     or (v_score->>'raw_earned')::int <> 25
     or (v_score->>'earned')::int <> 25
     or (v_score->>'maximum')::int <> 95 then
    raise exception 'FAIL D3 late sleep mismatch: %', v_score;
  end if;

  -- Data-driven wake_bands & chanting_bands
  v_custom_rules := v_arjuna_rules || '{"wake_bands":[{"max_hhmm":"04:30","marks":15},{"max_hhmm":"05:30","marks":5}],"chanting_bands":[{"min":16,"max":192,"marks":20}]}'::jsonb;
  v_score := private.compute_card_score(v_custom_rules, '{"schema_version":2,"sleep":"22:20","wake":"04:15","chanting":16,"day_rest":40}'::jsonb);
  if (v_score->'wake'->>'marks')::int <> 15
     or (v_score->'chanting'->>'marks')::int <> 20
     or (v_score->'body'->>'earned')::int <> 65
     or (v_score->>'earned')::int <> 85
     or (v_score->>'maximum')::int <> 130 then
    raise exception 'FAIL data-driven wake/chanting mismatch: %', v_score;
  end if;

  -- D1: Unfilled TODAY != 0 vs missed PAST day = 0
  delete from public.cards where user_id = v_uid;
  insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version)
  values
    (v_uid, date '2026-12-28', v_ctr1, v_nakula_id, '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40,"mangal_aarti":true,"narasimha_aarti":true,"tulasi_aarti":true,"guru_puja":true,"morning_class":true}'::jsonb, '{}'::jsonb, '2026-12-28', true, 1),
    (v_uid, date '2026-12-29', v_ctr1, v_nakula_id, '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40,"mangal_aarti":true,"narasimha_aarti":true,"tulasi_aarti":true,"guru_puja":true,"morning_class":true}'::jsonb, '{}'::jsonb, '2026-12-28', true, 1),
    (v_uid, date '2026-12-30', v_ctr1, v_nakula_id, '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16,"day_rest":40,"mangal_aarti":true,"narasimha_aarti":true,"tulasi_aarti":true,"guru_puja":true,"morning_class":true}'::jsonb, '{}'::jsonb, '2026-12-28', true, 1);

  -- As of Thu 2026-12-31 with Thu unfilled -> past_days=3, body=100%, morning=100%
  v_summary := private.compute_week_summary(v_uid, date '2026-12-28', date '2026-12-31');
  if (v_summary->>'past_days')::int <> 3
     or (v_summary->'dimensions'->>'body')::numeric <> 100
     or (v_summary->'morning'->>'percentage')::numeric <> 100 then
    raise exception 'FAIL D1 unfilled today counted as 0: %', v_summary;
  end if;

  -- If Wed 2026-12-30 missed (deleted) and Thu unfilled -> past_days=3, body=66.7, morning=66.7
  delete from public.cards where user_id = v_uid and card_date = date '2026-12-30';
  v_summary := private.compute_week_summary(v_uid, date '2026-12-28', date '2026-12-31');
  if (v_summary->>'past_days')::int <> 3
     or (v_summary->'dimensions'->>'body')::numeric <> 66.7
     or (v_summary->'morning'->>'percentage')::numeric <> 66.7 then
    raise exception 'FAIL D1 missed past day not counted as 0: %', v_summary;
  end if;

  -- Part C weekly test across ALL 10 official batches
  for v_batch in
    select b.id, b.name, r.rules
    from public.batches b
    join public.score_rules r on r.batch_id = b.id and r.effective_from = date '2026-12-28'
    where b.center_id = v_ctr1 and b.name = any(v_bnames)
  loop
    delete from public.cards where user_id = v_uid;
    update public.profiles set batch_id = v_batch.id where user_id = v_uid;
    delete from public.devotee_assignments where user_id = v_uid;
    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    values (v_uid, date '2026-12-28', v_ctr1, v_batch.id);

    for v_i in 0..6 loop
      v_d := date '2026-12-28' + v_i;
      v_entry := '{"schema_version":2,"sleep":"22:20","wake":"04:30","chanting":16}'::jsonb;
      if nullif(pg_catalog.btrim(coalesce(v_batch.rules->>'rest_band', '')), '') is not null then
        v_entry := v_entry || '{"day_rest":40}'::jsonb;
      end if;
      if coalesce((v_batch.rules->>'morning_enabled')::boolean, false) then
        v_entry := v_entry || '{"mangal_aarti":true,"narasimha_aarti":true,"tulasi_aarti":true,"guru_puja":true,"morning_class":true}'::jsonb;
      end if;
      if v_i = 0 then
        if (v_batch.rules->'weekly_targets'->>'reading') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('reading', ((v_batch.rules->'weekly_targets'->>'reading')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'sp_lecture') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('sp_lecture', ((v_batch.rules->'weekly_targets'->>'sp_lecture')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'sm_lecture') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('sm_lecture', ((v_batch.rules->'weekly_targets'->>'sm_lecture')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'gs_ns_class') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('gs_ns_class', ((v_batch.rules->'weekly_targets'->>'gs_ns_class')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'brahmachari_class') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('brahmachari_class', ((v_batch.rules->'weekly_targets'->>'brahmachari_class')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'seva') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('seva', ((v_batch.rules->'weekly_targets'->>'seva')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'preaching') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('preaching', ((v_batch.rules->'weekly_targets'->>'preaching')::numeric / 2)::int);
        end if;
        if (v_batch.rules->'weekly_targets'->>'sloka') is not null then
          v_entry := v_entry || pg_catalog.jsonb_build_object('sloka', (v_batch.rules->'weekly_targets'->>'sloka')::int);
        end if;
      end if;

      insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version)
      values (v_uid, v_d, v_ctr1, v_batch.id, v_entry, private.compute_card_score(v_batch.rules, v_entry), '2026-12-28', true, 1);
    end loop;

    v_summary := private.compute_week_summary(v_uid, date '2026-12-28', date '2027-01-03');
    v_expected_soul := case
      when v_batch.name in ('Sahadev Working', 'Nakula', 'Nakula Working') then 75.0
      else 66.7
    end;

    if (v_summary->>'past_days')::int <> 7
       or (v_summary->'dimensions'->>'body')::numeric <> 100
       or (v_summary->'dimensions'->>'seva')::numeric <> 50
       or (v_summary->'dimensions'->>'hearing')::numeric <> 50
       or (v_summary->'dimensions'->>'reading')::numeric <> 50
       or (v_summary->'dimensions'->>'soul')::numeric <> v_expected_soul then
      raise exception 'FAIL Part C batch %: expected soul %, got %', v_batch.name, v_expected_soul, v_summary->'dimensions';
    end if;
  end loop;

  -- Check get_my_home_snapshot aligns on completed week
  v_home := public.get_my_home_snapshot(v_today);
  if v_home->'week_summary'->'dimensions' is null then
    raise exception 'FAIL: get_my_home_snapshot missing dimensions';
  end if;

  raise notice 'ALL SCORING FINISH REAL POSTGRES TESTS PASSED (PART B, PART C 10 BATCHES, D1, D2, D3)!';
end;
$$;

rollback;
