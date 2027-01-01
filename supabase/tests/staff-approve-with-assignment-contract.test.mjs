import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/202701010001_staff_approve_with_assignment.sql', import.meta.url);
const createAccountPath = new URL('../functions/create-account/index.ts', import.meta.url);

test('202701010001 migration allows staff_actions approve with center_id/batch_id while enforcing security rules', async () => {
  const sql = await readFile(migrationPath, 'utf8');

  assert.match(sql, /create or replace function public\.staff_actions\(/i);
  assert.match(sql, /p_action = 'approve'/);
  assert.match(sql, /v_payload->>'center_id'/);
  assert.match(sql, /v_payload->>'batch_id'/);

  // Validates batch belongs to center
  assert.match(sql, /from public\.batches b where b\.id = v_batch and b\.center_id = v_center/);
  assert.match(sql, /batch_center_mismatch/);

  // Enforces in_charge own-center scope (never cross-center)
  assert.match(sql, /v_role = 'in_charge'/);
  assert.match(sql, /v_center is distinct from v_actor_center/);
  assert.match(sql, /cross_center_denied/);

  // Enforces birth_date and T13 guardian confirmation
  assert.match(sql, /birth_date_required/);
  assert.match(sql, /is_minor_ist\(v_target\.birth_date\)/);
  assert.match(sql, /guardian_confirmation_required/);

  // Updates profiles and inserts devotee_assignments atomically
  assert.match(sql, /update public\.profiles\s+set center_id = v_center,\s+batch_id = v_batch,\s+status = 'active'/i);
  assert.match(sql, /insert into public\.devotee_assignments\(user_id, from_date, center_id, batch_id\)/i);
  assert.match(sql, /private\.refresh_center_stats_internal\(v_cur_week, v_center\)/i);
});

test('create-account edge function activates pending unassigned accounts while blocking active/suspended and unconfirmed minors', async () => {
  const src = await readFile(createAccountPath, 'utf8');

  assert.match(src, /\.select\('user_id,status,center_id,birth_date,joined_on'\)/);
  assert.match(src, /existing\.status !== 'pending' \|\| existing\.center_id !== null/);
  assert.match(src, /isMinorOnDate\(existing\.birth_date, today\)/);
  assert.match(src, /Guardian confirmation is required before activating an under-18 account/);
  assert.match(src, /activatedExisting:\s*true/);
  assert.match(src, /status:\s*'active'/);
  assert.match(src, /from\('devotee_assignments'\)\.insert/);
});
