import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/202612300002_round2_reconciliation.sql', import.meta.url);
const saveEntryPath = new URL('../functions/save-entry/index.ts', import.meta.url);
const deleteAccountPath = new URL('../functions/delete-account/index.ts', import.meta.url);
const sendPushPath = new URL('../functions/send-push/index.ts', import.meta.url);

test('T4: refresh_center_stats is admin/service guarded, counts distinct users with devotee_assignments & access_until, and get_center_scores hides < 5', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /create or replace function public\.refresh_center_stats\(p_week_start date\)/i);
  assert.match(sql, /admin_aal2_required/);
  assert.match(sql, /count\(distinct puc\.user_id\)/i);
  assert.match(sql, /devotee_assignments/i);
  assert.match(sql, /access_until is null or p\.access_until >= d::date/i);
  assert.match(sql, /create or replace function public\.get_center_scores\(p_week_start date default null\)/i);
  assert.match(sql, /case when cs\.eligible_count < 5 then null else cs\.average_percentage end/i);
  assert.match(sql, /create or replace function public\.staff_bulk_invite\(\s*p_rows jsonb,\s*p_dry_run boolean default true/i);
  assert.match(sql, /accepted_at = null/i);
  assert.match(sql, /role = excluded\.role/i);
  assert.match(sql, /account_already_active_or_assigned/);
});

test('T5: account deletion FKs allow staff deletion, delete_my_account audits & checks reauth recency, and delete-account function orders delete before audit', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const fn = await readFile(deleteAccountPath, 'utf8');
  assert.match(sql, /unlocked_dates alter column unlocked_by drop not null/i);
  assert.match(sql, /syllabus_progress alter column marked_by drop not null/i);
  assert.match(sql, /foreign key \(unlocked_by\) references public\.profiles\(user_id\) on delete set null/i);
  assert.match(sql, /foreign key \(marked_by\) references auth\.users\(id\) on delete set null/i);
  assert.match(sql, /'password', 'oauth', 'google'/i);
  assert.match(sql, /insert into public\.audit_log[\s\S]*'account_deleted'/i);

  assert.match(fn, /SUPABASE_PUBLISHABLE_KEY/);
  assert.match(fn, /SUPABASE_SECRET_KEY/);
  assert.match(fn, /request\.method === 'OPTIONS'/);
  assert.match(fn, /reauthentication_not_fresh/);
  assert.match(fn, /reauthentication_expired/);
  const deleteIdx = fn.indexOf('deleteUser(');
  const auditIdx = fn.indexOf("from('audit_log').insert");
  assert.ok(deleteIdx > 0 && auditIdx > deleteIdx, 'audit_log must be written after deleteUser succeeds');
});

test('T8 & T15 & T17: save_sadhana_entry idempotency runs before version check, returns conflict payload, enforces required fields, and exposes lock status & streak', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const fn = await readFile(saveEntryPath, 'utf8');

  const idempotentIdx = sql.indexOf('v_card.entry = p_entry and v_card.is_complete = v_complete');
  const versionIdx = sql.indexOf('p_client_version is null or p_client_version <> v_card.client_version');
  assert.ok(idempotentIdx > 0 && versionIdx > idempotentIdx, 'idempotency check must precede version check');
  assert.match(sql, /'server_version', v_card\.client_version/);
  assert.match(sql, /'server_entry', v_card\.entry/);
  assert.match(sql, /'server_is_complete', v_card\.is_complete/);
  assert.match(sql, /'server_score', v_card\.score/);
  assert.match(sql, /required_fields_missing/);
  assert.match(sql, /jsonb_typeof\(p_rules->'required_fields'\) <> 'array'/i);
  assert.match(sql, /create or replace function public\.get_card_lock_status/i);
  assert.match(sql, /create or replace function public\.get_my_streak/i);

  assert.match(fn, /request\.method === 'OPTIONS'/);
  assert.match(fn, /typeof body\.markComplete !== 'boolean'/);
  assert.match(fn, /lockedReason/);
  assert.match(fn, /state === 'conflict'/);
  assert.match(fn, /status = 200|409/);
});

test('T10 & T12 & T13 & T14 & T16: safe account linking, IST age checks, birth_date recheck trigger, profiles constraints, move closing, and monotonic last_entry_date', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /profiles alter column birth_date drop not null/i);
  assert.match(sql, /\(status <> 'active' or joined_on is not null\) and \(status <> 'pending' or joined_on is null\)/i);
  assert.match(sql, /for update/i);
  assert.match(sql, /if length\(v_raw_name\) < 2 then/i);
  assert.match(sql, /profiles_normalize_fields/i);
  assert.match(sql, /invitations_normalize_email/i);
  assert.match(sql, /profiles_monotonic_last_entry_date/i);
  assert.match(sql, /last_entry_date_cannot_move_backwards/);
  assert.match(sql, /profiles_recheck_birth_date/i);
  assert.match(sql, /birth_date_recheck_pending/);
  assert.match(sql, /on conflict \(user_id, kind, version\) do update/i);
  assert.match(sql, /target_not_found/);
  assert.match(sql, /update public\.devotee_assignments[\s\S]*set to_date = v_from_date - 1/i);
  assert.match(sql, /devotee_assignments a where a\.user_id = auth\.uid\(\) and a\.batch_id = score_rules\.batch_id/i);
});

test('T11: in_charge cannot post to batches/all-center, channel/post/syllabus/audit scoping enforced, and syllabus RPCs defined', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const push = await readFile(sendPushPath, 'utf8');

  assert.match(sql, /p_center_id is distinct from v_actor_center\s+or p_batch_id is not null/i);
  assert.match(sql, /create or replace function private\.can_read_channel/i);
  assert.match(sql, /publish_at <= now\(\)/i);
  assert.match(sql, /create policy active_syllabus_select[\s\S]*syllabus_items\.center_id/i);
  assert.match(sql, /create policy staff_audit_select[\s\S]*s\.role = 'admin'[\s\S]*s\.role = 'in_charge'/i);
  assert.match(sql, /create or replace function public\.admin_upsert_syllabus_item/i);
  assert.match(sql, /create or replace function public\.admin_delete_syllabus_item/i);
  assert.match(sql, /create or replace function public\.mark_syllabus_progress/i);

  assert.match(push, /select\('center_id,batch_id'\)/);
  assert.match(push, /channel\.data\.batch_id !== null/);
});
