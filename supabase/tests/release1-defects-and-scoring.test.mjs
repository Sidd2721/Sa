import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/202612300011_release1_phase1_phase2.sql', import.meta.url);
const seedPath = new URL('../seed.sql', import.meta.url);
const createAccountPath = new URL('../functions/create-account/index.ts', import.meta.url);
const saveEntryPath = new URL('../functions/save-entry/index.ts', import.meta.url);

test('Defect 1: open_test_access removed completely from seed.sql and active migration', async () => {
  const seed = await readFile(seedPath, 'utf8');
  assert.doesNotMatch(seed, /open_test_access/i);
  assert.doesNotMatch(seed, /Test access is open/i);
  assert.doesNotMatch(seed, /TEST_ONLY|"test_only"\s*:\s*true/i);

  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /delete from public\.app_config where key = 'open_test_access'/i);
  assert.doesNotMatch(sql, /test_open_access_auto_activate/i);
  assert.match(sql, /create or replace function public\.link_verified_account/i);
});

test('Defect 2 & B2: save_sadhana_entry validates known keys, HH:MM, bounds, schema_version, and historical 2026-12-28 cutoff', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /private\.validate_official_card_entry/i);
  assert.match(sql, /app_update_required: Please update the app/i);
  assert.match(sql, /historical_date_read_only/i);
  assert.match(sql, /date '2026-12-28'/i);
  assert.match(sql, /192/);
  assert.match(sql, /960/);
  assert.match(sql, /1440/);
  assert.match(sql, /brahmachari_class/);

  const saveEntry = await readFile(saveEntryPath, 'utf8');
  assert.match(saveEntry, /app_update_required/);
  assert.match(saveEntry, /updateRequired:\s*true/);
  assert.match(saveEntry, /426/);
});

test('Defect 3 & 4: save_sadhana_entry does NOT refresh center stats; dirty queue + 5min cron; push/reminder crons unscheduled', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const saveIdx = sql.indexOf('create or replace function public.save_sadhana_entry(');
  assert.ok(saveIdx > -1, 'save_sadhana_entry must be updated in 202612300011');
  const saveBody = sql.slice(saveIdx, sql.indexOf('$$;', saveIdx));
  assert.doesNotMatch(saveBody, /refresh_center_stats_internal/i);
  assert.match(saveBody, /mark_center_stats_dirty/i);

  assert.match(sql, /alter table public\.center_stats_dirty enable row level security/i);
  assert.match(sql, /sadhana-refresh-center-stats-5min/i);
  assert.match(sql, /sadhana-send-push-every-minute/i);
  assert.match(sql, /sadhana-reminders-1930-ist/i);
  assert.match(sql, /cron\.unschedule/i);
});

test('Defect 5, 6, 8 & Phase 2: official 10 batches, closed TEST_ONLY rules, announcement PII filter, staff/mobile RPCs', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  for (const batchName of [
    'Sahadev',
    'Sahadev Working',
    'Nakula',
    'Nakula Working',
    'Arjuna',
    'Arjuna Working',
    'Bhima',
    'Bhima Working',
    'Yudhishthira',
    'Brahmacharis',
  ]) {
    assert.ok(sql.includes(`'${batchName}'`), `Missing batch ${batchName}`);
  }
  assert.match(sql, /effective_to\s*=\s*date '2026-12-27'/i);
  assert.match(sql, /insert into public\.score_rules[\s\S]*?date '2026-12-28'/i);

  for (const fn of [
    'get_my_home_snapshot',
    'get_staff_dashboard_overview',
    'get_staff_devotees',
    'get_staff_devotee_detail',
    'export_staff_devotees_page',
    'staff_move_batch',
    'admin_migrate_legacy_batch',
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\(`, 'i'));
  }

  // Announcement filter must allow normal words like 'marks', 'phone', 'email' while blocking real emails/phones/HTML
  const annIdx = sql.indexOf('create or replace function public.create_announcement(');
  assert.ok(annIdx > -1, 'create_announcement must be updated in 202612300011');
  const annBody = sql.slice(annIdx, sql.indexOf('$$;', annIdx));
  assert.doesNotMatch(annBody, /score\|percentage\|marks\|full\[_ \]\?name\|email\|phone/);
  assert.match(annBody, /@/);
});

test('Defect 9: create-account rolls back auth user if profile, invitation, staff, or assignment creation fails', async () => {
  const src = await readFile(createAccountPath, 'utf8');
  assert.match(src, /deleteUser\(userId\)/);
});

test('Phase 4: 202612300012 raises min_android_code to 6 and revokes PUBLIC/anon execute on all non-prelogin functions', async () => {
  const m12 = await readFile(new URL('../migrations/202612300012_release1_lock_anon_and_min_code.sql', import.meta.url), 'utf8');
  assert.match(m12, /'min_android_code',\s*'6'::jsonb/);
  assert.match(m12, /revoke all on function .* from public, anon/i);
  assert.match(m12, /grant execute on function public\.get_app_runtime_config\(\) to anon, authenticated, service_role/i);
  assert.match(m12, /alter default privileges in schema public revoke execute on functions from public, anon/i);
});

test('Phase 4: 202612300013 & 202612300014 drop duplicate staff_actions overload and allow ON DELETE SET NULL on audit_log', async () => {
  const m13 = await readFile(new URL('../migrations/202612300013_drop_duplicate_staff_actions.sql', import.meta.url), 'utf8');
  assert.match(m13, /drop function if exists public\.staff_actions\(text,\s*uuid,\s*jsonb\)/i);

  const m14 = await readFile(new URL('../migrations/202612300014_audit_log_allow_fk_nullify.sql', import.meta.url), 'utf8');
  assert.match(m14, /private\.audit_log_immutable/i);
  assert.match(m14, /not exists \(select 1 from auth\.users u where u\.id = old\.actor_id\)/i);
  assert.match(m14, /not exists \(select 1 from auth\.users u where u\.id = old\.target_user_id\)/i);
  assert.match(m14, /raise exception 'audit_log_append_only'/i);
});

test('Scoring Finish (D1, D2, D3 & Data-driven Wake/Chanting): 202612300015 removes Group A/B & marks pending, fixes unfilled today, nets late sleep', async () => {
  const m15 = await readFile(new URL('../migrations/202612300015_scoring_finish_d1_d2_d3.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(m15, /Group [AB]/);
  assert.doesNotMatch(m15, /marks[_ ]pending/i);
  assert.match(m15, /marks not set yet/i);
  assert.match(m15, /wake_bands/i);
  assert.match(m15, /chanting_bands/i);
  assert.match(m15, /raw_earned/i);
  assert.match(m15, /has_today_card|c\.card_date = v_today/i);
});

test('202612310002 removes leftover test_google_trial and restores invitation-only link_verified_account', async () => {
  const m31 = await readFile(new URL('../migrations/202612310002_remove_test_google_trial.sql', import.meta.url), 'utf8');
  assert.match(m31, /delete from public\.app_config where key = 'test_google_trial'/i);
  assert.doesNotMatch(m31, /test_google_trial_auto_activate/i);
  assert.match(m31, /revoke all on function public\.link_verified_account\(uuid\) from public, anon/i);
});
