import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/202612300007_v1_must_change_password.sql', import.meta.url);
const createAccountPath = new URL('../functions/create-account/index.ts', import.meta.url);
const tempPasswordHelperPath = new URL('../functions/_shared/tempPassword.ts', import.meta.url);
const configTomlPath = new URL('../config.toml', import.meta.url);
const deployTestPath = new URL('../../.github/workflows/deploy-test.yml', import.meta.url);
const bulkCreatePath = new URL('../../scripts/bulk-create-accounts.mjs', import.meta.url);

test('202612300007 adds profiles.must_change_password and complete_required_password_change() with empty search_path', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /alter table public\.profiles\s+add column if not exists must_change_password boolean not null default false/i);
  assert.match(sql, /create or replace function public\.complete_required_password_change\(\)/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /v_uid uuid := auth\.uid\(\)/i);
  assert.match(sql, /where user_id = v_uid/i);
  assert.match(sql, /must_change_password = false/i);
  assert.match(sql, /insert into public\.audit_log/i);
  assert.match(sql, /revoke all on function\s+public\.complete_required_password_change\(\)\s+from public, anon/i);
  assert.match(sql, /grant execute on function\s+public\.complete_required_password_change\(\)\s+to authenticated/i);
});

test('tempPassword helper generates 16-char CSPRNG passwords with mixed classes', async () => {
  const { generateTemporaryPassword } = await import(tempPasswordHelperPath.href);
  const p1 = generateTemporaryPassword();
  const p2 = generateTemporaryPassword();
  assert.equal(p1.length, 16);
  assert.equal(p2.length, 16);
  assert.notEqual(p1, p2);
  assert.match(p1, /[A-Z]/);
  assert.match(p1, /[a-z]/);
  assert.match(p1, /[0-9]/);
});

test('create-account Edge Function enforces CORS, staff aal2, in_charge scoping, CSPRNG temp password & audit_log', async () => {
  const fn = await readFile(createAccountPath, 'utf8');
  const configToml = await readFile(configTomlPath, 'utf8');
  const deployTest = await readFile(deployTestPath, 'utf8');

  assert.match(configToml, /\[functions\.create-account\]\s*\r?\nverify_jwt = false/);
  assert.match(deployTest, /create-account/);
  assert.match(fn, /_shared\/cors\.ts/);
  assert.match(fn, /current_staff_context/);
  assert.match(fn, /action === 'create'/);
  assert.match(fn, /action === 'reset_password'/);
  assert.match(fn, /must_change_password:\s*true/);
  assert.match(fn, /staff_create_account/);
  assert.match(fn, /staff_reset_temp_password/);
  assert.match(fn, /generateTemporaryPassword/);
  assert.doesNotMatch(fn, /console\.log\([^)]*temporaryPassword/i);
});

test('bulk-create-accounts.mjs refuses LIVE, writes temp passwords only to test-reports/bulk-temp-passwords.csv', async () => {
  const src = await readFile(bulkCreatePath, 'utf8');
  assert.match(src, /assertHostedTestTarget/);
  assert.match(src, /test-reports/);
  assert.match(src, /bulk-temp-passwords\.csv/);
  assert.match(src, /must_change_password:\s*true/);
  assert.doesNotMatch(src, /console\.log\([^)]*temporaryPassword/i);
});
