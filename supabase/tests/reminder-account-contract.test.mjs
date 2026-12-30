import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('reminders use the specified slots and never log personal push content', async () => {
  const sql = await readFile(new URL('../migrations/202612290005_reminder_hardening.sql', import.meta.url), 'utf8');
  const fn = await readFile(new URL('../functions/send-reminders/index.ts', import.meta.url), 'utf8');
  assert.match(sql, /13:30/);
  assert.match(sql, /15:30/);
  assert.match(sql, /17:00/);
  assert.match(sql, /push_runs_idempotency_uq/);
  assert.match(fn, /Your daily card is waiting/);
  assert.doesNotMatch(fn, /full_name|score|percentage/);
  assert.match(fn, /x-cron-secret/);
});

test('verified account linking is restricted to pending accounts without a center', async () => {
  const sql = await readFile(new URL('../migrations/202612290006_account_linking_activity.sql', import.meta.url), 'utf8');
  assert.match(sql, /email_confirmed_at/);
  assert.match(sql, /v_profile\.status <> 'pending'/);
  assert.match(sql, /v_profile\.center_id is not null/);
  assert.match(sql, /auth_user_verified_link/);
  assert.match(sql, /guardian_staff_only/);
});
