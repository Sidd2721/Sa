-- Scoring Finish (D1, D2, D3, Data-Driven Wake/Chanting in score_rules).
-- New forward migration only. Zero edits to 0001..0014.

-- ============================================================================
-- 1. Helper Functions: Data-driven Wake & Chanting Bands + Plain Rest Text
-- ============================================================================
create or replace function private.describe_day_rest_rule(p_rest_band text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_rest_band = 'A' then 'Under 60 min = 25, 60-90 min = 20, over 90 min = 0'
    when p_rest_band = 'B' then 'Under 45 min = 25, 45-60 min = 20, over 60 min = 0'
    else 'Not tracked for this batch'
  end;
$$;

create or replace function private.score_wake_bands(
  p_wake text,
  p_wake_bands jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_max integer := 0;
  v_mins integer;
  v_band jsonb;
  v_min_str text;
  v_max_str text;
  v_min_m integer;
  v_max_m integer;
  v_marks integer := null;
begin
  if p_wake_bands is null
     or pg_catalog.jsonb_typeof(p_wake_bands) <> 'array'
     or pg_catalog.jsonb_array_length(p_wake_bands) = 0 then
    return pg_catalog.jsonb_build_object('enabled', false, 'marks', null, 'maximum', 0);
  end if;

  select coalesce(max(greatest((b->>'marks')::integer, 0)), 0)
    into v_max
  from pg_catalog.jsonb_array_elements(p_wake_bands) as b;

  v_mins := private.parse_real_hhmm(p_wake);
  if v_mins is null then
    return pg_catalog.jsonb_build_object('enabled', true, 'marks', null, 'maximum', v_max);
  end if;

  v_marks := 0;
  for v_band in select value from pg_catalog.jsonb_array_elements(p_wake_bands)
  loop
    v_min_str := coalesce(nullif(pg_catalog.btrim(v_band->>'min_hhmm'), ''), nullif(pg_catalog.btrim(v_band->>'minHHMM'), ''));
    v_max_str := coalesce(nullif(pg_catalog.btrim(v_band->>'max_hhmm'), ''), nullif(pg_catalog.btrim(v_band->>'maxHHMM'), ''));
    v_min_m := case when v_min_str is not null then private.parse_real_hhmm(v_min_str) else null end;
    v_max_m := case when v_max_str is not null then private.parse_real_hhmm(v_max_str) else null end;
    if (v_min_m is null or v_mins >= v_min_m) and (v_max_m is null or v_mins <= v_max_m) then
      v_marks := coalesce((v_band->>'marks')::integer, 0);
      exit;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object('enabled', true, 'marks', v_marks, 'maximum', v_max);
end;
$$;

create or replace function private.score_chanting_bands(
  p_rounds integer,
  p_chanting_bands jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_max integer := 0;
  v_band jsonb;
  v_min integer;
  v_max_r integer;
  v_marks integer := null;
begin
  if p_chanting_bands is null
     or pg_catalog.jsonb_typeof(p_chanting_bands) <> 'array'
     or pg_catalog.jsonb_array_length(p_chanting_bands) = 0 then
    return pg_catalog.jsonb_build_object('enabled', false, 'marks', null, 'maximum', 0);
  end if;

  select coalesce(max(greatest((b->>'marks')::integer, 0)), 0)
    into v_max
  from pg_catalog.jsonb_array_elements(p_chanting_bands) as b;

  if p_rounds is null or p_rounds < 0 then
    return pg_catalog.jsonb_build_object('enabled', true, 'marks', null, 'maximum', v_max);
  end if;

  v_marks := 0;
  for v_band in select value from pg_catalog.jsonb_array_elements(p_chanting_bands)
  loop
    v_min := coalesce((v_band->>'min')::integer, 0);
    v_max_r := coalesce((v_band->>'max')::integer, 192);
    if p_rounds >= v_min and p_rounds <= v_max_r then
      v_marks := coalesce((v_band->>'marks')::integer, 0);
      exit;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object('enabled', true, 'marks', v_marks, 'maximum', v_max);
end;
$$;

-- ============================================================================
-- 2. Seed Function Update (keeps wake_bands & chanting_bands null/blank)
-- ============================================================================
create or replace function private.seed_official_batches_for_center(p_center_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_spec record;
  v_batch_id uuid;
  v_req jsonb;
begin
  if p_center_id is null then
    return;
  end if;

  for v_spec in
    select * from (values
      ('Sahadev', true, null::text, false, null::integer, '{"reading":60,"sp_lecture":60,"sm_lecture":null,"gs_ns_class":null,"brahmachari_class":null,"seva":60,"preaching":null,"sloka":1}'::jsonb),
      ('Sahadev Working', true, null::text, true, null::integer, '{"reading":120,"sp_lecture":60,"sm_lecture":null,"gs_ns_class":null,"brahmachari_class":null,"seva":120,"preaching":null,"sloka":1}'::jsonb),
      ('Nakula', false, 'A'::text, true, null::integer, '{"reading":150,"sp_lecture":60,"sm_lecture":null,"gs_ns_class":null,"brahmachari_class":null,"seva":120,"preaching":null,"sloka":1}'::jsonb),
      ('Nakula Working', false, 'A'::text, true, null::integer, '{"reading":180,"sp_lecture":60,"sm_lecture":null,"gs_ns_class":null,"brahmachari_class":null,"seva":120,"preaching":null,"sloka":2}'::jsonb),
      ('Arjuna', false, 'B'::text, true, null::integer, '{"reading":210,"sp_lecture":60,"sm_lecture":60,"gs_ns_class":60,"brahmachari_class":null,"seva":150,"preaching":60,"sloka":1}'::jsonb),
      ('Arjuna Working', false, 'B'::text, true, null::integer, '{"reading":300,"sp_lecture":60,"sm_lecture":60,"gs_ns_class":60,"brahmachari_class":null,"seva":150,"preaching":90,"sloka":2}'::jsonb),
      ('Bhima', false, 'B'::text, true, null::integer, '{"reading":270,"sp_lecture":60,"sm_lecture":60,"gs_ns_class":60,"brahmachari_class":null,"seva":150,"preaching":60,"sloka":2}'::jsonb),
      ('Bhima Working', false, 'B'::text, true, null::integer, '{"reading":300,"sp_lecture":60,"sm_lecture":60,"gs_ns_class":60,"brahmachari_class":null,"seva":150,"preaching":150,"sloka":2}'::jsonb),
      ('Yudhishthira', false, 'B'::text, true, null::integer, '{"reading":300,"sp_lecture":90,"sm_lecture":90,"gs_ns_class":90,"brahmachari_class":null,"seva":150,"preaching":150,"sloka":2}'::jsonb),
      ('Brahmacharis', false, 'B'::text, true, 360, '{"reading":420,"sp_lecture":90,"sm_lecture":90,"gs_ns_class":null,"brahmachari_class":270,"seva":210,"preaching":2520,"sloka":2}'::jsonb)
    ) as t(name, exclude_avg, rest_band, morning_enabled, preach_daily, targets)
  loop
    select b.id into v_batch_id
    from public.batches b
    where b.center_id = p_center_id
      and lower(pg_catalog.btrim(b.name)) = lower(v_spec.name)
    order by b.created_at asc
    limit 1;

    if v_batch_id is null then
      insert into public.batches(center_id, name, exclude_from_averages)
      values (p_center_id, v_spec.name, v_spec.exclude_avg)
      returning id into v_batch_id;
    end if;

    insert into public.channels(center_id, batch_id, name)
    select p_center_id, v_batch_id, 'Announcements'
    where not exists (
      select 1 from public.channels ch
      where ch.center_id = p_center_id and ch.batch_id = v_batch_id
    );

    if not exists (
      select 1 from public.score_rules r
      where r.batch_id = v_batch_id
        and coalesce((r.rules->>'test_only')::boolean, false) = false
        and (r.effective_to is null or r.effective_to >= date '2026-12-28')
    ) then
      v_req := case
        when v_spec.rest_band in ('A', 'B') then '["sleep","wake","chanting","day_rest"]'::jsonb
        else '["sleep","wake","chanting"]'::jsonb
      end;

      insert into public.score_rules(batch_id, effective_from, effective_to, rules)
      values (
        v_batch_id,
        date '2026-12-28',
        null,
        pg_catalog.jsonb_build_object(
          'scoring_model', 'official_v1',
          'test_only', false,
          'schema_version', 2,
          'batch_name', v_spec.name,
          'exclude_from_averages', v_spec.exclude_avg,
          'rest_band', v_spec.rest_band,
          'morning_enabled', v_spec.morning_enabled,
          'morning_marks', '{"mangal_aarti":10,"narasimha_aarti":5,"tulasi_aarti":5,"guru_puja":5,"morning_class":20}'::jsonb,
          'wake_bands', null,
          'chanting_bands', null,
          'chanting_target', 16,
          'preaching_daily_target', v_spec.preach_daily,
          'required_fields', v_req,
          'weekly_targets', v_spec.targets,
          'validation', '{"min_schema_version":2,"chanting_min":0,"chanting_max":192,"sloka_min":0,"sloka_max":20,"minute_min":0,"minute_max":960,"total_minutes_max":1440}'::jsonb
        )
      );
    end if;
  end loop;
end;
$$;

-- Backfill empty wake_bands / chanting_bands / chanting_target keys onto existing official_v1 rules
update public.score_rules
set rules = rules
  || case when not (rules ? 'wake_bands') then '{"wake_bands":null}'::jsonb else '{}'::jsonb end
  || case when not (rules ? 'chanting_bands') then '{"chanting_bands":null}'::jsonb else '{}'::jsonb end
  || case when not (rules ? 'chanting_target') then '{"chanting_target":16}'::jsonb else '{}'::jsonb end
where coalesce(rules->>'scoring_model', '') = 'official_v1'
  and (not (rules ? 'wake_bands') or not (rules ? 'chanting_bands') or not (rules ? 'chanting_target'));

-- ============================================================================
-- 3. D2 + D3 + Data-driven Wake/Chanting in private.compute_card_score
-- ============================================================================
create or replace function private.compute_card_score(p_rules jsonb, p_entry jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_test_only boolean := coalesce((p_rules->>'test_only')::boolean, false);
  v_model text := coalesce(p_rules->>'scoring_model', '');
  v_rest_band text := nullif(pg_catalog.btrim(coalesce(p_rules->>'rest_band', '')), '');
  v_rest_rule_summary text := private.describe_day_rest_rule(v_rest_band);
  v_morning_enabled boolean := coalesce((p_rules->>'morning_enabled')::boolean, false);
  v_chant_target integer := coalesce((p_rules->>'chanting_target')::integer, 16);

  v_sleep_str text;
  v_wake_str text;
  v_sleep_marks integer;
  v_rest_val integer;
  v_rest_marks integer;
  v_rest_max integer;

  v_wake_eval jsonb;
  v_wake_enabled boolean;
  v_wake_marks integer;
  v_wake_max integer;

  v_chant_val integer;
  v_chant_eval jsonb;
  v_chant_enabled boolean;
  v_chant_marks integer;
  v_chant_max integer;

  v_raw_body integer;
  v_body_earned integer;
  v_body_max integer;
  v_body_pct numeric;

  v_mangal boolean;
  v_narasimha boolean;
  v_tulasi boolean;
  v_guru boolean;
  v_mclass boolean;
  v_morning_earned integer := 0;
  v_morning_max integer := 0;

  v_raw_total integer;
  v_earned integer;
  v_max integer;
  v_pct numeric;
  v_complete boolean;
  v_reasons text[] := '{}'::text[];

  -- Provisional / generic variables preserved for pre-2026-12-28 charts
  v_field jsonb;
  v_band jsonb;
  v_key text;
  v_dim text;
  v_val numeric;
  v_marks numeric;
  v_field_max numeric;
  v_p_earned numeric := 0;
  v_p_max numeric := 0;
  v_dims jsonb := '{}'::jsonb;
  v_dim_earned jsonb := '{}'::jsonb;
  v_dim_max jsonb := '{}'::jsonb;
  v_p_complete boolean := true;
  v_chanting numeric := null;
  v_morning text := '';
  v_sloka text := '';
  v_wake_min integer := null;
  v_sleep_min integer := null;
  v_day_rest numeric := null;
  v_seva numeric := null;
  v_reading numeric := null;
  v_hearing numeric := null;
  v_chant_pts numeric := 0;
  v_morning_pts numeric := 0;
  v_sloka_pts numeric := 0;
  v_wake_pts numeric := 0;
  v_sleep_pts numeric := 0;
  v_rest_pts numeric := 0;
  v_seva_pts numeric := 0;
  v_reading_pts numeric := 0;
  v_hearing_pts numeric := 0;
begin
  if p_rules is null then
    return pg_catalog.jsonb_build_object(
      'blocked', true,
      'reason', 'official_score_chart_missing',
      'test_only', true
    );
  end if;

  if v_model = 'official_v1' then
    v_sleep_str := case
      when p_entry is not null and pg_catalog.jsonb_typeof(p_entry->'sleep') = 'string'
           and private.parse_real_hhmm(p_entry->>'sleep') is not null
        then pg_catalog.btrim(p_entry->>'sleep')
      else null
    end;
    v_wake_str := case
      when p_entry is not null and pg_catalog.jsonb_typeof(p_entry->'wake') = 'string'
           and private.parse_real_hhmm(p_entry->>'wake') is not null
        then pg_catalog.btrim(p_entry->>'wake')
      else null
    end;
    v_sleep_marks := private.score_sleep_marks(v_sleep_str);

    if p_entry is not null and private.is_whole_int_in_range(p_entry->'day_rest', 0, 960) then
      v_rest_val := (p_entry->>'day_rest')::integer;
    end if;
    v_rest_marks := private.score_day_rest_marks(v_rest_val, v_rest_band);
    v_rest_max := case when v_rest_band in ('A', 'B') then 25 else 0 end;

    v_wake_eval := private.score_wake_bands(v_wake_str, p_rules->'wake_bands');
    v_wake_enabled := coalesce((v_wake_eval->>'enabled')::boolean, false);
    v_wake_marks := case when v_wake_eval->'marks' is not null and pg_catalog.jsonb_typeof(v_wake_eval->'marks') = 'number' then (v_wake_eval->>'marks')::integer else null end;
    v_wake_max := coalesce((v_wake_eval->>'maximum')::integer, 0);

    if p_entry is not null and private.is_whole_int_in_range(p_entry->'chanting', 0, 192) then
      v_chant_val := (p_entry->>'chanting')::integer;
    end if;
    v_chant_eval := private.score_chanting_bands(v_chant_val, p_rules->'chanting_bands');
    v_chant_enabled := coalesce((v_chant_eval->>'enabled')::boolean, false);
    v_chant_marks := case when v_chant_eval->'marks' is not null and pg_catalog.jsonb_typeof(v_chant_eval->'marks') = 'number' then (v_chant_eval->>'marks')::integer else null end;
    v_chant_max := coalesce((v_chant_eval->>'maximum')::integer, 0);

    v_raw_body :=
      coalesce(v_sleep_marks, 0)
      + case when v_rest_band in ('A', 'B') then coalesce(v_rest_marks, 0) else 0 end
      + case when v_wake_enabled then coalesce(v_wake_marks, 0) else 0 end;
    v_body_earned := greatest(0, v_raw_body);
    v_body_max := 25 + v_rest_max + v_wake_max;
    v_body_pct := case when v_body_max = 0 then null else round((v_body_earned::numeric / v_body_max::numeric) * 100, 1) end;

    v_mangal := coalesce((p_entry->>'mangal_aarti')::boolean, false);
    v_narasimha := coalesce((p_entry->>'narasimha_aarti')::boolean, false);
    v_tulasi := coalesce((p_entry->>'tulasi_aarti')::boolean, false);
    v_guru := coalesce((p_entry->>'guru_puja')::boolean, false);
    v_mclass := coalesce((p_entry->>'morning_class')::boolean, false);

    if v_morning_enabled then
      v_morning_max := 45;
      v_morning_earned :=
        (case when v_mangal then 10 else 0 end)
        + (case when v_narasimha then 5 else 0 end)
        + (case when v_tulasi then 5 else 0 end)
        + (case when v_guru then 5 else 0 end)
        + (case when v_mclass then 20 else 0 end);
    end if;

    v_raw_total := v_raw_body + v_morning_earned + case when v_chant_enabled then coalesce(v_chant_marks, 0) else 0 end;
    v_earned := greatest(0, v_raw_total);
    v_max := v_body_max + v_morning_max + v_chant_max;
    v_pct := case when v_max = 0 then null else round((v_earned::numeric / v_max::numeric) * 100, 1) end;
    v_complete :=
      v_sleep_marks is not null
      and v_wake_str is not null
      and v_chant_val is not null
      and (v_rest_band is null or v_rest_marks is not null);

    if v_sleep_str is not null and v_sleep_marks is not null then
      v_reasons := array_append(v_reasons, 'Sleep ' || v_sleep_str || ': ' || v_sleep_marks::text || ' of 25');
    end if;
    if v_rest_band in ('A', 'B') and v_rest_val is not null and v_rest_marks is not null then
      v_reasons := array_append(v_reasons, 'Day rest ' || v_rest_val::text || ' min: ' || v_rest_marks::text || ' of 25 (' || v_rest_rule_summary || ')');
    end if;
    if v_wake_enabled then
      if v_wake_str is not null and v_wake_marks is not null then
        v_reasons := array_append(v_reasons, 'Wake-up ' || v_wake_str || ': ' || v_wake_marks::text || ' of ' || v_wake_max::text);
      end if;
    else
      v_reasons := array_append(v_reasons, 'Wake-up: marks not set yet');
    end if;
    if v_morning_enabled then
      v_reasons := array_append(v_reasons, 'Morning ' || v_morning_earned::text || ' of 45');
    end if;
    if v_chant_enabled then
      if v_chant_val is not null and v_chant_marks is not null then
        v_reasons := array_append(v_reasons, 'Chanting ' || v_chant_val::text || ' rounds: ' || v_chant_marks::text || ' of ' || v_chant_max::text);
      end if;
    elsif v_chant_val is not null then
      v_reasons := array_append(v_reasons, 'Chanting ' || v_chant_val::text || ' of ' || v_chant_target::text || ' rounds (marks not set yet)');
    else
      v_reasons := array_append(v_reasons, 'Chanting: marks not set yet');
    end if;
    if v_raw_body < 0 and v_earned <> (v_body_earned + v_morning_earned) then
      v_reasons := array_append(v_reasons, 'Body ' || v_body_pct::text || '% (raw ' || v_raw_body::text || ' of ' || v_body_max::text || '); daily net total ' || v_earned::text || ' of ' || v_max::text);
    end if;

    return pg_catalog.jsonb_build_object(
      'blocked', false,
      'test_only', false,
      'provisional', false,
      'scoring_model', 'official_v1',
      'schema_version', 2,
      'sleep', pg_catalog.jsonb_build_object('value', v_sleep_str, 'marks', v_sleep_marks, 'maximum', 25),
      'day_rest', pg_catalog.jsonb_build_object('value', v_rest_val, 'band', v_rest_band, 'marks', v_rest_marks, 'maximum', v_rest_max, 'rule_summary', v_rest_rule_summary),
      'wake', pg_catalog.jsonb_build_object(
        'value', v_wake_str,
        'marks', v_wake_marks,
        'maximum', v_wake_max,
        'status', case when v_wake_enabled then 'scored' else 'marks_not_set_yet' end
      ),
      'chanting', pg_catalog.jsonb_build_object(
        'value', v_chant_val,
        'target', v_chant_target,
        'marks', v_chant_marks,
        'maximum', v_chant_max,
        'status', case when v_chant_enabled then 'scored' else 'marks_not_set_yet' end
      ),
      'body', pg_catalog.jsonb_build_object(
        'raw_earned', v_raw_body,
        'earned', v_body_earned,
        'maximum', v_body_max,
        'percentage', v_body_pct
      ),
      'morning', pg_catalog.jsonb_build_object(
        'enabled', v_morning_enabled,
        'earned', v_morning_earned,
        'maximum', v_morning_max,
        'items', pg_catalog.jsonb_build_object(
          'mangal_aarti', v_mangal,
          'narasimha_aarti', v_narasimha,
          'tulasi_aarti', v_tulasi,
          'guru_puja', v_guru,
          'morning_class', v_mclass
        )
      ),
      'dimensions', pg_catalog.jsonb_build_object(
        'body', v_body_pct,
        'morning', case when v_morning_max = 0 then null else round((v_morning_earned::numeric / v_morning_max::numeric) * 100, 1) end
      ),
      'raw_earned', v_raw_total,
      'earned', v_earned,
      'maximum', v_max,
      'percentage', v_pct,
      'complete', v_complete,
      'reasons', pg_catalog.to_jsonb(v_reasons)
    );
  end if;

  if pg_catalog.jsonb_typeof(p_rules->'fields') = 'array' and pg_catalog.jsonb_array_length(p_rules->'fields') > 0 then
    for v_field in select value from pg_catalog.jsonb_array_elements(p_rules->'fields')
    loop
      v_key := v_field->>'key';
      v_dim := coalesce(nullif(v_field->>'dimension', ''), 'soul');
      select coalesce(max(greatest((b->>'marks')::numeric, 0)), 0)
        into v_field_max
      from pg_catalog.jsonb_array_elements(coalesce(v_field->'bands', '[]'::jsonb)) as b;

      v_p_max := v_p_max + v_field_max;
      v_dim_max := pg_catalog.jsonb_set(v_dim_max, array[v_dim], pg_catalog.to_jsonb(coalesce((v_dim_max->>v_dim)::numeric, 0) + v_field_max), true);

      if p_entry is null or not (p_entry ? v_key) or pg_catalog.jsonb_typeof(p_entry->v_key) <> 'number' then
        v_p_complete := false;
        continue;
      end if;

      v_val := (p_entry->>v_key)::numeric;
      v_marks := 0;
      for v_band in select value from pg_catalog.jsonb_array_elements(coalesce(v_field->'bands', '[]'::jsonb))
      loop
        if v_val >= (v_band->>'min')::numeric and v_val <= (v_band->>'max')::numeric then
          v_marks := least(greatest((v_band->>'marks')::numeric, 0), v_field_max);
          exit;
        end if;
      end loop;

      v_p_earned := v_p_earned + v_marks;
      v_dim_earned := pg_catalog.jsonb_set(v_dim_earned, array[v_dim], pg_catalog.to_jsonb(coalesce((v_dim_earned->>v_dim)::numeric, 0) + v_marks), true);
    end loop;

    for v_dim in select key from pg_catalog.jsonb_each(v_dim_max)
    loop
      v_dims := pg_catalog.jsonb_set(
        v_dims,
        array[v_dim],
        pg_catalog.to_jsonb(
          case
            when coalesce((v_dim_max->>v_dim)::numeric, 0) = 0 then 0
            else round((coalesce((v_dim_earned->>v_dim)::numeric, 0) / (v_dim_max->>v_dim)::numeric) * 100, 1)
          end
        ),
        true
      );
    end loop;

    return pg_catalog.jsonb_build_object(
      'blocked', false,
      'test_only', v_test_only,
      'provisional', v_test_only,
      'dimensions', v_dims,
      'dimension_earned', v_dim_earned,
      'dimension_max', v_dim_max,
      'earned', round(v_p_earned, 2),
      'maximum', round(v_p_max, 2),
      'percentage', case when v_p_max = 0 then null else round((v_p_earned / v_p_max) * 100, 1) end,
      'complete', v_p_complete
    );
  end if;

  if v_model = 'provisional_v1' then
    if p_entry is not null then
      if pg_catalog.jsonb_typeof(p_entry->'chanting') = 'number' then v_chanting := greatest((p_entry->>'chanting')::numeric, 0); end if;
      v_morning := lower(pg_catalog.btrim(coalesce(p_entry->>'morning_program', '')));
      v_sloka := lower(pg_catalog.btrim(coalesce(p_entry->>'sloka', '')));
      v_wake_min := private.parse_hhmm_minutes(p_entry->>'wake');
      v_sleep_min := private.parse_hhmm_minutes(p_entry->>'sleep');
      if pg_catalog.jsonb_typeof(p_entry->'day_rest') = 'number' then v_day_rest := greatest((p_entry->>'day_rest')::numeric, 0); end if;
      if pg_catalog.jsonb_typeof(p_entry->'seva') = 'number' then v_seva := greatest((p_entry->>'seva')::numeric, 0); end if;
      if pg_catalog.jsonb_typeof(p_entry->'reading') = 'number' then v_reading := greatest((p_entry->>'reading')::numeric, 0); end if;
      if pg_catalog.jsonb_typeof(p_entry->'hearing') = 'number' then v_hearing := greatest((p_entry->>'hearing')::numeric, 0); end if;
    end if;

    if v_chanting is not null then v_chant_pts := round(least(v_chanting, 16) / 16.0 * 15.0, 2); end if;
    v_morning_pts := case when v_morning = 'attended' then 8 when v_morning = 'partial' then 4 else 0 end;
    v_sloka_pts := case when v_sloka = 'done' then 2 else 0 end;
    if v_wake_min is not null then
      v_wake_pts := case
        when v_wake_min <= 270 then 15 when v_wake_min <= 300 then 12
        when v_wake_min <= 330 then 9 when v_wake_min <= 360 then 6
        when v_wake_min <= 420 then 3 else 0
      end;
    end if;
    if v_sleep_min is not null then
      v_sleep_pts := case
        when v_sleep_min >= 1080 and v_sleep_min <= 1290 then 5
        when v_sleep_min > 1290 and v_sleep_min <= 1320 then 4
        when v_sleep_min > 1320 and v_sleep_min <= 1350 then 2 else 0
      end;
    end if;
    if v_day_rest is not null then
      v_rest_pts := case when v_day_rest = 0 then 5 when v_day_rest <= 30 then 2 else 0 end;
    end if;
    if v_seva is not null then
      v_seva_pts := case when v_seva >= 60 then 25 when v_seva >= 30 then 18 when v_seva >= 1 then 10 else 0 end;
    end if;
    if v_reading is not null then v_reading_pts := round(least(v_reading, 30) / 30.0 * 25.0, 2); end if;
    if v_hearing is not null then v_hearing_pts := round(least(v_hearing, 30) / 30.0 * 25.0, 2); end if;

    v_p_earned := (v_chant_pts + v_morning_pts + v_sloka_pts) + (v_wake_pts + v_sleep_pts + v_rest_pts) + v_seva_pts + v_reading_pts + v_hearing_pts;
    return pg_catalog.jsonb_build_object(
      'blocked', false,
      'test_only', v_test_only,
      'provisional', true,
      'scoring_model', 'provisional_v1',
      'earned', round(v_p_earned, 2),
      'maximum', 125,
      'percentage', round((v_p_earned / 125.0) * 100, 1),
      'complete', (v_wake_min is not null and v_sleep_min is not null)
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'blocked', true,
    'reason', 'official_score_chart_missing',
    'test_only', v_test_only
  );
end;
$$;

-- ============================================================================
-- 4. D1 Fix + Data-driven Wake/Chanting in private.compute_week_summary
-- ============================================================================
create or replace function private.compute_week_summary(
  p_user_id uuid,
  p_week_start date,
  p_as_of_date date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := coalesce(p_as_of_date, private.ist_today());
  v_week_start date := date_trunc('week', p_week_start::timestamp)::date;
  v_week_end date := (date_trunc('week', p_week_start::timestamp)::date + 6);
  v_has_today_card boolean := false;
  v_effective_end date;
  v_profile public.profiles;
  v_center_id uuid;
  v_batch_id uuid;
  v_batch public.batches;
  v_rules public.score_rules;
  v_targets jsonb;
  v_rest_band text;
  v_morning_enabled boolean;
  v_wake_bands jsonb;
  v_chant_bands jsonb;
  v_wake_max_day integer := 0;
  v_chant_max_day integer := 0;
  v_joined date;
  v_effective_start date;
  v_past_days integer := 0;
  v_remaining_days integer := 0;

  v_sum_reading numeric := 0;
  v_sum_sp numeric := 0;
  v_sum_sm numeric := 0;
  v_sum_gs numeric := 0;
  v_sum_bc numeric := 0;
  v_sum_seva numeric := 0;
  v_sum_preach numeric := 0;
  v_sum_sloka numeric := 0;
  v_raw_body integer := 0;
  v_morning_earned integer := 0;
  v_chant_earned integer := 0;
  v_filled_days integer := 0;

  v_t_reading integer;
  v_t_sp integer;
  v_t_sm integer;
  v_t_gs integer;
  v_t_bc integer;
  v_t_seva integer;
  v_t_preach integer;
  v_t_sloka integer;

  v_pct_reading numeric;
  v_pct_sp numeric;
  v_pct_sm numeric;
  v_pct_gs numeric;
  v_pct_bc numeric;
  v_pct_seva numeric;
  v_pct_preach numeric;
  v_pct_sloka numeric;

  v_daily_body_max integer;
  v_body_max integer;
  v_body_floored integer;
  v_body_pct numeric;
  v_morning_max integer;
  v_morning_pct numeric;
  v_chant_max integer;
  v_chant_pct numeric;
  v_hearing_pct numeric;
  v_soul_pct numeric;
  v_seva_pct numeric;
  v_overall_pct numeric;
  v_days jsonb := '[]'::jsonb;
begin
  select * into v_profile from public.profiles where user_id = p_user_id;
  if not found then
    return null;
  end if;

  select a.center_id, a.batch_id into v_center_id, v_batch_id
  from public.devotee_assignments a
  where a.user_id = p_user_id
    and a.from_date <= v_week_end
    and (a.to_date is null or a.to_date >= v_week_start)
  order by a.from_date desc
  limit 1;

  v_center_id := coalesce(v_center_id, v_profile.center_id);
  v_batch_id := coalesce(v_batch_id, v_profile.batch_id);
  if v_batch_id is null then
    return null;
  end if;

  select * into v_batch from public.batches where id = v_batch_id;
  select * into v_rules
  from public.score_rules r
  where r.batch_id = v_batch_id
    and r.effective_from <= v_week_end
    and (r.effective_to is null or r.effective_to >= v_week_start)
  order by r.effective_from desc
  limit 1;

  v_targets := coalesce(v_rules.rules->'weekly_targets', '{}'::jsonb);
  v_rest_band := nullif(pg_catalog.btrim(coalesce(v_rules.rules->>'rest_band', '')), '');
  v_morning_enabled := coalesce((v_rules.rules->>'morning_enabled')::boolean, false);
  v_wake_bands := v_rules.rules->'wake_bands';
  v_chant_bands := v_rules.rules->'chanting_bands';

  if v_wake_bands is not null and pg_catalog.jsonb_typeof(v_wake_bands) = 'array' and pg_catalog.jsonb_array_length(v_wake_bands) > 0 then
    select coalesce(max(greatest((b->>'marks')::integer, 0)), 0)
      into v_wake_max_day
    from pg_catalog.jsonb_array_elements(v_wake_bands) as b;
  end if;
  if v_chant_bands is not null and pg_catalog.jsonb_typeof(v_chant_bands) = 'array' and pg_catalog.jsonb_array_length(v_chant_bands) > 0 then
    select coalesce(max(greatest((b->>'marks')::integer, 0)), 0)
      into v_chant_max_day
    from pg_catalog.jsonb_array_elements(v_chant_bands) as b;
  end if;

  v_joined := coalesce(v_profile.joined_on, v_week_start);
  v_effective_start := greatest(v_week_start, v_joined);

  select exists (
    select 1 from public.cards c
    where c.user_id = p_user_id and c.card_date = v_today
  ) into v_has_today_card;

  -- D1: Unfilled TODAY is excluded from past_days until saved; missed PAST days (< v_today) count as 0.
  if v_today >= v_effective_start and v_today <= v_week_end then
    v_effective_end := case when v_has_today_card then v_today else (v_today - 1) end;
  elsif v_today < v_effective_start then
    v_effective_end := (v_effective_start - 1);
  else
    v_effective_end := v_week_end;
  end if;

  if v_effective_end >= v_effective_start then
    v_past_days := (v_effective_end - v_effective_start) + 1;
  end if;
  if v_today <= v_week_end then
    v_remaining_days := greatest(0, v_week_end - v_today);
  end if;

  select
    count(*)::integer,
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'reading') = 'number' then greatest((c.entry->>'reading')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sp_lecture') = 'number' then greatest((c.entry->>'sp_lecture')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sm_lecture') = 'number' then greatest((c.entry->>'sm_lecture')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'gs_ns_class') = 'number' then greatest((c.entry->>'gs_ns_class')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'brahmachari_class') = 'number' then greatest((c.entry->>'brahmachari_class')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'seva') = 'number' then greatest((c.entry->>'seva')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'preaching') = 'number' then greatest((c.entry->>'preaching')::numeric, 0) else 0 end), 0),
    coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sloka') = 'number' then greatest((c.entry->>'sloka')::numeric, 0) else 0 end), 0),
    coalesce(sum(
      case
        when c.card_date between v_effective_start and v_effective_end then
          coalesce(private.score_sleep_marks(c.entry->>'sleep'), 0)
          + case
              when v_rest_band in ('A', 'B') and private.is_whole_int_in_range(c.entry->'day_rest', 0, 960)
                then coalesce(private.score_day_rest_marks((c.entry->>'day_rest')::integer, v_rest_band), 0)
              else 0
            end
          + case
              when v_wake_max_day > 0
                then coalesce((private.score_wake_bands(c.entry->>'wake', v_wake_bands)->>'marks')::integer, 0)
              else 0
            end
        else 0
      end
    ), 0)::integer,
    coalesce(sum(
      case
        when v_morning_enabled and c.card_date between v_effective_start and v_effective_end then
          (case when coalesce((c.entry->>'mangal_aarti')::boolean, false) then 10 else 0 end)
          + (case when coalesce((c.entry->>'narasimha_aarti')::boolean, false) then 5 else 0 end)
          + (case when coalesce((c.entry->>'tulasi_aarti')::boolean, false) then 5 else 0 end)
          + (case when coalesce((c.entry->>'guru_puja')::boolean, false) then 5 else 0 end)
          + (case when coalesce((c.entry->>'morning_class')::boolean, false) then 20 else 0 end)
        else 0
      end
    ), 0)::integer,
    coalesce(sum(
      case
        when v_chant_max_day > 0
             and c.card_date between v_effective_start and v_effective_end
             and private.is_whole_int_in_range(c.entry->'chanting', 0, 192)
          then coalesce((private.score_chanting_bands((c.entry->>'chanting')::integer, v_chant_bands)->>'marks')::integer, 0)
        else 0
      end
    ), 0)::integer
  into
    v_filled_days,
    v_sum_reading,
    v_sum_sp,
    v_sum_sm,
    v_sum_gs,
    v_sum_bc,
    v_sum_seva,
    v_sum_preach,
    v_sum_sloka,
    v_raw_body,
    v_morning_earned,
    v_chant_earned
  from public.cards c
  where c.user_id = p_user_id
    and c.card_date between v_week_start and v_week_end;

  v_t_reading := nullif((v_targets->>'reading')::integer, 0);
  v_t_sp := nullif((v_targets->>'sp_lecture')::integer, 0);
  v_t_sm := nullif((v_targets->>'sm_lecture')::integer, 0);
  v_t_gs := nullif((v_targets->>'gs_ns_class')::integer, 0);
  v_t_bc := nullif((v_targets->>'brahmachari_class')::integer, 0);
  v_t_seva := nullif((v_targets->>'seva')::integer, 0);
  v_t_preach := nullif((v_targets->>'preaching')::integer, 0);
  v_t_sloka := nullif((v_targets->>'sloka')::integer, 0);

  v_pct_reading := case when v_t_reading is null then null else round(least((v_sum_reading / v_t_reading) * 100, 100), 1) end;
  v_pct_sp := case when v_t_sp is null then null else round(least((v_sum_sp / v_t_sp) * 100, 100), 1) end;
  v_pct_sm := case when v_t_sm is null then null else round(least((v_sum_sm / v_t_sm) * 100, 100), 1) end;
  v_pct_gs := case when v_t_gs is null then null else round(least((v_sum_gs / v_t_gs) * 100, 100), 1) end;
  v_pct_bc := case when v_t_bc is null then null else round(least((v_sum_bc / v_t_bc) * 100, 100), 1) end;
  v_pct_seva := case when v_t_seva is null then null else round(least((v_sum_seva / v_t_seva) * 100, 100), 1) end;
  v_pct_preach := case when v_t_preach is null then null else round(least((v_sum_preach / v_t_preach) * 100, 100), 1) end;
  v_pct_sloka := case when v_t_sloka is null then null else round(least((v_sum_sloka / v_t_sloka) * 100, 100), 1) end;

  v_daily_body_max := 25 + (case when v_rest_band in ('A', 'B') then 25 else 0 end) + v_wake_max_day;
  v_body_max := v_daily_body_max * v_past_days;
  v_body_floored := greatest(0, v_raw_body);
  v_body_pct := case when v_body_max <= 0 then null else round(least((v_body_floored::numeric / v_body_max::numeric) * 100, 100), 1) end;

  v_morning_max := case when v_morning_enabled then 45 * v_past_days else 0 end;
  v_morning_pct := case when v_morning_max <= 0 then null else round(least((v_morning_earned::numeric / v_morning_max::numeric) * 100, 100), 1) end;

  v_chant_max := v_chant_max_day * v_past_days;
  v_chant_pct := case when v_chant_max <= 0 then null else round(least((v_chant_earned::numeric / v_chant_max::numeric) * 100, 100), 1) end;

  select round(avg(val), 1) into v_hearing_pct
  from unnest(array[v_pct_sp, v_pct_sm, v_pct_gs, v_pct_bc]) as val
  where val is not null;

  select round(avg(val), 1) into v_soul_pct
  from unnest(array[v_morning_pct, v_chant_pct, v_pct_reading, v_pct_sp, v_pct_sm, v_pct_gs, v_pct_bc, v_pct_sloka]) as val
  where val is not null;

  select round(avg(val), 1) into v_seva_pct
  from unnest(array[v_pct_seva, v_pct_preach]) as val
  where val is not null;

  select round(avg(val), 1) into v_overall_pct
  from unnest(array[v_soul_pct, v_body_pct, v_seva_pct]) as val
  where val is not null;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'card_date', d::date,
    'filled', (c.id is not null),
    'is_complete', coalesce(c.is_complete, false),
    'score_percentage', case when (c.score->>'percentage') ~ '^-?\d+(\.\d+)?$' then (c.score->>'percentage')::numeric else null end
  ) order by d), '[]'::jsonb)
  into v_days
  from generate_series(v_week_start, v_week_end, interval '1 day') as d
  left join public.cards c on c.user_id = p_user_id and c.card_date = d::date;

  return pg_catalog.jsonb_build_object(
    'week_start', v_week_start,
    'week_end', v_week_end,
    'as_of_date', v_today,
    'past_days', v_past_days,
    'remaining_days', v_remaining_days,
    'batch_id', v_batch.id,
    'batch_name', v_batch.name,
    'exclude_from_averages', coalesce(v_batch.exclude_from_averages, false),
    'rules_missing', (v_rules.id is null),
    'targets', pg_catalog.jsonb_build_object(
      'reading', pg_catalog.jsonb_build_object('done', v_sum_reading, 'target', v_t_reading, 'percentage', v_pct_reading),
      'sp_lecture', pg_catalog.jsonb_build_object('done', v_sum_sp, 'target', v_t_sp, 'percentage', v_pct_sp),
      'sm_lecture', pg_catalog.jsonb_build_object('done', v_sum_sm, 'target', v_t_sm, 'percentage', v_pct_sm),
      'gs_ns_class', pg_catalog.jsonb_build_object('done', v_sum_gs, 'target', v_t_gs, 'percentage', v_pct_gs),
      'brahmachari_class', pg_catalog.jsonb_build_object('done', v_sum_bc, 'target', v_t_bc, 'percentage', v_pct_bc),
      'seva', pg_catalog.jsonb_build_object('done', v_sum_seva, 'target', v_t_seva, 'percentage', v_pct_seva),
      'preaching', pg_catalog.jsonb_build_object('done', v_sum_preach, 'target', v_t_preach, 'percentage', v_pct_preach),
      'sloka', pg_catalog.jsonb_build_object('done', v_sum_sloka, 'target', v_t_sloka, 'percentage', v_pct_sloka)
    ),
    'body', pg_catalog.jsonb_build_object(
      'raw_earned', v_raw_body,
      'floored_earned', v_body_floored,
      'maximum', v_body_max,
      'percentage', v_body_pct
    ),
    'morning', pg_catalog.jsonb_build_object(
      'enabled', v_morning_enabled,
      'earned', v_morning_earned,
      'maximum', v_morning_max,
      'percentage', v_morning_pct
    ),
    'dimensions', pg_catalog.jsonb_build_object(
      'soul', v_soul_pct,
      'body', v_body_pct,
      'seva', v_seva_pct,
      'reading', v_pct_reading,
      'hearing', v_hearing_pct
    ),
    'overall_percentage', v_overall_pct,
    'filled_days', v_filled_days,
    'days', v_days
  );
end;
$$;

-- ============================================================================
-- 5. D1 Fix + Data-driven Wake/Chanting in refresh_center_stats_internal
-- ============================================================================
create or replace function private.refresh_center_stats_internal(
  p_week_start date,
  p_center_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.ist_today();
  v_week_start date := date_trunc('week', p_week_start::timestamp)::date;
  v_week_end date := least(date_trunc('week', p_week_start::timestamp)::date + 6, v_today);
  v_full_week_end date := (date_trunc('week', p_week_start::timestamp)::date + 6);
begin
  if p_week_start is null then
    return;
  end if;

  if v_week_start >= date '2026-12-28' then
    with active_devotees as (
      select
        p.user_id,
        coalesce(a.center_id, p.center_id) as center_id,
        coalesce(a.batch_id, p.batch_id) as batch_id,
        coalesce(b.exclude_from_averages, false) as exclude_from_averages,
        coalesce(p.joined_on, v_week_start) as joined_on,
        r.rules
      from public.profiles p
      left join lateral (
        select a1.center_id, a1.batch_id
        from public.devotee_assignments a1
        where a1.user_id = p.user_id
          and a1.from_date <= v_full_week_end
          and (a1.to_date is null or a1.to_date >= v_week_start)
        order by a1.from_date desc
        limit 1
      ) a on true
      join public.batches b on b.id = coalesce(a.batch_id, p.batch_id)
      left join lateral (
        select r1.rules
        from public.score_rules r1
        where r1.batch_id = b.id
          and r1.effective_from <= v_full_week_end
          and (r1.effective_to is null or r1.effective_to >= v_week_start)
        order by r1.effective_from desc
        limit 1
      ) r on true
      where p.status = 'active'
        and coalesce(a.center_id, p.center_id) is not null
        and (p_center_id is null or coalesce(a.center_id, p.center_id) = p_center_id)
        and (p.joined_on is null or p.joined_on <= greatest(v_week_end, v_week_start))
        and (p.access_until is null or p.access_until >= greatest(v_week_start, v_today))
    ),
    devotee_windows as (
      select
        ad.*,
        greatest(v_week_start, ad.joined_on) as eff_start,
        case
          when v_today >= greatest(v_week_start, ad.joined_on) and v_today <= v_full_week_end then
            case
              when exists (select 1 from public.cards ct where ct.user_id = ad.user_id and ct.card_date = v_today)
                then v_today
              else (v_today - 1)
            end
          when v_today < greatest(v_week_start, ad.joined_on) then (greatest(v_week_start, ad.joined_on) - 1)
          else v_full_week_end
        end as eff_end,
        coalesce((
          select max(greatest((wb->>'marks')::integer, 0))
          from pg_catalog.jsonb_array_elements(
            case when pg_catalog.jsonb_typeof(ad.rules->'wake_bands') = 'array' then ad.rules->'wake_bands' else '[]'::jsonb end
          ) as wb
        ), 0) as wake_max_day,
        coalesce((
          select max(greatest((cb->>'marks')::integer, 0))
          from pg_catalog.jsonb_array_elements(
            case when pg_catalog.jsonb_typeof(ad.rules->'chanting_bands') = 'array' then ad.rules->'chanting_bands' else '[]'::jsonb end
          ) as cb
        ), 0) as chant_max_day
      from active_devotees ad
    ),
    card_sums as (
      select
        dw.user_id,
        dw.center_id,
        dw.exclude_from_averages,
        dw.rules,
        dw.wake_max_day,
        dw.chant_max_day,
        greatest(0, dw.eff_end - dw.eff_start + 1) as past_days,
        bool_or(c.id is not null) as has_card,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'reading') = 'number' then greatest((c.entry->>'reading')::numeric, 0) else 0 end), 0) as sum_reading,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sp_lecture') = 'number' then greatest((c.entry->>'sp_lecture')::numeric, 0) else 0 end), 0) as sum_sp,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sm_lecture') = 'number' then greatest((c.entry->>'sm_lecture')::numeric, 0) else 0 end), 0) as sum_sm,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'gs_ns_class') = 'number' then greatest((c.entry->>'gs_ns_class')::numeric, 0) else 0 end), 0) as sum_gs,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'brahmachari_class') = 'number' then greatest((c.entry->>'brahmachari_class')::numeric, 0) else 0 end), 0) as sum_bc,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'seva') = 'number' then greatest((c.entry->>'seva')::numeric, 0) else 0 end), 0) as sum_seva,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'preaching') = 'number' then greatest((c.entry->>'preaching')::numeric, 0) else 0 end), 0) as sum_preach,
        coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sloka') = 'number' then greatest((c.entry->>'sloka')::numeric, 0) else 0 end), 0) as sum_sloka,
        coalesce(sum(
          case
            when c.card_date between dw.eff_start and dw.eff_end then
              coalesce(private.score_sleep_marks(c.entry->>'sleep'), 0)
              + case
                  when nullif(pg_catalog.btrim(coalesce(dw.rules->>'rest_band', '')), '') in ('A', 'B')
                       and private.is_whole_int_in_range(c.entry->'day_rest', 0, 960)
                    then coalesce(private.score_day_rest_marks((c.entry->>'day_rest')::integer, dw.rules->>'rest_band'), 0)
                  else 0
                end
              + case
                  when dw.wake_max_day > 0
                    then coalesce((private.score_wake_bands(c.entry->>'wake', dw.rules->'wake_bands')->>'marks')::integer, 0)
                  else 0
                end
            else 0
          end
        ), 0) as raw_body,
        coalesce(sum(
          case
            when coalesce((dw.rules->>'morning_enabled')::boolean, false)
                 and c.card_date between dw.eff_start and dw.eff_end then
              (case when coalesce((c.entry->>'mangal_aarti')::boolean, false) then 10 else 0 end)
              + (case when coalesce((c.entry->>'narasimha_aarti')::boolean, false) then 5 else 0 end)
              + (case when coalesce((c.entry->>'tulasi_aarti')::boolean, false) then 5 else 0 end)
              + (case when coalesce((c.entry->>'guru_puja')::boolean, false) then 5 else 0 end)
              + (case when coalesce((c.entry->>'morning_class')::boolean, false) then 20 else 0 end)
            else 0
          end
        ), 0) as morning_earned,
        coalesce(sum(
          case
            when dw.chant_max_day > 0
                 and c.card_date between dw.eff_start and dw.eff_end
                 and private.is_whole_int_in_range(c.entry->'chanting', 0, 192)
              then coalesce((private.score_chanting_bands((c.entry->>'chanting')::integer, dw.rules->'chanting_bands')->>'marks')::integer, 0)
            else 0
          end
        ), 0) as chant_earned
      from devotee_windows dw
      left join public.cards c
        on c.user_id = dw.user_id
       and c.card_date between v_week_start and v_full_week_end
      group by dw.user_id, dw.center_id, dw.exclude_from_averages, dw.rules, dw.eff_start, dw.eff_end, dw.wake_max_day, dw.chant_max_day
    ),
    scored_users as (
      select
        cs.center_id,
        cs.user_id,
        not cs.exclude_from_averages as is_eligible,
        cs.has_card,
        (
          select avg(dim_pct)
          from unnest(array[
            (
              select avg(soul_item)
              from unnest(array[
                case
                  when coalesce((cs.rules->>'morning_enabled')::boolean, false) and cs.past_days > 0
                    then least((cs.morning_earned::numeric / (45.0 * cs.past_days)) * 100, 100)
                  else null
                end,
                case
                  when cs.chant_max_day > 0 and cs.past_days > 0
                    then least((cs.chant_earned::numeric / (cs.chant_max_day::numeric * cs.past_days)) * 100, 100)
                  else null
                end,
                case when nullif((cs.rules->'weekly_targets'->>'reading')::numeric, 0) is not null then least((cs.sum_reading / (cs.rules->'weekly_targets'->>'reading')::numeric) * 100, 100) else null end,
                case when nullif((cs.rules->'weekly_targets'->>'sp_lecture')::numeric, 0) is not null then least((cs.sum_sp / (cs.rules->'weekly_targets'->>'sp_lecture')::numeric) * 100, 100) else null end,
                case when nullif((cs.rules->'weekly_targets'->>'sm_lecture')::numeric, 0) is not null then least((cs.sum_sm / (cs.rules->'weekly_targets'->>'sm_lecture')::numeric) * 100, 100) else null end,
                case when nullif((cs.rules->'weekly_targets'->>'gs_ns_class')::numeric, 0) is not null then least((cs.sum_gs / (cs.rules->'weekly_targets'->>'gs_ns_class')::numeric) * 100, 100) else null end,
                case when nullif((cs.rules->'weekly_targets'->>'brahmachari_class')::numeric, 0) is not null then least((cs.sum_bc / (cs.rules->'weekly_targets'->>'brahmachari_class')::numeric) * 100, 100) else null end,
                case when nullif((cs.rules->'weekly_targets'->>'sloka')::numeric, 0) is not null then least((cs.sum_sloka / (cs.rules->'weekly_targets'->>'sloka')::numeric) * 100, 100) else null end
              ]) as soul_item
              where soul_item is not null
            ),
            case
              when cs.rules is not null and cs.past_days > 0 then
                least(
                  (greatest(0, cs.raw_body)::numeric / ((25 + case when nullif(pg_catalog.btrim(coalesce(cs.rules->>'rest_band', '')), '') in ('A', 'B') then 25 else 0 end + cs.wake_max_day) * cs.past_days)) * 100,
                  100
                )
              else null
            end,
            (
              select avg(seva_item)
              from unnest(array[
                case when nullif((cs.rules->'weekly_targets'->>'seva')::numeric, 0) is not null then least((cs.sum_seva / (cs.rules->'weekly_targets'->>'seva')::numeric) * 100, 100) else null end,
                case when nullif((cs.rules->'weekly_targets'->>'preaching')::numeric, 0) is not null then least((cs.sum_preach / (cs.rules->'weekly_targets'->>'preaching')::numeric) * 100, 100) else null end
              ]) as seva_item
              where seva_item is not null
            )
          ]) as dim_pct
          where dim_pct is not null
        ) as user_weekly_pct
      from card_sums cs
    ),
    aggregated as (
      select
        ctr.id as center_id,
        count(distinct su.user_id) filter (where su.is_eligible)::integer as eligible_count,
        case
          when count(distinct su.user_id) filter (where su.is_eligible) < 5 then null
          else round(avg(coalesce(su.user_weekly_pct, 0)) filter (where su.is_eligible), 2)
        end as average_percentage,
        count(distinct su.user_id) filter (where su.has_card)::integer as filled_count
      from public.centers ctr
      left join scored_users su on su.center_id = ctr.id
      where p_center_id is null or ctr.id = p_center_id
      group by ctr.id
    )
    insert into public.center_stats(center_id, week_start, eligible_count, average_percentage, filled_count, computed_at)
    select agg.center_id, v_week_start, agg.eligible_count, agg.average_percentage, agg.filled_count, now()
    from aggregated agg
    on conflict (center_id, week_start) do update
      set eligible_count = excluded.eligible_count,
          average_percentage = excluded.average_percentage,
          filled_count = excluded.filled_count,
          computed_at = now();
  else
    with day_assignments as (
      select
        p.user_id,
        d::date as day_date,
        a.center_id,
        coalesce(b.exclude_from_averages, false) as exclude_from_averages,
        c.id as card_id,
        case
          when pg_catalog.jsonb_typeof(c.score->'percentage') = 'number' then (c.score->>'percentage')::numeric
          when (c.score->>'percentage') ~ '^-?\d+(\.\d+)?$' then (c.score->>'percentage')::numeric
          else null
        end as card_pct
      from generate_series(v_week_start, v_week_end, interval '1 day') as d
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
      left join public.cards c on c.user_id = p.user_id and c.card_date = d::date
      where p_center_id is null or a.center_id = p_center_id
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
          else round(avg(coalesce(puc.user_weekly_pct, 0)) filter (where puc.is_eligible), 2)
        end as average_percentage,
        count(distinct puc.user_id) filter (where puc.has_card)::integer as filled_count
      from public.centers ctr
      left join per_user_center puc on puc.center_id = ctr.id
      where p_center_id is null or ctr.id = p_center_id
      group by ctr.id
    )
    insert into public.center_stats(center_id, week_start, eligible_count, average_percentage, filled_count, computed_at)
    select agg.center_id, v_week_start, agg.eligible_count, agg.average_percentage, agg.filled_count, now()
    from aggregated agg
    on conflict (center_id, week_start) do update
      set eligible_count = excluded.eligible_count,
          average_percentage = excluded.average_percentage,
          filled_count = excluded.filled_count,
          computed_at = now();
  end if;
end;
$$;

-- ============================================================================
-- 6. D1 Fix in get_staff_dashboard_overview (weakest_practice sleep on time)
-- ============================================================================
create or replace function public.get_staff_dashboard_overview(
  p_week_start date default null,
  p_center_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_center_filter uuid;
  v_today date := private.ist_today();
  v_week_start date := coalesce(date_trunc('week', p_week_start::timestamp)::date, date_trunc('week', private.ist_today()::timestamp)::date);
  v_week_end date;
  v_center_name text;
  v_total_count integer := 0;
  v_filled_count integer := 0;
  v_inactive_count integer := 0;
  v_pending_count integer := 0;
  v_pending_guardian_count integer := 0;
  v_eligible_avg_count integer := 0;
  v_avg_pct numeric := null;
  v_computed_at timestamptz := null;
  v_follow_up jsonb := '[]'::jsonb;
  v_participation_14d jsonb := '[]'::jsonb;
  v_weakest jsonb := null;
begin
  v_week_end := v_week_start + 6;
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;
  if v_role = 'in_charge' and p_center_id is not null and p_center_id is distinct from v_actor_center then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;
  v_center_filter := case when v_role = 'in_charge' then v_actor_center else p_center_id end;

  if v_center_filter is not null then
    select name into v_center_name from public.centers where id = v_center_filter;
  end if;

  with eligible_active as (
    select
      p.user_id,
      p.full_name,
      p.email,
      p.center_id,
      ctr.name as center_name,
      p.batch_id,
      b.name as batch_name,
      coalesce(b.exclude_from_averages, false) as exclude_from_averages,
      p.joined_on,
      p.last_entry_date,
      exists (
        select 1 from public.cards c
        where c.user_id = p.user_id
          and c.card_date between v_week_start and v_week_end
      ) as filled_week
    from public.profiles p
    left join public.centers ctr on ctr.id = p.center_id
    left join public.batches b on b.id = p.batch_id
    where p.status = 'active'
      and p.center_id is not null
      and (p.access_until is null or p.access_until >= v_today)
      and (v_center_filter is null or p.center_id = v_center_filter)
  )
  select
    count(*)::integer,
    count(*) filter (where filled_week)::integer,
    count(*) filter (where coalesce(last_entry_date, coalesce(joined_on, v_today) + 7) < (v_today - 7))::integer
  into v_total_count, v_filled_count, v_inactive_count
  from eligible_active;

  select
    count(*) filter (where p.status = 'pending')::integer,
    count(*) filter (
      where p.status = 'pending'
        and p.birth_date is not null
        and private.is_minor_ist(p.birth_date)
        and not exists (
          select 1 from public.consents cg
          where cg.user_id = p.user_id and cg.kind::text = 'guardian' and cg.confirmed_at is not null
        )
    )::integer
  into v_pending_count, v_pending_guardian_count
  from public.profiles p
  where v_center_filter is null or p.center_id = v_center_filter;

  if v_center_filter is not null then
    select cs.eligible_count, cs.average_percentage, cs.computed_at
      into v_eligible_avg_count, v_avg_pct, v_computed_at
    from public.center_stats cs
    where cs.center_id = v_center_filter and cs.week_start = v_week_start;
  else
    select
      coalesce(sum(cs.eligible_count), 0)::integer,
      case
        when coalesce(sum(cs.eligible_count), 0) < 5 then null
        else round(sum(coalesce(cs.average_percentage, 0) * cs.eligible_count) / nullif(sum(cs.eligible_count) filter (where cs.average_percentage is not null), 0), 2)
      end,
      max(cs.computed_at)
    into v_eligible_avg_count, v_avg_pct, v_computed_at
    from public.center_stats cs
    where cs.week_start = v_week_start;
  end if;

  with follow_rows as (
    select
      p.user_id,
      p.full_name as display_name,
      p.center_id,
      ctr.name as center_name,
      p.batch_id,
      b.name as batch_name,
      p.status,
      p.last_entry_date,
      upper(pg_catalog.left(pg_catalog.replace(p.user_id::text, '-', ''), 8)) as support_code,
      case
        when p.status = 'pending' and p.birth_date is not null and private.is_minor_ist(p.birth_date)
             and not exists (select 1 from public.consents cg where cg.user_id = p.user_id and cg.kind::text = 'guardian' and cg.confirmed_at is not null)
          then 'Guardian check needed'
        when p.status = 'pending'
          then 'Pending approval'
        when coalesce(p.last_entry_date, coalesce(p.joined_on, v_today) + 7) < (v_today - 7)
          then 'Inactive 7+ days'
        else 'Not filled this week'
      end as reason,
      case
        when p.status = 'pending' then 1
        when coalesce(p.last_entry_date, coalesce(p.joined_on, v_today) + 7) < (v_today - 7) then 2
        else 3
      end as priority
    from public.profiles p
    left join public.centers ctr on ctr.id = p.center_id
    left join public.batches b on b.id = p.batch_id
    where (v_center_filter is null or p.center_id = v_center_filter)
      and (
        p.status = 'pending'
        or (
          p.status = 'active'
          and p.center_id is not null
          and (p.access_until is null or p.access_until >= v_today)
          and (
            coalesce(p.last_entry_date, coalesce(p.joined_on, v_today) + 7) < (v_today - 7)
            or not exists (
              select 1 from public.cards c
              where c.user_id = p.user_id and c.card_date between v_week_start and v_week_end
            )
          )
        )
      )
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'user_id', fr.user_id,
    'display_name', fr.display_name,
    'center_name', fr.center_name,
    'batch_name', fr.batch_name,
    'status', fr.status,
    'last_entry_date', fr.last_entry_date,
    'reason', fr.reason,
    'support_code', fr.support_code
  )), '[]'::jsonb)
  into v_follow_up
  from (
    select * from follow_rows
    order by priority asc, last_entry_date asc nulls first, display_name asc
    limit 25
  ) fr;

  with days_14 as (
    select d::date as day_date
    from generate_series(v_today - 13, v_today, interval '1 day') as d
  ),
  active_pop as (
    select p.user_id, p.joined_on, p.access_until
    from public.profiles p
    where p.status = 'active'
      and p.center_id is not null
      and (v_center_filter is null or p.center_id = v_center_filter)
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'date', d14.day_date,
    'filled_count', coalesce((
      select count(distinct c.user_id)::integer
      from public.cards c
      join active_pop ap on ap.user_id = c.user_id
      where c.card_date = d14.day_date
    ), 0),
    'total_count', coalesce((
      select count(*)::integer
      from active_pop ap
      where (ap.joined_on is null or ap.joined_on <= d14.day_date)
        and (ap.access_until is null or ap.access_until >= d14.day_date)
    ), 0)
  ) order by d14.day_date asc), '[]'::jsonb)
  into v_participation_14d
  from days_14 d14;

  with devotee_windows as (
    select
      p.user_id,
      r.rules,
      greatest(v_week_start, coalesce(p.joined_on, v_week_start)) as eff_start,
      case
        when v_today >= greatest(v_week_start, coalesce(p.joined_on, v_week_start)) and v_today <= v_week_end then
          case
            when exists (select 1 from public.cards ct where ct.user_id = p.user_id and ct.card_date = v_today)
              then v_today
            else (v_today - 1)
          end
        when v_today < greatest(v_week_start, coalesce(p.joined_on, v_week_start)) then (greatest(v_week_start, coalesce(p.joined_on, v_week_start)) - 1)
        else v_week_end
      end as eff_end
    from public.profiles p
    join public.batches b on b.id = p.batch_id
    left join lateral (
      select r1.rules
      from public.score_rules r1
      where r1.batch_id = b.id
        and r1.effective_from <= v_week_end
        and (r1.effective_to is null or r1.effective_to >= v_week_start)
      order by r1.effective_from desc
      limit 1
    ) r on true
    where p.status = 'active'
      and not coalesce(b.exclude_from_averages, false)
      and (p.access_until is null or p.access_until >= v_today)
      and (v_center_filter is null or p.center_id = v_center_filter)
  ),
  devotee_weeks as (
    select
      dw.user_id,
      dw.rules,
      greatest(0, dw.eff_end - dw.eff_start + 1) as past_days,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'reading') = 'number' then greatest((c.entry->>'reading')::numeric, 0) else 0 end), 0) as sum_reading,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sp_lecture') = 'number' then greatest((c.entry->>'sp_lecture')::numeric, 0) else 0 end), 0) as sum_sp,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'seva') = 'number' then greatest((c.entry->>'seva')::numeric, 0) else 0 end), 0) as sum_seva,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sloka') = 'number' then greatest((c.entry->>'sloka')::numeric, 0) else 0 end), 0) as sum_sloka,
      coalesce(sum(case when c.card_date between dw.eff_start and dw.eff_end then coalesce(private.score_sleep_marks(c.entry->>'sleep'), 0) else 0 end), 0) as sum_sleep_marks
    from devotee_windows dw
    left join public.cards c on c.user_id = dw.user_id and c.card_date between v_week_start and v_week_end
    group by dw.user_id, dw.rules, dw.eff_start, dw.eff_end
  ),
  practice_avgs as (
    select practice_key, practice_label, round(avg(pct), 1) as average_pct, count(*)::integer as devotee_count
    from (
      select 'reading'::text as practice_key, 'Reading'::text as practice_label,
        least((sum_reading / nullif((rules->'weekly_targets'->>'reading')::numeric, 0)) * 100, 100) as pct
      from devotee_weeks where nullif((rules->'weekly_targets'->>'reading')::numeric, 0) is not null
      union all
      select 'sp_lecture', 'Srila Prabhupada lecture',
        least((sum_sp / nullif((rules->'weekly_targets'->>'sp_lecture')::numeric, 0)) * 100, 100)
      from devotee_weeks where nullif((rules->'weekly_targets'->>'sp_lecture')::numeric, 0) is not null
      union all
      select 'seva', 'Seva',
        least((sum_seva / nullif((rules->'weekly_targets'->>'seva')::numeric, 0)) * 100, 100)
      from devotee_weeks where nullif((rules->'weekly_targets'->>'seva')::numeric, 0) is not null
      union all
      select 'sloka', 'Sloka',
        least((sum_sloka / nullif((rules->'weekly_targets'->>'sloka')::numeric, 0)) * 100, 100)
      from devotee_weeks where nullif((rules->'weekly_targets'->>'sloka')::numeric, 0) is not null
      union all
      select 'sleep', 'Sleep on time',
        case when past_days > 0 then least(greatest(0, sum_sleep_marks)::numeric / (25.0 * past_days) * 100, 100) else null end
      from devotee_weeks
    ) metrics
    where pct is not null
    group by practice_key, practice_label
    having count(*) >= 5
  )
  select pg_catalog.jsonb_build_object(
    'key', practice_key,
    'label', practice_label,
    'average_pct', average_pct,
    'devotee_count', devotee_count
  )
  into v_weakest
  from practice_avgs
  order by average_pct asc
  limit 1;

  return pg_catalog.jsonb_build_object(
    'center_id', v_center_filter,
    'center_name', v_center_name,
    'week_start', v_week_start,
    'today', v_today,
    'updated_at', coalesce(v_computed_at, now()),
    'filled_count', v_filled_count,
    'total_count', v_total_count,
    'not_filled_count', greatest(0, v_total_count - v_filled_count),
    'inactive_count', v_inactive_count,
    'pending_count', v_pending_count,
    'pending_guardian_count', v_pending_guardian_count,
    'center_average', pg_catalog.jsonb_build_object(
      'eligible_count', coalesce(v_eligible_avg_count, 0),
      'average_percentage', v_avg_pct,
      'min_members_required', 5,
      'computed_at', v_computed_at
    ),
    'follow_up', v_follow_up,
    'participation_14d', v_participation_14d,
    'weakest_practice', v_weakest
  );
end;
$$;

-- Recompute current week center_stats with fixed D1 logic
select private.refresh_center_stats_internal(date_trunc('week', private.ist_today()::timestamp)::date, null);

-- Lock down execute on all new/updated functions
revoke all on function
  private.describe_day_rest_rule(text),
  private.score_wake_bands(text, jsonb),
  private.score_chanting_bands(integer, jsonb),
  private.seed_official_batches_for_center(uuid),
  private.compute_card_score(jsonb, jsonb),
  private.compute_week_summary(uuid, date, date),
  private.refresh_center_stats_internal(date, uuid),
  public.get_staff_dashboard_overview(date, uuid)
from public, anon, authenticated;

grant execute on function
  public.get_staff_dashboard_overview(date, uuid)
to authenticated, service_role;
