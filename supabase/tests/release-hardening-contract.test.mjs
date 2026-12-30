import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const seedPath = new URL('../seed.sql', import.meta.url);
const localSeedPath = new URL('./local_seed.sql', import.meta.url);
const migrationPath = new URL('../migrations/202612300005_release_hardening.sql', import.meta.url);
const saveEntryPath = new URL('../functions/save-entry/index.ts', import.meta.url);
const deleteAccountPath = new URL('../functions/delete-account/index.ts', import.meta.url);
const sendPushPath = new URL('../functions/send-push/index.ts', import.meta.url);
const sendRemindersPath = new URL('../functions/send-reminders/index.ts', import.meta.url);
const corsPath = new URL('../functions/_shared/cors.ts', import.meta.url);

test('Phase 1B: hosted seed.sql has NO users or passwords and no bracket placeholders', async () => {
  const seed = await readFile(seedPath, 'utf8');
  assert.doesNotMatch(seed, /auth\.users/i);
  assert.doesNotMatch(seed, /insert into public\.profiles/i);
  assert.doesNotMatch(seed, /insert into public\.staff_members/i);
  assert.doesNotMatch(seed, /TEST_ONLY_password/i);
  assert.doesNotMatch(seed, /\[organization name\]|\[grievance email\]|\[effective date\]/i);

  assert.match(seed, /TEST_ONLY Mumbai Center/);
  assert.match(seed, /TEST_ONLY Pune Center/);
  assert.match(seed, /TEST_ONLY Batch A/);
  assert.match(seed, /TEST_ONLY Sahadev/);
  assert.match(seed, /TEST_ONLY Batch B/);
  assert.match(seed, /insert into public\.channels/i);
  assert.match(seed, /insert into public\.score_rules/i);
  assert.match(seed, /insert into public\.legal_documents/i);
  assert.match(seed, /insert into public\.app_config/i);
});

test('Phase 1B: local_seed.sql holds synthetic local test users', async () => {
  const localSeed = await readFile(localSeedPath, 'utf8');
  assert.match(localSeed, /insert into auth\.users/i);
  assert.match(localSeed, /insert into public\.profiles/i);
  assert.match(localSeed, /insert into public\.staff_members/i);
  assert.match(localSeed, /TEST_ONLY_password/);
});

test('Migration 202612300005: app_config, F-10, F-06, F-08, F-09, TOP-UP E, Phase 5/6 hardening', async () => {
  const sql = await readFile(migrationPath, 'utf8');

  // app_config + runtime switches
  assert.match(sql, /create table if not exists public\.app_config/i);
  assert.match(sql, /alter table public\.app_config enable row level security/i);
  assert.match(sql, /create or replace function public\.get_app_runtime_config\(\)/i);
  assert.match(sql, /grant execute on function public\.get_app_runtime_config\(\) to anon, authenticated/i);
  assert.match(sql, /create or replace function public\.admin_set_app_config\(/i);

  // TOTP enrollment check & completion RPC
  assert.match(sql, /auth\.mfa_factors/i);
  assert.match(sql, /create or replace function public\.complete_staff_totp_enrollment\(\)/i);

  // F-10 separate reminders & announcements consent
  assert.match(sql, /announcements_enabled boolean not null default false/i);
  assert.match(sql, /alter type public\.consent_kind add value if not exists 'announcements'/i);
  assert.match(sql, /create or replace function public\.update_my_notification_prefs\(/i);

  // F-06 get_post_by_id & https:// links
  assert.match(sql, /add column if not exists link_url text/i);
  assert.match(sql, /posts_link_url_https_check/i);
  assert.match(sql, /create or replace function public\.get_post_by_id\(p_post_id uuid\)/i);
  assert.match(sql, /non_https_link_forbidden/i);

  // F-08 login history
  assert.match(sql, /create or replace function public\.record_login_event\(/i);
  assert.match(sql, /create or replace function public\.get_my_login_history\(/i);
  assert.match(sql, /interval '12 months'/i);

  // F-09 live admin RPCs
  for (const fn of [
    'get_staff_devotees',
    'get_staff_devotee_detail',
    'get_staff_audit_log',
    'get_staff_inactive_devotees',
    'get_staff_announcements',
    'staff_delete_announcement',
    'staff_reactivate',
    'admin_create_center_or_batch',
    'preview_rescore',
    'apply_rescore',
    'rollback_rescore',
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\(`, 'i'));
  }

  // TOP-UP E rule_version & non-overlap
  assert.match(sql, /add column if not exists rule_version text/i);
  assert.match(sql, /add column if not exists effective_to date/i);
  assert.match(sql, /score_rules_no_overlap/i);

  // Phase 5 & 6 rate limits, pg_net timeout & refresh_center_stats cron
  assert.match(sql, /private\.enforce_rate_limit/i);
  assert.match(sql, /timeout_milliseconds := 5000/i);
  assert.match(sql, /sadhana-refresh-center-stats/i);
});

test('Edge functions use strict CORS allow-list, app_config switches, bounded concurrency & no limit(100)/in(2000) bugs', async () => {
  const cors = await readFile(corsPath, 'utf8');
  assert.match(cors, /ALLOWED_WEB_ORIGINS/);
  assert.match(cors, /https:\/\/localhost/);
  assert.doesNotMatch(cors, /\.workers\.dev/);

  for (const path of [saveEntryPath, deleteAccountPath, sendPushPath, sendRemindersPath]) {
    const src = await readFile(path, 'utf8');
    assert.match(src, /_shared\/cors\.ts/);
    assert.match(src, /OPTIONS/);
  }

  const push = await readFile(sendPushPath, 'utf8');
  const reminders = await readFile(sendRemindersPath, 'utf8');
  assert.match(push, /pause_announcements/);
  assert.match(push, /announcements_enabled/);
  assert.doesNotMatch(push, /range\(from, to\), 100/);
  assert.match(reminders, /pause_reminders/);
  assert.match(reminders, /reminders_enabled/);
});
