-- Forward migration: provisional (TEST_ONLY) 5-category Sadhana scoring,
-- automatic center_stats refresh on card save, 90-day card detail window,
-- and backfill of existing TEST_ONLY cards.

create or replace function private.parse_hhmm_minutes(p_time text)
returns integer
language plpgsql
immutable
set search_path = public, private
as $$
declare
  v_parts text[];
  v_h integer;
  v_m integer;
begin
  if p_time is null or trim(p_time) !~ '^\d{1,2}:\d{2}(:\d{2})?$' then
    return null;
  end if;
  v_parts := string_to_array(trim(p_time), ':');
  v_h := v_parts[1]::integer;
  v_m := v_parts[2]::integer;
  if v_h < 0 or v_h > 23 or v_m < 0 or v_m > 59 then
    return null;
  end if;
  return v_h * 60 + v_m;
end;
$$;

create or replace function private.compute_card_score(p_rules jsonb, p_entry jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, private
as $$
declare
  v_test_only boolean := coalesce((p_rules->>'test_only')::boolean, true);
  v_model text := coalesce(p_rules->>'scoring_model', '');
  v_field jsonb;
  v_band jsonb;
  v_key text;
  v_dim text;
  v_val numeric;
  v_marks numeric;
  v_field_max numeric;
  v_earned numeric := 0;
  v_max numeric := 0;
  v_dims jsonb := '{}'::jsonb;
  v_dim_earned jsonb := '{}'::jsonb;
  v_dim_max jsonb := '{}'::jsonb;
  v_complete boolean := true;

  -- Provisional 5-category model variables (25 per category = 125 total)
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

  v_soul_e numeric := 0;
  v_body_e numeric := 0;
  v_seva_e numeric := 0;
  v_read_e numeric := 0;
  v_hear_e numeric := 0;
  v_breakdown jsonb;
begin
  if p_rules is null then
    return jsonb_build_object(
      'blocked', true,
      'reason', 'official_score_chart_missing',
      'test_only', v_test_only
    );
  end if;

  -- 1. Custom field-based chart (supports both official & TEST_ONLY field rules)
  if jsonb_typeof(p_rules->'fields') = 'array' and jsonb_array_length(p_rules->'fields') > 0 then
    for v_field in select value from jsonb_array_elements(p_rules->'fields')
    loop
      v_key := v_field->>'key';
      v_dim := coalesce(nullif(v_field->>'dimension', ''), 'soul');
      select coalesce(max(greatest((b->>'marks')::numeric, 0)), 0)
        into v_field_max
      from jsonb_array_elements(coalesce(v_field->'bands', '[]'::jsonb)) as b;

      v_max := v_max + v_field_max;
      v_dim_max := jsonb_set(
        v_dim_max,
        array[v_dim],
        to_jsonb(coalesce((v_dim_max->>v_dim)::numeric, 0) + v_field_max),
        true
      );

      if p_entry is null or not (p_entry ? v_key) or jsonb_typeof(p_entry->v_key) <> 'number' then
        v_complete := false;
        continue;
      end if;

      v_val := (p_entry->>v_key)::numeric;
      v_marks := 0;
      for v_band in select value from jsonb_array_elements(coalesce(v_field->'bands', '[]'::jsonb))
      loop
        if v_val >= (v_band->>'min')::numeric and v_val <= (v_band->>'max')::numeric then
          v_marks := least(greatest((v_band->>'marks')::numeric, 0), v_field_max);
          exit;
        end if;
      end loop;

      v_earned := v_earned + v_marks;
      v_dim_earned := jsonb_set(
        v_dim_earned,
        array[v_dim],
        to_jsonb(coalesce((v_dim_earned->>v_dim)::numeric, 0) + v_marks),
        true
      );
    end loop;

    for v_dim in select key from jsonb_each(v_dim_max)
    loop
      v_dims := jsonb_set(
        v_dims,
        array[v_dim],
        to_jsonb(
          case
            when coalesce((v_dim_max->>v_dim)::numeric, 0) = 0 then 0
            else round((coalesce((v_dim_earned->>v_dim)::numeric, 0) / (v_dim_max->>v_dim)::numeric) * 100, 1)
          end
        ),
        true
      );
    end loop;

    return jsonb_build_object(
      'blocked', false,
      'test_only', v_test_only,
      'provisional', v_test_only,
      'dimensions', v_dims,
      'dimension_earned', v_dim_earned,
      'dimension_max', v_dim_max,
      'earned', round(v_earned, 2),
      'maximum', round(v_max, 2),
      'percentage', case when v_max = 0 then null else round((v_earned / v_max) * 100, 1) end,
      'complete', v_complete
    );
  end if;

  -- 2. Provisional 5-category Sadhana model (Soul/Body/Seva/Reading/Hearing = 25 each, 125 total)
  if v_model = 'provisional_v1' then
    if p_entry is not null then
      if jsonb_typeof(p_entry->'chanting') = 'number' then
        v_chanting := greatest((p_entry->>'chanting')::numeric, 0);
      end if;
      v_morning := lower(trim(coalesce(p_entry->>'morning_program', '')));
      v_sloka := lower(trim(coalesce(p_entry->>'sloka', '')));
      v_wake_min := private.parse_hhmm_minutes(p_entry->>'wake');
      v_sleep_min := private.parse_hhmm_minutes(p_entry->>'sleep');
      if jsonb_typeof(p_entry->'day_rest') = 'number' then
        v_day_rest := greatest((p_entry->>'day_rest')::numeric, 0);
      end if;
      if jsonb_typeof(p_entry->'seva') = 'number' then
        v_seva := greatest((p_entry->>'seva')::numeric, 0);
      end if;
      if jsonb_typeof(p_entry->'reading') = 'number' then
        v_reading := greatest((p_entry->>'reading')::numeric, 0);
      end if;
      if jsonb_typeof(p_entry->'hearing') = 'number' then
        v_hearing := greatest((p_entry->>'hearing')::numeric, 0);
      end if;
    end if;

    -- Soul (25): chanting (15, target 16) + morning_program (8) + sloka (2)
    if v_chanting is not null then
      v_chant_pts := round(least(v_chanting, 16) / 16.0 * 15.0, 2);
    end if;
    v_morning_pts := case
      when v_morning = 'attended' then 8
      when v_morning = 'partial' then 4
      else 0
    end;
    v_sloka_pts := case when v_sloka = 'done' then 2 else 0 end;
    v_soul_e := v_chant_pts + v_morning_pts + v_sloka_pts;

    -- Body (25): wake (15) + sleep (5) + day_rest (5)
    if v_wake_min is not null then
      v_wake_pts := case
        when v_wake_min <= 270 then 15      -- <= 04:30
        when v_wake_min <= 300 then 12      -- <= 05:00
        when v_wake_min <= 330 then 9       -- <= 05:30
        when v_wake_min <= 360 then 6       -- <= 06:00
        when v_wake_min <= 420 then 3       -- <= 07:00
        else 0
      end;
    end if;
    if v_sleep_min is not null then
      v_sleep_pts := case
        when v_sleep_min >= 1080 and v_sleep_min <= 1290 then 5  -- 18:00..21:30
        when v_sleep_min > 1290 and v_sleep_min <= 1320 then 4   -- 21:31..22:00
        when v_sleep_min > 1320 and v_sleep_min <= 1350 then 2   -- 22:01..22:30
        else 0
      end;
    end if;
    if v_day_rest is not null then
      v_rest_pts := case
        when v_day_rest = 0 then 5
        when v_day_rest <= 30 then 2
        else 0
      end;
    end if;
    v_body_e := v_wake_pts + v_sleep_pts + v_rest_pts;

    -- Seva (25): 0 / 10 / 18 / 25
    if v_seva is not null then
      v_seva_pts := case
        when v_seva >= 60 then 25
        when v_seva >= 30 then 18
        when v_seva >= 1 then 10
        else 0
      end;
    end if;
    v_seva_e := v_seva_pts;

    -- Reading (25): linear cap at 30 min
    if v_reading is not null then
      v_reading_pts := round(least(v_reading, 30) / 30.0 * 25.0, 2);
    end if;
    v_read_e := v_reading_pts;

    -- Hearing (25): linear cap at 30 min
    if v_hearing is not null then
      v_hearing_pts := round(least(v_hearing, 30) / 30.0 * 25.0, 2);
    end if;
    v_hear_e := v_hearing_pts;

    v_earned := v_soul_e + v_body_e + v_seva_e + v_read_e + v_hear_e;
    v_max := 125;

    v_dims := jsonb_build_object(
      'soul', round((v_soul_e / 25.0) * 100, 1),
      'body', round((v_body_e / 25.0) * 100, 1),
      'seva', round((v_seva_e / 25.0) * 100, 1),
      'reading', round((v_read_e / 25.0) * 100, 1),
      'hearing', round((v_hear_e / 25.0) * 100, 1)
    );
    v_dim_earned := jsonb_build_object(
      'soul', v_soul_e,
      'body', v_body_e,
      'seva', v_seva_e,
      'reading', v_read_e,
      'hearing', v_hear_e
    );
    v_dim_max := jsonb_build_object(
      'soul', 25,
      'body', 25,
      'seva', 25,
      'reading', 25,
      'hearing', 25
    );
    v_breakdown := jsonb_build_object(
      'chanting', jsonb_build_object('earned', v_chant_pts, 'max', 15),
      'morning_program', jsonb_build_object('earned', v_morning_pts, 'max', 8),
      'sloka', jsonb_build_object('earned', v_sloka_pts, 'max', 2),
      'wake', jsonb_build_object('earned', v_wake_pts, 'max', 15),
      'sleep', jsonb_build_object('earned', v_sleep_pts, 'max', 5),
      'day_rest', jsonb_build_object('earned', v_rest_pts, 'max', 5),
      'seva', jsonb_build_object('earned', v_seva_pts, 'max', 25),
      'reading', jsonb_build_object('earned', v_reading_pts, 'max', 25),
      'hearing', jsonb_build_object('earned', v_hearing_pts, 'max', 25)
    );

    return jsonb_build_object(
      'blocked', false,
      'test_only', v_test_only,
      'provisional', true,
      'scoring_model', 'provisional_v1',
      'dimensions', v_dims,
      'dimension_earned', v_dim_earned,
      'dimension_max', v_dim_max,
      'breakdown', v_breakdown,
      'earned', round(v_earned, 2),
      'maximum', v_max,
      'percentage', round((v_earned / v_max) * 100, 1),
      'complete', (v_wake_min is not null and v_sleep_min is not null)
    );
  end if;

  return jsonb_build_object(
    'blocked', true,
    'reason', 'official_score_chart_missing',
    'test_only', v_test_only
  );
end;
$$;

-- Update save_sadhana_entry so it also touches last_seen_at and refreshes center_stats for that week
create or replace function private.refresh_center_stats_internal(p_week_start date)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_today date := private.ist_today();
  v_week_end date := least(p_week_start + 6, v_today);
begin
  if p_week_start is null then
    return;
  end if;

  with day_assignments as (
    select
      p.user_id,
      d::date as day_date,
      a.center_id,
      a.batch_id,
      coalesce(b.exclude_from_averages, false) as exclude_from_averages,
      c.id as card_id,
      case
        when jsonb_typeof(c.score->'percentage') = 'number' then (c.score->>'percentage')::numeric
        when (c.score->>'percentage') ~ '^-?\d+(\.\d+)?$' then (c.score->>'percentage')::numeric
        else null
      end as card_pct
    from generate_series(p_week_start, v_week_end, interval '1 day') as d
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
    left join public.cards c
      on c.user_id = p.user_id
     and c.card_date = d::date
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
        else round(avg(puc.user_weekly_pct) filter (where puc.is_eligible), 2)
      end as average_percentage,
      count(distinct puc.user_id) filter (where puc.has_card)::integer as filled_count
    from public.centers ctr
    left join per_user_center puc on puc.center_id = ctr.id
    group by ctr.id
  )
  insert into public.center_stats(center_id, week_start, eligible_count, average_percentage, filled_count, computed_at)
  select agg.center_id, p_week_start, agg.eligible_count, agg.average_percentage, agg.filled_count, now()
  from aggregated agg
  on conflict (center_id, week_start) do update
    set eligible_count = excluded.eligible_count,
        average_percentage = excluded.average_percentage,
        filled_count = excluded.filled_count,
        computed_at = excluded.computed_at;
end;
$$;

create or replace function public.save_sadhana_entry(
  p_card_date date,
  p_entry jsonb,
  p_mark_complete boolean default false,
  p_client_version bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_today date := private.ist_today();
  v_profile public.profiles;
  v_center uuid;
  v_batch uuid;
  v_rules public.score_rules;
  v_rule_version text;
  v_score jsonb;
  v_card public.cards;
  v_complete boolean := coalesce(p_mark_complete, false);
  v_new_version bigint;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform private.enforce_rate_limit('save_sadhana_entry', 60, 15);

  if p_entry is null or jsonb_typeof(p_entry) <> 'object' then
    raise exception 'invalid_entry_payload' using errcode = '22023';
  end if;

  if octet_length(p_entry::text) > 16384 then
    raise exception 'entry_payload_too_large' using errcode = '22023';
  end if;

  if not private.validate_entry_fields(p_entry) then
    raise exception 'invalid_entry_fields' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where user_id = auth.uid();
  if not found
     or v_profile.status <> 'active'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if p_card_date is null or p_card_date > v_today or p_card_date < v_today - 2 then
    if p_card_date is null
       or p_card_date > v_today
       or not exists (
         select 1 from public.unlocked_dates
         where user_id = auth.uid() and card_date = p_card_date
       ) then
      raise exception 'date_locked' using errcode = '42501';
    end if;
  end if;

  select a.center_id, a.batch_id into v_center, v_batch
  from public.devotee_assignments a
  where a.user_id = auth.uid()
    and a.from_date <= p_card_date
    and (a.to_date is null or a.to_date >= p_card_date)
  order by a.from_date desc
  limit 1;

  if v_center is null then
    v_center := v_profile.center_id;
    v_batch := v_profile.batch_id;
  end if;
  if v_center is null or v_batch is null then
    raise exception 'no_assignment' using errcode = '42501';
  end if;

  select * into v_rules
  from public.score_rules r
  where r.batch_id = v_batch
    and r.effective_from <= p_card_date
    and (r.effective_to is null or r.effective_to >= p_card_date)
  order by r.effective_from desc
  limit 1;
  if not found then
    raise exception 'score_rule_missing';
  end if;

  if v_complete and not private.required_fields_present(v_rules.rules, p_entry) then
    raise exception 'required_fields_missing' using errcode = '22023';
  end if;

  v_rule_version := v_rules.effective_from::text;
  v_score := private.compute_card_score(v_rules.rules, p_entry);

  select * into v_card
  from public.cards
  where user_id = auth.uid() and card_date = p_card_date
  for update;

  if found then
    if v_card.entry = p_entry and v_card.is_complete = v_complete and v_card.score = v_score then
      return jsonb_build_object(
        'state', 'saved',
        'id', v_card.id,
        'version', v_card.client_version,
        'is_complete', v_card.is_complete,
        'score', v_card.score,
        'rule_version', v_card.rule_version
      );
    end if;
    if p_client_version is null or p_client_version <> v_card.client_version then
      return jsonb_build_object(
        'state', 'conflict',
        'status', 'conflict',
        'id', v_card.id,
        'server_version', v_card.client_version,
        'server_entry', v_card.entry,
        'server_is_complete', v_card.is_complete,
        'server_score', v_card.score
      );
    end if;
    insert into public.entry_revisions(card_id, user_id, client_version, entry, score)
    values (v_card.id, auth.uid(), v_card.client_version, v_card.entry, v_card.score);
    update public.cards
    set entry = p_entry,
        score = v_score,
        rule_version = v_rule_version,
        is_complete = v_complete,
        center_id = v_center,
        batch_id = v_batch,
        client_version = v_card.client_version + 1,
        last_saved_at = now()
    where id = v_card.id
    returning client_version into v_new_version;
  else
    v_new_version := 1;
    insert into public.cards(user_id, card_date, center_id, batch_id, entry, score, rule_version, is_complete, client_version, last_saved_at)
    values (auth.uid(), p_card_date, v_center, v_batch, p_entry, v_score, v_rule_version, v_complete, v_new_version, now())
    returning id into v_card.id;
  end if;

  update public.profiles
  set last_entry_date = greatest(coalesce(last_entry_date, p_card_date), p_card_date),
      last_seen_at = now(),
      updated_at = now()
  where user_id = auth.uid();

  perform private.refresh_center_stats_internal(date_trunc('week', p_card_date::timestamp)::date);

  return jsonb_build_object(
    'state', 'saved',
    'id', v_card.id,
    'version', v_new_version,
    'is_complete', v_complete,
    'score', v_score,
    'rule_version', v_rule_version
  );
end;
$$;

-- Upgrade TEST_ONLY score_rules to provisional_v1 and backfill existing TEST cards
update public.score_rules
set rules = rules || '{"scoring_model":"provisional_v1"}'::jsonb
where coalesce((rules->>'test_only')::boolean, false) = true
  and not (rules ? 'fields');

do $$
declare
  v_card record;
  v_rules jsonb;
begin
  for v_card in
    select c.id, c.batch_id, c.card_date, c.entry
    from public.cards c
    where coalesce((c.score->>'blocked')::boolean, true) = true
  loop
    select r.rules into v_rules
    from public.score_rules r
    where r.batch_id = v_card.batch_id
      and r.effective_from <= v_card.card_date
      and (r.effective_to is null or r.effective_to >= v_card.card_date)
    order by r.effective_from desc
    limit 1;

    if v_rules is not null then
      update public.cards
      set score = private.compute_card_score(v_rules, v_card.entry)
      where id = v_card.id;
    end if;
  end loop;
end;
$$;

select private.refresh_center_stats_internal(date_trunc('week', private.ist_today()::timestamp)::date);
