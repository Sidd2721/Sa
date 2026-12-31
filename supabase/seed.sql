-- Phase 1B / Release 1 Hosted Starting Data (Idempotent, Non-Destructive).
-- Contains NO users or passwords, invitation-only access, and NEVER overwrites official score_rules.
-- Synthetic local test users live exclusively in supabase/tests/local_seed.sql.

insert into public.centers(id, name) values
  ('10000000-0000-0000-0000-000000000001', 'TEST Center 1'),
  ('10000000-0000-0000-0000-000000000002', 'TEST Center 2')
on conflict (id) do update set name = excluded.name;

insert into public.channels(id, center_id, batch_id, name) values
  ('40000000-0000-0000-0000-000000000001', null, null, 'Organization announcements'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', null, 'Announcements'),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', null, 'Announcements')
on conflict (id) do update set
  center_id = excluded.center_id,
  batch_id = excluded.batch_id,
  name = excluded.name;

-- Idempotently ensure the 10 official batches and their official_v1 rules exist
-- on both centers without EVER overwriting existing official score_rules.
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

insert into public.legal_documents(kind, version, body, published_at) values
  (
    'privacy',
    'v1',
    'Sadhana UAT Privacy Notice (Test Environment): This application collects your account email, name, date of birth, optional phone number (only with explicit consent), daily sadhana entries, and device push tokens solely to operate center sadhana tracking and announcements. Error telemetry excludes personal data. Official client organization details and grievance contact will be published before production release.',
    now()
  ),
  (
    'terms',
    'v1',
    'Sadhana UAT Terms of Use (Test Environment): Access is by center invitation only and may be paused or revoked before production release. Daily entries follow India Standard Time (Asia/Kolkata). Official client terms and effective date will be published before production release.',
    now()
  )
on conflict (kind) do update set
  version = excluded.version,
  body = excluded.body,
  published_at = excluded.published_at;

insert into public.app_config(key, value) values
  ('min_android_version', '"1.0.0"'::jsonb),
  ('min_android_code', '6'::jsonb),
  ('apk_download_url', '""'::jsonb),
  ('maintenance_message', '""'::jsonb),
  ('pause_reminders', 'false'::jsonb),
  ('pause_announcements', 'false'::jsonb),
  ('pause_signup', 'false'::jsonb),
  ('min_card_schema_version', '2'::jsonb),
  (
    'card_validation_bounds',
    '{"chanting_min":0,"chanting_max":192,"sloka_min":0,"sloka_max":20,"minute_min":0,"minute_max":960,"total_minutes_max":1440,"max_seva_note_length":500}'::jsonb
  )
on conflict (key) do update set value = excluded.value, updated_at = now();
