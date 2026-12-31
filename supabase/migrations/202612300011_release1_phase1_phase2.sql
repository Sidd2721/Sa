-- Release 1 Phase 1 (Defects 1-9) & Phase 2 (Official Scoring, 10 Batches, Home & Staff RPCs).
-- New forward migration only. Never edits earlier migrations.

-- ============================================================================
-- 1. Defect 1: Remove open_test_access completely & raise min_android_code to 2
-- ============================================================================
delete from public.app_config where key = 'open_test_access';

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

insert into public.app_config(key, value) values
  ('min_card_schema_version', '2'::jsonb),
  (
    'card_validation_bounds',
    '{"chanting_min":0,"chanting_max":192,"sloka_min":0,"sloka_max":20,"minute_min":0,"minute_max":960,"total_minutes_max":1440,"max_seva_note_length":500}'::jsonb
  )
on conflict (key) do nothing;

update public.app_config
set value = '2'::jsonb,
    updated_at = now()
where key = 'min_android_code'
  and coalesce((value #>> '{}')::integer, 1) < 2;

insert into public.app_config(key, value)
values ('min_android_code', '2'::jsonb)
on conflict (key) do nothing;

update public.legal_documents
set body = 'Sadhana UAT Terms of Use (Test Environment): Access is by center invitation only and may be paused or revoked before production release. Daily entries follow India Standard Time (Asia/Kolkata). Official client terms and effective date will be published before production release.',
    published_at = now()
where kind = 'terms'
  and body ilike '%Test access is open%';

create or replace function public.get_app_runtime_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'min_android_version', coalesce((select value #>> '{}' from public.app_config where key = 'min_android_version'), '1.0.0'),
    'min_android_code', coalesce((select (value #>> '{}')::integer from public.app_config where key = 'min_android_code'), 2),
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

-- ============================================================================
-- 2. Performance Indexes (2,000+ devotees) & Dirty Center Stats Queue
-- ============================================================================
create index if not exists cards_center_date_idx
  on public.cards(center_id, card_date, user_id);

create index if not exists cards_user_date_idx
  on public.cards(user_id, card_date desc);

create index if not exists profiles_center_status_idx
  on public.profiles(center_id, status)
  include (joined_on, access_until, last_entry_date);

create index if not exists devotee_assignments_user_from_idx
  on public.devotee_assignments(user_id, from_date desc);

create table if not exists public.center_stats_dirty (
  center_id uuid not null references public.centers(id) on delete cascade,
  week_start date not null,
  marked_at timestamptz not null default now(),
  primary key (center_id, week_start)
);

alter table public.center_stats_dirty enable row level security;

drop policy if exists center_stats_dirty_staff_read on public.center_stats_dirty;
create policy center_stats_dirty_staff_read on public.center_stats_dirty
for select to authenticated
using (private.can_access_center(center_id));

revoke all on public.center_stats_dirty from public, anon, authenticated;
grant select on public.center_stats_dirty to authenticated;
grant all privileges on public.center_stats_dirty to service_role;

create or replace function private.mark_center_stats_dirty(
  p_center_id uuid,
  p_week_start date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_center_id is null or p_week_start is null then
    return;
  end if;
  insert into public.center_stats_dirty(center_id, week_start, marked_at)
  values (p_center_id, p_week_start, now())
  on conflict (center_id, week_start) do update
    set marked_at = now();
end;
$$;

-- ============================================================================
-- 3. Phase 2 Official Scoring Helpers & Strict SQL Card Validation
-- ============================================================================
create or replace function private.parse_real_hhmm(p_time text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_trimmed text;
  v_parts text[];
  v_h integer;
  v_m integer;
begin
  if p_time is null then
    return null;
  end if;
  v_trimmed := pg_catalog.btrim(p_time);
  if v_trimmed !~ '^([01]\d|2[0-3]):([0-5]\d)$' then
    return null;
  end if;
  v_parts := pg_catalog.string_to_array(v_trimmed, ':');
  v_h := v_parts[1]::integer;
  v_m := v_parts[2]::integer;
  return v_h * 60 + v_m;
end;
$$;

create or replace function private.score_sleep_marks(p_sleep text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_min integer;
  v_norm integer;
begin
  v_min := private.parse_real_hhmm(p_sleep);
  if v_min is null then
    return null;
  end if;
  v_norm := case when v_min < 720 then v_min + 1440 else v_min end;
  if v_norm < 1350 then
    return 25;
  end if;
  return 20 - (((v_norm - 1350) / 15) * 5);
end;
$$;

create or replace function private.score_day_rest_marks(p_minutes integer, p_band text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_band is null or p_minutes is null or p_minutes < 0 then
    return null;
  end if;
  if p_band = 'A' then
    if p_minutes < 60 then return 25; end if;
    if p_minutes <= 90 then return 20; end if;
    return 0;
  elsif p_band = 'B' then
    if p_minutes < 45 then return 25; end if;
    if p_minutes <= 60 then return 20; end if;
    return 0;
  end if;
  return null;
end;
$$;

create or replace function private.is_whole_int_in_range(p_val jsonb, p_min integer, p_max integer)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_num numeric;
begin
  if p_val is null or pg_catalog.jsonb_typeof(p_val) <> 'number' then
    return false;
  end if;
  v_num := (p_val #>> '{}')::numeric;
  return v_num = trunc(v_num) and v_num >= p_min and v_num <= p_max;
exception when others then
  return false;
end;
$$;

create or replace function private.validate_official_card_entry(
  p_entry jsonb,
  p_rules jsonb,
  p_mark_complete boolean
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_bounds jsonb := '{}'::jsonb;
  v_cfg_bounds jsonb := '{}'::jsonb;
  v_min_schema integer := 2;
  v_chant_min integer := 0;
  v_chant_max integer := 192;
  v_sloka_min integer := 0;
  v_sloka_max integer := 20;
  v_min_min integer := 0;
  v_min_max integer := 960;
  v_total_min_max integer := 1440;
  v_max_note_len integer := 500;
  v_key text;
  v_val jsonb;
  v_total_minutes integer := 0;
  v_rest_band text := nullif(pg_catalog.btrim(coalesce(p_rules->>'rest_band', '')), '');
  v_missing text[] := '{}'::text[];
  v_allowed text[] := array[
    'schema_version',
    'sleep',
    'wake',
    'day_rest',
    'chanting',
    'reading',
    'sp_lecture',
    'sm_lecture',
    'gs_ns_class',
    'brahmachari_class',
    'seva',
    'preaching',
    'sloka',
    'mangal_aarti',
    'narasimha_aarti',
    'tulasi_aarti',
    'guru_puja',
    'morning_class',
    'seva_note'
  ];
begin
  if p_entry is null
     or pg_catalog.jsonb_typeof(p_entry) <> 'object'
     or (select count(*) from pg_catalog.jsonb_object_keys(p_entry)) > 40
     or pg_catalog.octet_length(p_entry::text) > 16384 then
    return pg_catalog.jsonb_build_object(
      'valid', false,
      'code', 'invalid_payload',
      'field', 'entry',
      'message', 'Invalid card payload.'
    );
  end if;

  select value into v_cfg_bounds from public.app_config where key = 'card_validation_bounds';
  v_bounds := coalesce(v_cfg_bounds, '{}'::jsonb) || coalesce(p_rules->'validation', '{}'::jsonb);

  select coalesce((value #>> '{}')::integer, 2)
    into v_min_schema
  from public.app_config
  where key = 'min_card_schema_version';
  v_min_schema := greatest(coalesce((v_bounds->>'min_schema_version')::integer, v_min_schema, 2), 2);
  v_chant_min := coalesce((v_bounds->>'chanting_min')::integer, 0);
  v_chant_max := coalesce((v_bounds->>'chanting_max')::integer, 192);
  v_sloka_min := coalesce((v_bounds->>'sloka_min')::integer, 0);
  v_sloka_max := coalesce((v_bounds->>'sloka_max')::integer, 20);
  v_min_min := coalesce((v_bounds->>'minute_min')::integer, 0);
  v_min_max := coalesce((v_bounds->>'minute_max')::integer, 960);
  v_total_min_max := coalesce((v_bounds->>'total_minutes_max')::integer, 1440);
  v_max_note_len := coalesce((v_bounds->>'max_seva_note_length')::integer, 500);

  for v_key in select key from pg_catalog.jsonb_object_keys(p_entry) as key
  loop
    if not (v_key = any(v_allowed)) then
      return pg_catalog.jsonb_build_object(
        'valid', false,
        'code', 'unknown_key',
        'field', v_key,
        'message', 'Unsupported card field: ' || v_key
      );
    end if;
  end loop;

  if not (p_entry ? 'schema_version')
     or not private.is_whole_int_in_range(p_entry->'schema_version', v_min_schema, 1000) then
    return pg_catalog.jsonb_build_object(
      'valid', false,
      'code', 'app_update_required',
      'field', 'schema_version',
      'message', 'Please update the app to save your card.'
    );
  end if;

  for v_key in select unnest(array['sleep', 'wake'])
  loop
    v_val := p_entry->v_key;
    if v_val is not null and pg_catalog.jsonb_typeof(v_val) <> 'null' then
      if pg_catalog.jsonb_typeof(v_val) <> 'string' or private.parse_real_hhmm(v_val #>> '{}') is null then
        return pg_catalog.jsonb_build_object(
          'valid', false,
          'code', 'invalid_field',
          'field', v_key,
          'message', 'Enter a valid 24-hour time (HH:MM) for ' || v_key
        );
      end if;
    end if;
  end loop;

  v_val := p_entry->'chanting';
  if v_val is not null and pg_catalog.jsonb_typeof(v_val) <> 'null' then
    if not private.is_whole_int_in_range(v_val, v_chant_min, v_chant_max) then
      return pg_catalog.jsonb_build_object(
        'valid', false,
        'code', 'invalid_field',
        'field', 'chanting',
        'message', 'Rounds must be a whole number from 0 to 192.'
      );
    end if;
  end if;

  v_val := p_entry->'sloka';
  if v_val is not null and pg_catalog.jsonb_typeof(v_val) <> 'null' then
    if not private.is_whole_int_in_range(v_val, v_sloka_min, v_sloka_max) then
      return pg_catalog.jsonb_build_object(
        'valid', false,
        'code', 'invalid_field',
        'field', 'sloka',
        'message', 'Sloka count must be a whole number from 0 to 20.'
      );
    end if;
  end if;

  for v_key in select unnest(array[
    'day_rest', 'reading', 'sp_lecture', 'sm_lecture',
    'gs_ns_class', 'brahmachari_class', 'seva', 'preaching'
  ])
  loop
    v_val := p_entry->v_key;
    if v_val is not null and pg_catalog.jsonb_typeof(v_val) <> 'null' then
      if not private.is_whole_int_in_range(v_val, v_min_min, v_min_max) then
        return pg_catalog.jsonb_build_object(
          'valid', false,
          'code', 'invalid_field',
          'field', v_key,
          'message', 'Minutes must be a whole number from 0 to 960.'
        );
      end if;
      v_total_minutes := v_total_minutes + (v_val #>> '{}')::integer;
    end if;
  end loop;

  if v_total_minutes > v_total_min_max then
    return pg_catalog.jsonb_build_object(
      'valid', false,
      'code', 'invalid_field',
      'field', 'total_minutes',
      'message', 'Total daily activity and rest minutes cannot exceed 1440.'
    );
  end if;

  for v_key in select unnest(array[
    'mangal_aarti', 'narasimha_aarti', 'tulasi_aarti', 'guru_puja', 'morning_class'
  ])
  loop
    v_val := p_entry->v_key;
    if v_val is not null and pg_catalog.jsonb_typeof(v_val) <> 'null' then
      if pg_catalog.jsonb_typeof(v_val) <> 'boolean' then
        return pg_catalog.jsonb_build_object(
          'valid', false,
          'code', 'invalid_field',
          'field', v_key,
          'message', v_key || ' must be a boolean.'
        );
      end if;
    end if;
  end loop;

  v_val := p_entry->'seva_note';
  if v_val is not null and pg_catalog.jsonb_typeof(v_val) <> 'null' then
    if pg_catalog.jsonb_typeof(v_val) <> 'string' or pg_catalog.length(v_val #>> '{}') > v_max_note_len then
      return pg_catalog.jsonb_build_object(
        'valid', false,
        'code', 'invalid_field',
        'field', 'seva_note',
        'message', 'Seva note must be at most 500 characters.'
      );
    end if;
  end if;

  if coalesce(p_mark_complete, false) then
    if p_entry->'sleep' is null or pg_catalog.jsonb_typeof(p_entry->'sleep') <> 'string' then
      v_missing := array_append(v_missing, 'sleep');
    end if;
    if p_entry->'wake' is null or pg_catalog.jsonb_typeof(p_entry->'wake') <> 'string' then
      v_missing := array_append(v_missing, 'wake');
    end if;
    if p_entry->'chanting' is null or pg_catalog.jsonb_typeof(p_entry->'chanting') <> 'number' then
      v_missing := array_append(v_missing, 'chanting');
    end if;
    if v_rest_band in ('A', 'B')
       and (p_entry->'day_rest' is null or pg_catalog.jsonb_typeof(p_entry->'day_rest') <> 'number') then
      v_missing := array_append(v_missing, 'day_rest');
    end if;
    if pg_catalog.array_length(v_missing, 1) > 0 then
      return pg_catalog.jsonb_build_object(
        'valid', false,
        'code', 'required_fields_missing',
        'field', v_missing[1],
        'missing_fields', pg_catalog.to_jsonb(v_missing),
        'message', 'Required fields missing: ' || pg_catalog.array_to_string(v_missing, ', ')
      );
    end if;
  end if;

  return pg_catalog.jsonb_build_object('valid', true);
end;
$$;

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
  v_morning_enabled boolean := coalesce((p_rules->>'morning_enabled')::boolean, false);

  v_sleep_str text;
  v_wake_str text;
  v_sleep_marks integer;
  v_rest_val integer;
  v_rest_marks integer;
  v_rest_max integer;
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

  v_chant_val integer;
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

    v_raw_body := coalesce(v_sleep_marks, 0) + case when v_rest_band in ('A', 'B') then coalesce(v_rest_marks, 0) else 0 end;
    v_body_earned := greatest(0, v_raw_body);
    v_body_max := 25 + v_rest_max;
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

    if p_entry is not null and private.is_whole_int_in_range(p_entry->'chanting', 0, 192) then
      v_chant_val := (p_entry->>'chanting')::integer;
    end if;

    v_earned := greatest(0, v_raw_body + v_morning_earned);
    v_max := v_body_max + v_morning_max;
    v_pct := case when v_max = 0 then null else round((v_earned::numeric / v_max::numeric) * 100, 1) end;
    v_complete :=
      v_sleep_marks is not null
      and v_wake_str is not null
      and v_chant_val is not null
      and (v_rest_band is null or v_rest_marks is not null);

    if v_sleep_str is not null and v_sleep_marks is not null then
      v_reasons := array_append(v_reasons, 'Sleep at ' || v_sleep_str || ': ' || v_sleep_marks::text || ' of 25');
    end if;
    if v_rest_band in ('A', 'B') and v_rest_val is not null and v_rest_marks is not null then
      v_reasons := array_append(v_reasons, 'Day rest (' || v_rest_val::text || ' min, Group ' || v_rest_band || '): ' || v_rest_marks::text || ' of 25');
    end if;
    if v_morning_enabled then
      v_reasons := array_append(v_reasons, 'Morning program: ' || v_morning_earned::text || ' of 45');
    end if;
    if v_wake_str is not null then
      v_reasons := array_append(v_reasons, 'Wake (' || v_wake_str || '): recorded (marks pending)');
    end if;
    if v_chant_val is not null then
      v_reasons := array_append(v_reasons, 'Chanting (' || v_chant_val::text || ' rounds): ' || v_chant_val::text || ' of 16 daily progress (marks pending)');
    end if;

    return pg_catalog.jsonb_build_object(
      'blocked', false,
      'test_only', false,
      'provisional', false,
      'scoring_model', 'official_v1',
      'schema_version', 2,
      'sleep', pg_catalog.jsonb_build_object('value', v_sleep_str, 'marks', v_sleep_marks, 'maximum', 25),
      'day_rest', pg_catalog.jsonb_build_object('value', v_rest_val, 'band', v_rest_band, 'marks', v_rest_marks, 'maximum', v_rest_max),
      'wake', pg_catalog.jsonb_build_object('value', v_wake_str, 'marks', null, 'status', 'marks_pending'),
      'chanting', pg_catalog.jsonb_build_object('value', v_chant_val, 'target', 16, 'marks', null, 'status', 'marks_pending'),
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
-- 4. Phase 2 Weekly Summary Calculation & 10 Official Batches Seeding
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
  v_effective_end date := least(v_week_end, v_today);
  v_profile public.profiles;
  v_center_id uuid;
  v_batch_id uuid;
  v_batch public.batches;
  v_rules public.score_rules;
  v_targets jsonb;
  v_rest_band text;
  v_morning_enabled boolean;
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

  v_joined := coalesce(v_profile.joined_on, v_week_start);
  v_effective_start := greatest(v_week_start, v_joined);
  if v_effective_end >= v_effective_start then
    v_past_days := (v_effective_end - v_effective_start) + 1;
  end if;
  if v_today <= v_week_end and v_week_end >= v_effective_end then
    v_remaining_days := greatest(0, v_week_end - v_effective_end);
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
    v_morning_earned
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

  v_daily_body_max := 25 + case when v_rest_band in ('A', 'B') then 25 else 0 end;
  v_body_max := v_daily_body_max * v_past_days;
  v_body_floored := greatest(0, v_raw_body);
  v_body_pct := case when v_body_max <= 0 then null else round(least((v_body_floored::numeric / v_body_max::numeric) * 100, 100), 1) end;

  v_morning_max := case when v_morning_enabled then 45 * v_past_days else 0 end;
  v_morning_pct := case when v_morning_max <= 0 then null else round(least((v_morning_earned::numeric / v_morning_max::numeric) * 100, 100), 1) end;

  select round(avg(val), 1) into v_hearing_pct
  from unnest(array[v_pct_sp, v_pct_sm, v_pct_gs, v_pct_bc]) as val
  where val is not null;

  select round(avg(val), 1) into v_soul_pct
  from unnest(array[v_morning_pct, v_pct_reading, v_pct_sp, v_pct_sm, v_pct_gs, v_pct_bc, v_pct_sloka]) as val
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

-- Close TEST_ONLY rules at 2026-12-27 before adding official rules from 2026-12-28
update public.score_rules
set effective_to = date '2026-12-27'
where coalesce((rules->>'test_only')::boolean, false) = true
  and effective_from < date '2026-12-28'
  and (effective_to is null or effective_to >= date '2026-12-28');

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

do $$
declare
  v_ctr record;
begin
  for v_ctr in select id from public.centers
  loop
    perform private.seed_official_batches_for_center(v_ctr.id);
  end loop;
end;
$$;

-- ============================================================================
-- 5. Fast Set-Based center_stats Refresh (Official Weekly Targets + Legacy)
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
          and a1.from_date <= v_week_end
          and (a1.to_date is null or a1.to_date >= v_week_start)
        order by a1.from_date desc
        limit 1
      ) a on true
      join public.batches b on b.id = coalesce(a.batch_id, p.batch_id)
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
        and coalesce(a.center_id, p.center_id) is not null
        and (p_center_id is null or coalesce(a.center_id, p.center_id) = p_center_id)
        and (p.joined_on is null or p.joined_on <= greatest(v_week_end, v_week_start))
        and (p.access_until is null or p.access_until >= greatest(v_week_start, v_today))
    ),
    card_sums as (
      select
        ad.user_id,
        ad.center_id,
        ad.exclude_from_averages,
        ad.rules,
        greatest(0, v_week_end - greatest(v_week_start, ad.joined_on) + 1) as past_days,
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
            when c.card_date between greatest(v_week_start, ad.joined_on) and v_week_end then
              coalesce(private.score_sleep_marks(c.entry->>'sleep'), 0)
              + case
                  when nullif(pg_catalog.btrim(coalesce(ad.rules->>'rest_band', '')), '') in ('A', 'B')
                       and private.is_whole_int_in_range(c.entry->'day_rest', 0, 960)
                    then coalesce(private.score_day_rest_marks((c.entry->>'day_rest')::integer, ad.rules->>'rest_band'), 0)
                  else 0
                end
            else 0
          end
        ), 0) as raw_body,
        coalesce(sum(
          case
            when coalesce((ad.rules->>'morning_enabled')::boolean, false)
                 and c.card_date between greatest(v_week_start, ad.joined_on) and v_week_end then
              (case when coalesce((c.entry->>'mangal_aarti')::boolean, false) then 10 else 0 end)
              + (case when coalesce((c.entry->>'narasimha_aarti')::boolean, false) then 5 else 0 end)
              + (case when coalesce((c.entry->>'tulasi_aarti')::boolean, false) then 5 else 0 end)
              + (case when coalesce((c.entry->>'guru_puja')::boolean, false) then 5 else 0 end)
              + (case when coalesce((c.entry->>'morning_class')::boolean, false) then 20 else 0 end)
            else 0
          end
        ), 0) as morning_earned
      from active_devotees ad
      left join public.cards c
        on c.user_id = ad.user_id
       and c.card_date between v_week_start and (v_week_start + 6)
      group by ad.user_id, ad.center_id, ad.exclude_from_averages, ad.rules, ad.joined_on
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
                  (greatest(0, cs.raw_body)::numeric / ((25 + case when nullif(pg_catalog.btrim(coalesce(cs.rules->>'rest_band', '')), '') in ('A', 'B') then 25 else 0 end) * cs.past_days)) * 100,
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

create or replace function private.process_scheduled_center_stats_refresh()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.ist_today();
  v_current_week date := date_trunc('week', private.ist_today()::timestamp)::date;
  v_dirty record;
begin
  for v_dirty in
    delete from public.center_stats_dirty
    where marked_at <= now()
    returning center_id, week_start
  loop
    perform private.refresh_center_stats_internal(v_dirty.week_start, v_dirty.center_id);
  end loop;

  -- Always refresh the current week across all centers even if no card saves occurred
  perform private.refresh_center_stats_internal(v_current_week, null);

  -- Refresh the previous week during the Mon-Wed edit lock transition window
  if (v_today - v_current_week) <= 2 and (v_current_week - 7) >= date '2026-12-28' then
    perform private.refresh_center_stats_internal((v_current_week - 7)::date, null);
  end if;
end;
$$;

-- ============================================================================
-- 6. Defect 2 & 3: Hardened save_sadhana_entry (validation, 2026-12-28, dirty mark)
-- ============================================================================
create or replace function public.save_sadhana_entry(
  p_card_date date,
  p_entry jsonb,
  p_mark_complete boolean default false,
  p_client_version bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.ist_today();
  v_profile public.profiles;
  v_center uuid;
  v_batch uuid;
  v_rules public.score_rules;
  v_rule_version text;
  v_validation jsonb;
  v_score jsonb;
  v_card public.cards;
  v_complete boolean := coalesce(p_mark_complete, false);
  v_new_version bigint;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform private.enforce_rate_limit('save_sadhana_entry', 60, 60);

  if p_card_date is null or p_card_date < date '2026-12-28' then
    raise exception 'historical_date_read_only' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where user_id = auth.uid();
  if not found
     or v_profile.status <> 'active'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if p_card_date > v_today or p_card_date < v_today - 2 then
    if p_card_date > v_today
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
    raise exception 'score_rule_missing' using errcode = 'P0002';
  end if;

  v_validation := private.validate_official_card_entry(p_entry, v_rules.rules, v_complete);
  if not coalesce((v_validation->>'valid')::boolean, false) then
    if v_validation->>'code' = 'app_update_required' then
      raise exception 'app_update_required: Please update the app' using errcode = '22023';
    elsif v_validation->>'code' = 'required_fields_missing' then
      raise exception 'required_fields_missing:%', coalesce(v_validation->>'field', 'card') using errcode = '22023';
    else
      raise exception 'invalid_field:%:%', coalesce(v_validation->>'field', 'entry'), coalesce(v_validation->>'message', 'Invalid entry') using errcode = '22023';
    end if;
  end if;

  v_rule_version := v_rules.effective_from::text;
  v_score := private.compute_card_score(v_rules.rules, p_entry);

  select * into v_card
  from public.cards
  where user_id = auth.uid() and card_date = p_card_date
  for update;

  if found then
    if v_card.entry = p_entry and v_card.is_complete = v_complete and v_card.score = v_score then
      return pg_catalog.jsonb_build_object(
        'state', 'saved',
        'id', v_card.id,
        'version', v_card.client_version,
        'is_complete', v_card.is_complete,
        'score', v_card.score,
        'rule_version', v_card.rule_version
      );
    end if;
    if p_client_version is null or p_client_version <> v_card.client_version then
      return pg_catalog.jsonb_build_object(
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

  -- Mark dirty for 5-min background refresh instead of recomputing all centers synchronously
  perform private.mark_center_stats_dirty(v_center, date_trunc('week', p_card_date::timestamp)::date);

  return pg_catalog.jsonb_build_object(
    'state', 'saved',
    'id', v_card.id,
    'version', v_new_version,
    'is_complete', v_complete,
    'score', v_score,
    'rule_version', v_rule_version
  );
end;
$$;

-- ============================================================================
-- 7. Defect 8: Accurate PII Filter on create_announcement
-- ============================================================================
create or replace function public.create_announcement(
  p_title text,
  p_body text,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_publish_at timestamptz default now(),
  p_link_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_channel_id uuid;
  v_post_id uuid;
  v_title text := pg_catalog.btrim(coalesce(p_title, ''));
  v_body text := coalesce(p_body, '');
  v_combined text := pg_catalog.btrim(coalesce(p_title, '')) || ' ' || coalesce(p_body, '');
  v_combined_no_dates text;
  v_link text := nullif(pg_catalog.btrim(coalesce(p_link_url, '')), '');
  v_phone_match text[];
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  if pg_catalog.length(v_title) not between 1 and 200 or pg_catalog.length(v_body) > 10000 then
    raise exception 'invalid_announcement' using errcode = '22023';
  end if;
  if v_link is not null and (pg_catalog.length(v_link) > 2048 or v_link !~* '^https://[^\s<>"]+$') then
    raise exception 'non_https_link_forbidden' using errcode = '22023';
  end if;
  if v_combined ~* '(http://|javascript:|data:|vbscript:|file:|<\s*/?\s*[a-z!][^>]*>)' then
    raise exception 'non_https_link_forbidden' using errcode = '22023';
  end if;

  -- Block real email addresses while allowing normal vocabulary like "email", "phone", "marks"
  if v_combined ~* '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' then
    raise exception 'personal_push_content_forbidden' using errcode = '22023';
  end if;

  -- Block real phone numbers (7+ digits after stripping ISO dates like 2026-12-28)
  v_combined_no_dates := pg_catalog.regexp_replace(v_combined, '\d{4}[-/]\d{2}[-/]\d{2}', ' ', 'g');
  v_combined_no_dates := pg_catalog.regexp_replace(v_combined_no_dates, '\d{2}[-/]\d{2}[-/]\d{4}', ' ', 'g');
  for v_phone_match in
    select pg_catalog.regexp_matches(v_combined_no_dates, '(\+?\d[\d\s().-]{5,}\d)', 'g')
  loop
    if pg_catalog.length(pg_catalog.regexp_replace(v_phone_match[1], '\D', '', 'g')) >= 7 then
      raise exception 'personal_push_content_forbidden' using errcode = '22023';
    end if;
  end loop;

  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s
  where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if v_role = 'in_charge' and (
    p_center_id is null
    or p_center_id is distinct from v_actor_center
    or p_batch_id is not null
  ) then
    raise exception 'center_scope_denied' using errcode = '42501';
  end if;

  if p_batch_id is not null and not exists (
    select 1 from public.batches b
    where b.id = p_batch_id and (p_center_id is null or b.center_id = p_center_id)
  ) then
    raise exception 'batch_center_mismatch' using errcode = '22023';
  end if;

  if p_center_id is not null and not exists (
    select 1 from public.centers c where c.id = p_center_id
  ) then
    raise exception 'center_not_found' using errcode = 'P0002';
  end if;

  select c.id into v_channel_id
  from public.channels c
  where c.center_id is not distinct from p_center_id
    and c.batch_id is not distinct from p_batch_id
    and c.name = case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
  order by c.created_at
  limit 1;

  if v_channel_id is null then
    insert into public.channels(center_id, batch_id, name)
    values (
      p_center_id,
      p_batch_id,
      case when p_center_id is null and p_batch_id is null then 'Organization announcements' else 'Announcements' end
    )
    returning id into v_channel_id;
  end if;

  insert into public.posts(channel_id, title, body, link_url, media_key, publish_at, created_by)
  values (v_channel_id, v_title, v_body, v_link, null, coalesce(p_publish_at, now()), auth.uid())
  returning id into v_post_id;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'create_announcement',
    pg_catalog.jsonb_build_object('post_id', v_post_id, 'center_id', p_center_id, 'batch_id', p_batch_id, 'publish_at', coalesce(p_publish_at, now()))
  );

  return v_post_id;
end;
$$;

-- ============================================================================
-- 8. Defect 3 + Phase 2: Batch Move, Legacy Batch Migration, Stats Refresh
-- ============================================================================
create or replace function public.admin_create_center_or_batch(
  p_kind text,
  p_name text,
  p_center_id uuid default null,
  p_exclude_from_averages boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_center_id uuid := p_center_id;
  v_id uuid;
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;
  if pg_catalog.length(v_name) not between 2 and 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  if p_kind = 'center' then
    insert into public.centers(name) values (v_name) returning id into v_id;
    insert into public.channels(center_id, batch_id, name) values (v_id, null, 'Announcements');
    perform private.seed_official_batches_for_center(v_id);
    insert into public.audit_log(actor_id, action, detail)
    values (auth.uid(), 'admin_create_center', pg_catalog.jsonb_build_object('center_id', v_id, 'name', v_name));
    return pg_catalog.jsonb_build_object('kind', 'center', 'id', v_id, 'name', v_name);
  elsif p_kind = 'batch' then
    if v_center_id is null or not exists (select 1 from public.centers c where c.id = v_center_id) then
      raise exception 'center_not_found' using errcode = 'P0002';
    end if;
    insert into public.batches(center_id, name, exclude_from_averages)
    values (v_center_id, v_name, coalesce(p_exclude_from_averages, false))
    returning id into v_id;
    insert into public.channels(center_id, batch_id, name) values (v_center_id, v_id, 'Announcements');
    insert into public.audit_log(actor_id, action, detail)
    values (auth.uid(), 'admin_create_batch', pg_catalog.jsonb_build_object('center_id', v_center_id, 'batch_id', v_id, 'name', v_name, 'exclude_from_averages', coalesce(p_exclude_from_averages, false)));
    return pg_catalog.jsonb_build_object('kind', 'batch', 'id', v_id, 'center_id', v_center_id, 'name', v_name);
  else
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.staff_move_batch(
  p_user_id uuid,
  p_batch_id uuid,
  p_from_date date default null,
  p_center_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_target public.profiles;
  v_batch public.batches;
  v_today date := private.ist_today();
  v_from_date date := greatest(coalesce(p_from_date, private.ist_today()), date '2026-12-28');
  v_new_center uuid;
  v_old_center uuid;
  v_cur_week date := date_trunc('week', private.ist_today()::timestamp)::date;
  v_move_week date;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where user_id = p_user_id for update;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  v_old_center := v_target.center_id;

  select * into v_batch from public.batches where id = p_batch_id;
  if not found then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  v_new_center := coalesce(p_center_id, v_batch.center_id);
  if v_batch.center_id is distinct from v_new_center then
    raise exception 'batch_center_mismatch' using errcode = '22023';
  end if;

  if v_role = 'in_charge' then
    if v_target.center_id is distinct from v_actor_center or v_new_center is distinct from v_actor_center then
      raise exception 'cross_center_denied' using errcode = '42501';
    end if;
  end if;

  update public.devotee_assignments
  set to_date = v_from_date - 1
  where user_id = p_user_id
    and from_date < v_from_date
    and (to_date is null or to_date >= v_from_date);

  delete from public.devotee_assignments
  where user_id = p_user_id
    and from_date >= v_from_date;

  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
  values (p_user_id, v_from_date, v_new_center, p_batch_id);

  if v_from_date <= v_today then
    update public.profiles
    set center_id = v_new_center,
        batch_id = p_batch_id,
        updated_at = now()
    where user_id = p_user_id;
  end if;

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (
    auth.uid(),
    'staff_move_batch',
    p_user_id,
    pg_catalog.jsonb_build_object(
      'old_center_id', v_old_center,
      'old_batch_id', v_target.batch_id,
      'center_id', v_new_center,
      'batch_id', p_batch_id,
      'from_date', v_from_date
    )
  );

  v_move_week := date_trunc('week', v_from_date::timestamp)::date;
  if v_old_center is not null then
    perform private.refresh_center_stats_internal(v_cur_week, v_old_center);
    if v_move_week <> v_cur_week and v_move_week >= date '2026-12-28' then
      perform private.refresh_center_stats_internal(v_move_week, v_old_center);
    end if;
  end if;
  perform private.refresh_center_stats_internal(v_cur_week, v_new_center);
  if v_move_week <> v_cur_week and v_move_week >= date '2026-12-28' then
    perform private.refresh_center_stats_internal(v_move_week, v_new_center);
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'user_id', p_user_id,
    'center_id', v_new_center,
    'batch_id', p_batch_id,
    'from_date', v_from_date
  );
end;
$$;

create or replace function public.admin_migrate_legacy_batch(
  p_from_batch_id uuid,
  p_to_batch_id uuid,
  p_from_date date default date '2026-12-28'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from_batch public.batches;
  v_to_batch public.batches;
  v_from_date date := greatest(coalesce(p_from_date, date '2026-12-28'), date '2026-12-28');
  v_today date := private.ist_today();
  v_user record;
  v_count integer := 0;
begin
  if not private.is_staff_admin() then
    raise exception 'admin_aal2_required' using errcode = '42501';
  end if;

  select * into v_from_batch from public.batches where id = p_from_batch_id;
  select * into v_to_batch from public.batches where id = p_to_batch_id;
  if v_from_batch.id is null or v_to_batch.id is null then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if v_from_batch.center_id is distinct from v_to_batch.center_id then
    raise exception 'batch_center_mismatch' using errcode = '22023';
  end if;

  for v_user in
    select p.user_id
    from public.profiles p
    where p.batch_id = p_from_batch_id
    for update
  loop
    update public.devotee_assignments
    set to_date = v_from_date - 1
    where user_id = v_user.user_id
      and from_date < v_from_date
      and (to_date is null or to_date >= v_from_date);

    delete from public.devotee_assignments
    where user_id = v_user.user_id
      and from_date >= v_from_date;

    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    values (v_user.user_id, v_from_date, v_to_batch.center_id, v_to_batch.id);

    if v_from_date <= v_today then
      update public.profiles
      set batch_id = v_to_batch.id,
          updated_at = now()
      where user_id = v_user.user_id;
    end if;

    v_count := v_count + 1;
  end loop;

  insert into public.audit_log(actor_id, action, detail)
  values (
    auth.uid(),
    'admin_migrate_legacy_batch',
    pg_catalog.jsonb_build_object(
      'from_batch_id', p_from_batch_id,
      'to_batch_id', p_to_batch_id,
      'center_id', v_to_batch.center_id,
      'from_date', v_from_date,
      'migrated_count', v_count
    )
  );

  perform private.refresh_center_stats_internal(date_trunc('week', v_today::timestamp)::date, v_to_batch.center_id);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'migrated_count', v_count,
    'center_id', v_to_batch.center_id,
    'from_batch_id', p_from_batch_id,
    'to_batch_id', p_to_batch_id
  );
end;
$$;

-- Trigger immediate stats refresh on staff_reactivate and staff_actions (approve/suspend/move)
create or replace function public.staff_reactivate(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_target public.profiles;
  v_today date := private.ist_today();
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where user_id = p_user_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  if v_role = 'in_charge' and v_target.center_id is distinct from v_actor_center then
    raise exception 'cross_center_denied' using errcode = '42501';
  end if;
  if v_target.center_id is null or v_target.batch_id is null then
    raise exception 'no_assignment' using errcode = '22023';
  end if;
  if v_target.birth_date is not null and private.is_minor_ist(v_target.birth_date)
     and not exists (
       select 1 from public.consents c
       where c.user_id = p_user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
     ) then
    raise exception 'guardian_confirmation_required' using errcode = '42501';
  end if;

  update public.profiles
  set status = 'active',
      joined_on = coalesce(joined_on, v_today),
      access_until = case when access_until is not null and access_until < v_today then null else access_until end,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
  select p_user_id, coalesce(v_target.joined_on, v_today), v_target.center_id, v_target.batch_id
  where not exists (select 1 from public.devotee_assignments a where a.user_id = p_user_id);

  insert into public.audit_log(actor_id, action, target_user_id, detail)
  values (auth.uid(), 'reactivate', p_user_id, pg_catalog.jsonb_build_object('center_id', v_target.center_id, 'batch_id', v_target.batch_id));

  perform private.refresh_center_stats_internal(date_trunc('week', v_today::timestamp)::date, v_target.center_id);

  return pg_catalog.jsonb_build_object('ok', true, 'action', 'reactivate', 'user_id', p_user_id);
end;
$$;

create or replace function public.staff_actions(
  p_target_user_id uuid,
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_actor_center uuid;
  v_target public.profiles;
  v_today date := private.ist_today();
  v_cur_week date := date_trunc('week', private.ist_today()::timestamp)::date;
  v_center uuid;
  v_batch uuid;
  v_from_date date;
  v_email text;
  v_invite_role text;
  v_invite_id uuid;
  v_target_user uuid;
begin
  if not private.is_staff_aal2() then
    raise exception 'staff_aal2_required' using errcode = '42501';
  end if;
  select s.role, s.center_id into v_role, v_actor_center
  from public.staff_members s where s.user_id = auth.uid();
  if v_role is null then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if p_target_user_id is not null then
    select * into v_target from public.profiles where user_id = p_target_user_id;
    if not found then
      raise exception 'target_not_found' using errcode = 'P0002';
    end if;
    if v_role = 'in_charge' and v_target.center_id is distinct from v_actor_center then
      raise exception 'cross_center_denied' using errcode = '42501';
    end if;
  end if;

  if p_action = 'invite' then
    v_email := lower(pg_catalog.btrim(coalesce(p_payload->>'email', '')));
    if v_email = '' or pg_catalog.length(v_email) > 320 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      raise exception 'invalid_email' using errcode = '22023';
    end if;
    v_center := private.try_uuid(p_payload->>'center_id');
    v_batch := private.try_uuid(p_payload->>'batch_id');
    if v_center is null or v_batch is null then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;
    v_invite_role := coalesce(nullif(pg_catalog.btrim(p_payload->>'invite_role'), ''), 'devotee');
    if v_invite_role not in ('devotee', 'in_charge', 'admin') then
      raise exception 'invalid_invite_role' using errcode = '22023';
    end if;
    if v_role = 'in_charge' and (v_center is distinct from v_actor_center or v_invite_role <> 'devotee') then
      raise exception 'invite_scope_denied' using errcode = '42501';
    end if;
    if not exists (select 1 from public.batches b where b.id = v_batch and b.center_id = v_center) then
      raise exception 'batch_center_mismatch' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.profiles p
      where p.email = v_email and (p.status <> 'pending' or p.center_id is not null)
    ) then
      raise exception 'account_already_active_or_assigned' using errcode = '42501';
    end if;

    insert into public.invitations(email, center_id, batch_id, role, invite_role, invited_by, expires_at, accepted_at)
    values (
      v_email, v_center, v_batch,
      case when v_invite_role in ('admin', 'in_charge') then v_invite_role::public.staff_role else null end,
      v_invite_role, auth.uid(), coalesce((p_payload->>'expires_at')::timestamptz, now() + interval '14 days'), null
    )
    on conflict (email) do update
      set center_id = excluded.center_id, batch_id = excluded.batch_id, role = excluded.role,
          invite_role = excluded.invite_role, expires_at = excluded.expires_at,
          invited_by = excluded.invited_by, accepted_at = null
    returning id into v_invite_id;

    select p.user_id into v_target_user
    from public.profiles p
    where p.email = v_email and p.status = 'pending' and p.center_id is null;
    if v_target_user is not null then
      perform private.apply_invite_for_verified_user(v_target_user, v_center, v_batch, v_invite_role, v_invite_id);
    end if;

  elsif p_action = 'approve' then
    if v_target.status <> 'pending' or v_target.center_id is null or v_target.batch_id is null then
      raise exception 'not_approvable';
    end if;
    if v_target.birth_date is null then
      raise exception 'birth_date_required' using errcode = '22023';
    end if;
    if private.is_minor_ist(v_target.birth_date)
       and not exists (
         select 1 from public.consents c
         where c.user_id = p_target_user_id and c.kind = 'guardian' and c.confirmed_at is not null
       ) then
      raise exception 'guardian_confirmation_required' using errcode = '42501';
    end if;
    update public.profiles
    set status = 'active', joined_on = coalesce(joined_on, v_today), updated_at = now()
    where user_id = p_target_user_id;

    insert into public.devotee_assignments(user_id, from_date, center_id, batch_id)
    select p_target_user_id, coalesce(v_target.joined_on, v_today), v_target.center_id, v_target.batch_id
    where not exists (select 1 from public.devotee_assignments a where a.user_id = p_target_user_id);

    perform private.refresh_center_stats_internal(v_cur_week, v_target.center_id);

  elsif p_action = 'confirm_guardian' then
    perform public.confirm_guardian(p_target_user_id, pg_catalog.btrim(p_payload->>'guardian_name'), pg_catalog.btrim(p_payload->>'guardian_contact'));

  elsif p_action = 'suspend' then
    if p_target_user_id = auth.uid() then
      raise exception 'cannot_suspend_self';
    end if;
    update public.profiles set status = 'suspended', updated_at = now() where user_id = p_target_user_id;
    if v_target.center_id is not null then
      perform private.refresh_center_stats_internal(v_cur_week, v_target.center_id);
    end if;

  elsif p_action = 'access_until' then
    update public.profiles set access_until = (p_payload->>'access_until')::date, updated_at = now() where user_id = p_target_user_id;
    if v_target.center_id is not null then
      perform private.refresh_center_stats_internal(v_cur_week, v_target.center_id);
    end if;

  elsif p_action = 'move' then
    v_center := private.try_uuid(p_payload->>'center_id');
    v_batch := private.try_uuid(p_payload->>'batch_id');
    v_from_date := coalesce((p_payload->>'from_date')::date, v_today);
    if v_role <> 'admin' and (v_center is distinct from v_actor_center or v_target.center_id is distinct from v_actor_center) then
      raise exception 'admin_required' using errcode = '42501';
    end if;
    perform public.staff_move_batch(p_target_user_id, v_batch, v_from_date, v_center);

  elsif p_action = 'create_center' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    perform public.admin_create_center_or_batch('center', p_payload->>'name', null, false);

  elsif p_action = 'create_batch' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    perform public.admin_create_center_or_batch('batch', p_payload->>'name', (p_payload->>'center_id')::uuid, coalesce((p_payload->>'exclude_from_averages')::boolean, false));

  elsif p_action = 'appoint_in_charge' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.staff_members(user_id, role, center_id)
    values (p_target_user_id, 'in_charge', (p_payload->>'center_id')::uuid)
    on conflict (user_id) do update set role = 'in_charge', center_id = excluded.center_id;

  elsif p_action = 'scoring_rule' then
    if v_role <> 'admin' then raise exception 'admin_required' using errcode = '42501'; end if;
    insert into public.score_rules(batch_id, effective_from, rules, created_by)
    values ((p_payload->>'batch_id')::uuid, (p_payload->>'effective_from')::date, p_payload->'rules', auth.uid());

  elsif p_action = 'unlock_date' then
    insert into public.unlocked_dates(user_id, card_date, unlocked_by, reason)
    values (p_target_user_id, (p_payload->>'card_date')::date, auth.uid(), pg_catalog.btrim(p_payload->>'reason'))
    on conflict (user_id, card_date) do update set reason = excluded.reason, unlocked_by = excluded.unlocked_by;

  elsif p_action = 'lost_email_help' then
    null;

  else
    raise exception 'unknown_staff_action';
  end if;

  if p_action <> 'move' then
    insert into public.audit_log(actor_id, action, target_user_id, detail)
    values (auth.uid(), 'staff_' || p_action, p_target_user_id, coalesce(p_payload, '{}'::jsonb) - 'temporaryPassword');
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'action', p_action);
end;
$$;

-- ============================================================================
-- 9. Single-Call Mobile Home RPC (get_my_home_snapshot)
-- ============================================================================
create or replace function public.get_my_home_snapshot(p_card_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := private.ist_today();
  v_card_date date := coalesce(p_card_date, private.ist_today());
  v_week_start date;
  v_profile public.profiles;
  v_center_name text;
  v_batch public.batches;
  v_rules public.score_rules;
  v_card public.cards;
  v_prev_card public.cards;
  v_unlocked boolean := false;
  v_editable boolean := false;
  v_lock_reason text := null;
  v_week_summary jsonb;
  v_center_stats public.center_stats;
  v_unread_updates integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where user_id = v_uid;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if v_profile.status <> 'active'
     or (v_profile.access_until is not null and v_profile.access_until < v_today) then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  v_week_start := date_trunc('week', v_card_date::timestamp)::date;
  select name into v_center_name from public.centers where id = v_profile.center_id;
  select * into v_batch from public.batches where id = v_profile.batch_id;

  select * into v_rules
  from public.score_rules r
  where r.batch_id = v_profile.batch_id
    and r.effective_from <= v_card_date
    and (r.effective_to is null or r.effective_to >= v_card_date)
  order by r.effective_from desc
  limit 1;

  select * into v_card from public.cards where user_id = v_uid and card_date = v_card_date;
  select * into v_prev_card from public.cards where user_id = v_uid and card_date = (v_card_date - 1);

  select exists (
    select 1 from public.unlocked_dates u
    where u.user_id = v_uid and u.card_date = v_card_date
  ) into v_unlocked;

  if v_card_date < date '2026-12-28' then
    v_editable := false;
    v_lock_reason := 'historical_date_read_only';
  elsif v_card_date > v_today then
    v_editable := false;
    v_lock_reason := 'future_date';
  elsif v_card_date >= v_today - 2 or v_unlocked then
    v_editable := true;
  else
    v_editable := false;
    v_lock_reason := 'date_locked';
  end if;

  v_week_summary := private.compute_week_summary(v_uid, date_trunc('week', v_today::timestamp)::date, v_today);

  select * into v_center_stats
  from public.center_stats cs
  where cs.center_id = v_profile.center_id
    and cs.week_start = date_trunc('week', v_today::timestamp)::date;

  select count(*)::integer into v_unread_updates
  from public.posts p
  join public.channels ch on ch.id = p.channel_id
  left join public.channel_read cr on cr.channel_id = ch.id and cr.user_id = v_uid
  where p.deleted_at is null
    and p.publish_at <= now()
    and (
      (ch.center_id is null and ch.batch_id is null)
      or (ch.center_id = v_profile.center_id and ch.batch_id is null)
      or (ch.batch_id = v_profile.batch_id)
    )
    and p.publish_at > coalesce(cr.last_seen_at, to_timestamp(0));

  return pg_catalog.jsonb_build_object(
    'today', v_today,
    'card_date', v_card_date,
    'week_start', v_week_start,
    'schema_version', 2,
    'editable', v_editable,
    'historical_read_only', (v_card_date < date '2026-12-28'),
    'lock_reason', v_lock_reason,
    'rules_missing', (v_rules.id is null),
    'profile', pg_catalog.jsonb_build_object(
      'user_id', v_profile.user_id,
      'full_name', v_profile.full_name,
      'status', v_profile.status,
      'center_id', v_profile.center_id,
      'center_name', v_center_name,
      'batch_id', v_profile.batch_id,
      'batch_name', v_batch.name,
      'exclude_from_averages', coalesce(v_batch.exclude_from_averages, false),
      'joined_on', v_profile.joined_on,
      'access_until', v_profile.access_until,
      'must_change_password', coalesce(v_profile.must_change_password, false),
      'reminders_enabled', v_profile.reminders_enabled,
      'announcements_enabled', v_profile.announcements_enabled,
      'support_code', upper(pg_catalog.left(pg_catalog.replace(v_profile.user_id::text, '-', ''), 8))
    ),
    'batch_rules', v_rules.rules,
    'card', case
      when v_card.id is null then null
      else pg_catalog.jsonb_build_object(
        'id', v_card.id,
        'card_date', v_card.card_date,
        'entry', v_card.entry,
        'score', v_card.score,
        'rule_version', v_card.rule_version,
        'is_complete', v_card.is_complete,
        'client_version', v_card.client_version,
        'last_saved_at', v_card.last_saved_at
      )
    end,
    'yesterday_rest', case
      when v_prev_card.id is null then null
      else pg_catalog.jsonb_build_object(
        'card_date', v_prev_card.card_date,
        'sleep', v_prev_card.entry->>'sleep',
        'wake', v_prev_card.entry->>'wake',
        'day_rest', v_prev_card.entry->'day_rest'
      )
    end,
    'week_summary', v_week_summary,
    'center_average', pg_catalog.jsonb_build_object(
      'center_id', v_profile.center_id,
      'week_start', date_trunc('week', v_today::timestamp)::date,
      'eligible_count', coalesce(v_center_stats.eligible_count, 0),
      'average_percentage', v_center_stats.average_percentage,
      'min_members_required', 5,
      'computed_at', v_center_stats.computed_at
    ),
    'unread_updates_count', v_unread_updates
  );
end;
$$;

-- ============================================================================
-- 10. Defect 5 & Phase 2/3: Admin Server Overview, Paginated Devotees, Detail, Export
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

  -- Weakest practice across eligible devotees in scope for v_week_start
  with devotee_weeks as (
    select
      p.user_id,
      r.rules,
      coalesce(p.joined_on, v_week_start) as joined_on,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'reading') = 'number' then greatest((c.entry->>'reading')::numeric, 0) else 0 end), 0) as sum_reading,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sp_lecture') = 'number' then greatest((c.entry->>'sp_lecture')::numeric, 0) else 0 end), 0) as sum_sp,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'seva') = 'number' then greatest((c.entry->>'seva')::numeric, 0) else 0 end), 0) as sum_seva,
      coalesce(sum(case when pg_catalog.jsonb_typeof(c.entry->'sloka') = 'number' then greatest((c.entry->>'sloka')::numeric, 0) else 0 end), 0) as sum_sloka,
      coalesce(sum(coalesce(private.score_sleep_marks(c.entry->>'sleep'), 0)), 0) as sum_sleep_marks,
      greatest(0, least(v_week_end, v_today) - greatest(v_week_start, coalesce(p.joined_on, v_week_start)) + 1) as past_days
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
    left join public.cards c on c.user_id = p.user_id and c.card_date between v_week_start and v_week_end
    where p.status = 'active'
      and not coalesce(b.exclude_from_averages, false)
      and (p.access_until is null or p.access_until >= v_today)
      and (v_center_filter is null or p.center_id = v_center_filter)
    group by p.user_id, r.rules, p.joined_on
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

drop function if exists public.get_staff_devotees(text, text, uuid, uuid, integer, integer);
create or replace function public.get_staff_devotees(
  p_search text default null,
  p_status text default null,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_limit integer default 50,
  p_offset integer default 0,
  p_sort text default 'name_asc',
  p_activity_filter text default null,
  p_week_start date default null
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
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(lower(pg_catalog.btrim(coalesce(p_search, ''))), '');
  v_sort text := coalesce(nullif(pg_catalog.btrim(p_sort), ''), 'name_asc');
  v_activity text := nullif(pg_catalog.btrim(coalesce(p_activity_filter, '')), '');
  v_today date := private.ist_today();
  v_week_start date := coalesce(date_trunc('week', p_week_start::timestamp)::date, date_trunc('week', private.ist_today()::timestamp)::date);
  v_week_end date;
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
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

  with filtered as (
    select
      p.user_id,
      p.email,
      p.full_name,
      p.status,
      p.birth_date,
      private.is_minor_ist(p.birth_date) as is_under_18,
      exists (
        select 1 from public.consents c
        where c.user_id = p.user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
      ) as guardian_confirmed,
      p.center_id,
      ctr.name as center_name,
      p.batch_id,
      b.name as batch_name,
      coalesce(b.exclude_from_averages, false) as excluded_from_averages,
      p.joined_on,
      p.access_until,
      p.last_seen_at,
      p.last_entry_date,
      p.reminders_enabled,
      p.announcements_enabled,
      coalesce(p.must_change_password, false) as must_change_password,
      sm.role as staff_role,
      upper(pg_catalog.left(pg_catalog.replace(p.user_id::text, '-', ''), 8)) as support_code,
      coalesce((select count(*)::integer from public.cards cw where cw.user_id = p.user_id and cw.card_date between v_week_start and v_week_end), 0) as days_filled_this_week
    from public.profiles p
    left join public.centers ctr on ctr.id = p.center_id
    left join public.batches b on b.id = p.batch_id
    left join public.staff_members sm on sm.user_id = p.user_id
    where (v_center_filter is null or p.center_id = v_center_filter)
      and (p_batch_id is null or p.batch_id = p_batch_id)
      and (p_status is null or p.status::text = p_status)
      and (
        v_search is null
        or lower(p.full_name) like '%' || v_search || '%'
        or lower(p.email) like '%' || v_search || '%'
        or lower(pg_catalog.left(pg_catalog.replace(p.user_id::text, '-', ''), 8)) like v_search || '%'
      )
      and (
        v_activity is null
        or (v_activity = 'not_filled_week' and p.status = 'active' and not exists (select 1 from public.cards cw where cw.user_id = p.user_id and cw.card_date between v_week_start and v_week_end))
        or (v_activity = 'inactive_7d' and p.status = 'active' and coalesce(p.last_entry_date, coalesce(p.joined_on, v_today) + 7) < (v_today - 7))
      )
  )
  select count(*)::integer into v_total from filtered;

  with filtered as (
    select
      p.user_id,
      p.email,
      p.full_name,
      p.status,
      p.birth_date,
      private.is_minor_ist(p.birth_date) as is_under_18,
      exists (
        select 1 from public.consents c
        where c.user_id = p.user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
      ) as guardian_confirmed,
      p.center_id,
      ctr.name as center_name,
      p.batch_id,
      b.name as batch_name,
      coalesce(b.exclude_from_averages, false) as excluded_from_averages,
      p.joined_on,
      p.access_until,
      p.last_seen_at,
      p.last_entry_date,
      p.reminders_enabled,
      p.announcements_enabled,
      coalesce(p.must_change_password, false) as must_change_password,
      sm.role as staff_role,
      upper(pg_catalog.left(pg_catalog.replace(p.user_id::text, '-', ''), 8)) as support_code,
      coalesce((select count(*)::integer from public.cards cw where cw.user_id = p.user_id and cw.card_date between v_week_start and v_week_end), 0) as days_filled_this_week
    from public.profiles p
    left join public.centers ctr on ctr.id = p.center_id
    left join public.batches b on b.id = p.batch_id
    left join public.staff_members sm on sm.user_id = p.user_id
    where (v_center_filter is null or p.center_id = v_center_filter)
      and (p_batch_id is null or p.batch_id = p_batch_id)
      and (p_status is null or p.status::text = p_status)
      and (
        v_search is null
        or lower(p.full_name) like '%' || v_search || '%'
        or lower(p.email) like '%' || v_search || '%'
        or lower(pg_catalog.left(pg_catalog.replace(p.user_id::text, '-', ''), 8)) like v_search || '%'
      )
      and (
        v_activity is null
        or (v_activity = 'not_filled_week' and p.status = 'active' and not exists (select 1 from public.cards cw where cw.user_id = p.user_id and cw.card_date between v_week_start and v_week_end))
        or (v_activity = 'inactive_7d' and p.status = 'active' and coalesce(p.last_entry_date, coalesce(p.joined_on, v_today) + 7) < (v_today - 7))
      )
    order by
      case when v_sort = 'last_entry_desc' then last_entry_date end desc nulls last,
      case when v_sort = 'last_entry_asc' then last_entry_date end asc nulls first,
      case when v_sort = 'name_desc' then full_name end desc,
      full_name asc,
      user_id asc
    limit v_limit offset v_offset
  ),
  with_week as (
    select
      f.*,
      (private.compute_week_summary(f.user_id, v_week_start, v_today)->>'overall_percentage')::numeric as week_percentage
    from filtered f
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'user_id', ww.user_id,
    'email', ww.email,
    'full_name', ww.full_name,
    'status', ww.status,
    'birth_date', ww.birth_date,
    'is_under_18', ww.is_under_18,
    'guardian_confirmed', ww.guardian_confirmed,
    'center_id', ww.center_id,
    'center_name', ww.center_name,
    'batch_id', ww.batch_id,
    'batch_name', ww.batch_name,
    'excluded_from_averages', ww.excluded_from_averages,
    'joined_on', ww.joined_on,
    'access_until', ww.access_until,
    'last_seen_at', ww.last_seen_at,
    'last_entry_date', ww.last_entry_date,
    'reminders_enabled', ww.reminders_enabled,
    'announcements_enabled', ww.announcements_enabled,
    'must_change_password', ww.must_change_password,
    'staff_role', ww.staff_role,
    'support_code', ww.support_code,
    'days_filled_this_week', ww.days_filled_this_week,
    'filled_this_week', (ww.days_filled_this_week > 0),
    'week_percentage', ww.week_percentage
  )), '[]'::jsonb)
  into v_rows
  from with_week ww;

  return pg_catalog.jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'today', v_today,
    'week_start', v_week_start,
    'rows', v_rows
  );
end;
$$;

drop function if exists public.get_staff_devotee_detail(uuid);
create or replace function public.get_staff_devotee_detail(
  p_user_id uuid,
  p_cards_limit integer default 30,
  p_cards_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_today date := private.ist_today();
  v_cur_week date := date_trunc('week', private.ist_today()::timestamp)::date;
  v_limit integer := least(greatest(coalesce(p_cards_limit, 30), 1), 100);
  v_offset integer := greatest(coalesce(p_cards_offset, 0), 0);
  v_center_name text;
  v_batch_name text;
  v_staff_role public.staff_role;
  v_guardian_confirmed boolean;
  v_assignments jsonb;
  v_consents jsonb;
  v_cards jsonb;
  v_cards_total integer := 0;
  v_unlocked jsonb;
  v_logins jsonb;
  v_weeks_summary jsonb := '[]'::jsonb;
  v_batch_rules jsonb := null;
  v_idx integer;
  v_ws date;
begin
  if not private.is_staff_aal2() or not private.can_access_user(p_user_id) then
    raise exception 'staff_scope_denied' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where user_id = p_user_id;
  if not found then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  if p_user_id <> auth.uid() then
    perform public.log_profile_view(p_user_id);
  end if;

  select name into v_center_name from public.centers where id = v_profile.center_id;
  select name into v_batch_name from public.batches where id = v_profile.batch_id;
  select role into v_staff_role from public.staff_members where user_id = p_user_id;
  select rules into v_batch_rules
  from public.score_rules r
  where r.batch_id = v_profile.batch_id
    and r.effective_from <= v_today
    and (r.effective_to is null or r.effective_to >= v_today)
  order by r.effective_from desc
  limit 1;

  select exists (
    select 1 from public.consents c
    where c.user_id = p_user_id and c.kind::text = 'guardian' and c.confirmed_at is not null
  ) into v_guardian_confirmed;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', a.id,
    'from_date', a.from_date,
    'to_date', a.to_date,
    'center_id', a.center_id,
    'center_name', c.name,
    'batch_id', a.batch_id,
    'batch_name', b.name
  ) order by a.from_date desc), '[]'::jsonb)
  into v_assignments
  from public.devotee_assignments a
  left join public.centers c on c.id = a.center_id
  left join public.batches b on b.id = a.batch_id
  where a.user_id = p_user_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'kind', c.kind,
    'version', c.version,
    'granted', c.granted,
    'guardian_name', c.guardian_name,
    'guardian_contact', c.guardian_contact,
    'confirmed_at', c.confirmed_at,
    'created_at', c.created_at
  ) order by c.created_at desc), '[]'::jsonb)
  into v_consents
  from public.consents c
  where c.user_id = p_user_id;

  select count(*)::integer into v_cards_total from public.cards cd where cd.user_id = p_user_id;

  select coalesce(pg_catalog.jsonb_agg(card_row), '[]'::jsonb)
  into v_cards
  from (
    select pg_catalog.jsonb_build_object(
      'id', cd.id,
      'card_date', cd.card_date,
      'center_id', cd.center_id,
      'batch_id', cd.batch_id,
      'entry', cd.entry,
      'score', cd.score,
      'rule_version', cd.rule_version,
      'is_complete', cd.is_complete,
      'client_version', cd.client_version,
      'last_saved_at', cd.last_saved_at
    ) as card_row
    from public.cards cd
    where cd.user_id = p_user_id
    order by cd.card_date desc
    limit v_limit offset v_offset
  ) sub;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'card_date', u.card_date,
    'reason', u.reason,
    'created_at', u.created_at
  ) order by u.card_date desc), '[]'::jsonb)
  into v_unlocked
  from public.unlocked_dates u
  where u.user_id = p_user_id;

  select coalesce(pg_catalog.jsonb_agg(login_row), '[]'::jsonb)
  into v_logins
  from (
    select pg_catalog.jsonb_build_object('id', le.id, 'provider', le.provider, 'created_at', le.created_at) as login_row
    from public.login_events le
    where le.user_id = p_user_id and le.created_at >= now() - interval '12 months'
    order by le.created_at desc
    limit 20
  ) sub;

  for v_idx in 0..3 loop
    v_ws := (v_cur_week - (v_idx * 7))::date;
    v_weeks_summary := v_weeks_summary || pg_catalog.jsonb_build_array(
      coalesce(private.compute_week_summary(p_user_id, v_ws, v_today), '{}'::jsonb)
    );
  end loop;

  return pg_catalog.jsonb_build_object(
    'profile', pg_catalog.jsonb_build_object(
      'user_id', v_profile.user_id,
      'email', v_profile.email,
      'full_name', v_profile.full_name,
      'birth_date', v_profile.birth_date,
      'phone', v_profile.phone,
      'status', v_profile.status,
      'is_under_18', private.is_minor_ist(v_profile.birth_date),
      'guardian_confirmed', v_guardian_confirmed,
      'center_id', v_profile.center_id,
      'center_name', v_center_name,
      'batch_id', v_profile.batch_id,
      'batch_name', v_batch_name,
      'joined_on', v_profile.joined_on,
      'access_until', v_profile.access_until,
      'reminders_enabled', v_profile.reminders_enabled,
      'announcements_enabled', v_profile.announcements_enabled,
      'must_change_password', coalesce(v_profile.must_change_password, false),
      'last_seen_at', v_profile.last_seen_at,
      'last_entry_date', v_profile.last_entry_date,
      'staff_role', v_staff_role,
      'support_code', upper(pg_catalog.left(pg_catalog.replace(v_profile.user_id::text, '-', ''), 8))
    ),
    'batch_rules', v_batch_rules,
    'weeks_summary', v_weeks_summary,
    'assignments', v_assignments,
    'consents', v_consents,
    'cards_total', v_cards_total,
    'cards_limit', v_limit,
    'cards_offset', v_offset,
    'recent_cards', v_cards,
    'unlocked_dates', v_unlocked,
    'login_events', v_logins
  );
end;
$$;

create or replace function public.export_staff_devotees_page(
  p_search text default null,
  p_status text default null,
  p_center_id uuid default null,
  p_batch_id uuid default null,
  p_week_start date default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.get_staff_devotees(
    p_search,
    p_status,
    p_center_id,
    p_batch_id,
    p_limit,
    p_offset,
    'name_asc',
    null,
    p_week_start
  );
$$;

-- ============================================================================
-- 11. Unschedule Push & Reminder Cron Jobs; Schedule 5-min Stats Refresh
-- ============================================================================
do $$
declare
  v_job record;
begin
  for v_job in
    select jobid
    from cron.job
    where jobname in (
      'sadhana-send-push-every-minute',
      'sadhana-reminders-1930-ist',
      'sadhana-reminders-2100-ist',
      'sadhana-reminders-2230-ist',
      'sadhana-refresh-center-stats-hourly',
      'sadhana-refresh-center-stats-5min'
    )
  loop
    perform cron.unschedule(v_job.jobid);
  end loop;

  perform cron.schedule(
    'sadhana-refresh-center-stats-5min',
    '*/5 * * * *',
    $job$select private.process_scheduled_center_stats_refresh()$job$
  );
exception when others then
  null;
end;
$$;

-- Refresh current IST week stats for all centers with new official rules
select private.refresh_center_stats_internal(date_trunc('week', private.ist_today()::timestamp)::date, null);

-- ============================================================================
-- 12. Explicit Privilege Hardening
-- ============================================================================
revoke all on function
  private.mark_center_stats_dirty(uuid, date),
  private.parse_real_hhmm(text),
  private.score_sleep_marks(text),
  private.score_day_rest_marks(integer, text),
  private.is_whole_int_in_range(jsonb, integer, integer),
  private.validate_official_card_entry(jsonb, jsonb, boolean),
  private.compute_card_score(jsonb, jsonb),
  private.compute_week_summary(uuid, date, date),
  private.seed_official_batches_for_center(uuid),
  private.refresh_center_stats_internal(date, uuid),
  private.process_scheduled_center_stats_refresh(),
  public.get_app_runtime_config(),
  public.link_verified_account(uuid),
  public.save_sadhana_entry(date, jsonb, boolean, bigint),
  public.create_announcement(text, text, uuid, uuid, timestamptz, text),
  public.admin_create_center_or_batch(text, text, uuid, boolean),
  public.staff_move_batch(uuid, uuid, date, uuid),
  public.admin_migrate_legacy_batch(uuid, uuid, date),
  public.staff_reactivate(uuid),
  public.staff_actions(uuid, text, jsonb),
  public.get_my_home_snapshot(date),
  public.get_staff_dashboard_overview(date, uuid),
  public.get_staff_devotees(text, text, uuid, uuid, integer, integer, text, text, date),
  public.get_staff_devotee_detail(uuid, integer, integer),
  public.export_staff_devotees_page(text, text, uuid, uuid, date, integer, integer)
from public, anon, authenticated;

grant execute on function public.get_app_runtime_config() to anon, authenticated, service_role;

grant execute on function
  public.link_verified_account(uuid),
  public.save_sadhana_entry(date, jsonb, boolean, bigint),
  public.create_announcement(text, text, uuid, uuid, timestamptz, text),
  public.admin_create_center_or_batch(text, text, uuid, boolean),
  public.staff_move_batch(uuid, uuid, date, uuid),
  public.admin_migrate_legacy_batch(uuid, uuid, date),
  public.staff_reactivate(uuid),
  public.staff_actions(uuid, text, jsonb),
  public.get_my_home_snapshot(date),
  public.get_staff_dashboard_overview(date, uuid),
  public.get_staff_devotees(text, text, uuid, uuid, integer, integer, text, text, date),
  public.get_staff_devotee_detail(uuid, integer, integer),
  public.export_staff_devotees_page(text, text, uuid, uuid, date, integer, integer)
to authenticated, service_role;
