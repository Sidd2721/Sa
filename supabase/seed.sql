-- Phase 1B Hosted TEST / Idempotent Starting Data.
-- Contains NO users, passwords, or production score charts/syllabus.
-- Synthetic local test users live exclusively in supabase/tests/local_seed.sql.

insert into public.centers(id, name) values
  ('10000000-0000-0000-0000-000000000001', 'TEST_ONLY Mumbai Center'),
  ('10000000-0000-0000-0000-000000000002', 'TEST_ONLY Pune Center')
on conflict (id) do update set name = excluded.name;

insert into public.batches(id, center_id, name, exclude_from_averages) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'TEST_ONLY Batch A', false),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'TEST_ONLY Sahadev', true),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'TEST_ONLY Batch B', false)
on conflict (id) do update set
  center_id = excluded.center_id,
  name = excluded.name,
  exclude_from_averages = excluded.exclude_from_averages;

insert into public.channels(id, center_id, batch_id, name) values
  ('40000000-0000-0000-0000-000000000001', null, null, 'Organization announcements'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', null, 'Announcements'),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', null, 'Announcements'),
  ('40000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Announcements'),
  ('40000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Announcements'),
  ('40000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'Announcements')
on conflict (id) do update set
  center_id = excluded.center_id,
  batch_id = excluded.batch_id,
  name = excluded.name;

insert into public.score_rules(batch_id, effective_from, rules) values
  ('20000000-0000-0000-0000-000000000001', '2026-01-01', '{"required_fields":["sleep","wake"],"test_only":true}'::jsonb),
  ('20000000-0000-0000-0000-000000000002', '2026-01-01', '{"required_fields":["sleep","wake"],"test_only":true}'::jsonb),
  ('20000000-0000-0000-0000-000000000003', '2026-01-01', '{"required_fields":["sleep","wake"],"test_only":true}'::jsonb)
on conflict (batch_id, effective_from) do update set rules = excluded.rules;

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
    'Sadhana UAT Terms of Use (Test Environment): Access is granted by invitation from your center and may be paused or revoked by center administrators. Daily entries follow India Standard Time (Asia/Kolkata). Provisional scores shown during testing are placeholders until official charts are supplied. Official client terms and effective date will be published before production release.',
    now()
  )
on conflict (kind) do update set
  version = excluded.version,
  body = excluded.body,
  published_at = excluded.published_at;

insert into public.app_config(key, value) values
  ('min_android_version', '"1.0.0"'::jsonb),
  ('min_android_code', '1'::jsonb),
  ('apk_download_url', '""'::jsonb),
  ('maintenance_message', '""'::jsonb),
  ('pause_reminders', 'false'::jsonb),
  ('pause_announcements', 'false'::jsonb),
  ('pause_signup', 'false'::jsonb)
on conflict (key) do nothing;
