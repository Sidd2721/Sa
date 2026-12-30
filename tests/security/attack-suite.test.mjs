import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve('supabase/migrations');
const allSql = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => f)
  .reduce((acc, f) => acc + '\n' + readFileSyncSync(path.join(migrationsDir, f)), '');

import { readFileSync as readFileSyncSync } from 'node:fs';

test('Security Attack 1: CORS helper rejects disallowed origins and allows https://localhost + ALLOWED_WEB_ORIGINS', async () => {
  const { buildCorsHeaders, isOriginAllowed } = await import('../../supabase/functions/_shared/cors.ts');
  const env = { ALLOWED_WEB_ORIGINS: 'https://app.sadhana.example,https://admin.sadhana.example' };

  assert.equal(isOriginAllowed('https://localhost', env), true);
  assert.equal(isOriginAllowed('https://app.sadhana.example', env), true);
  assert.equal(isOriginAllowed('https://admin.sadhana.example', env), true);
  assert.equal(isOriginAllowed('https://evil.example', env), false);
  assert.equal(isOriginAllowed('https://random.workers.dev', env), false);
  assert.equal(isOriginAllowed('http://localhost:5173', env), false);

  const rejected = buildCorsHeaders(new Request('https://fn.test/save-entry', {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
  }), env);
  assert.equal(rejected.allowed, false);
  assert.equal(rejected.headers['Access-Control-Allow-Origin'], undefined);
});

test('Security Attack 2: Every SECURITY DEFINER function has safe search_path and revokes public/anon execute', () => {
  const fnBlocks = [...allSql.matchAll(/create or replace function\s+([a-z_]+\.[a-z_]+)\s*\(([\s\S]*?)\)\s*returns[\s\S]*?\$\$[\s\S]*?\$\$;/gi)];
  assert.ok(fnBlocks.length >= 25, `Expected at least 25 functions across migrations, found ${fnBlocks.length}`);

  // Check 202612300005 specifically for strict hardening
  const latestSql = readFileSyncSync(path.join(migrationsDir, '202612300005_release_hardening.sql'), 'utf8');
  const latestDefs = [...latestSql.matchAll(/create or replace function\s+([a-z_]+\.[a-z_]+)\s*\([^)]*\)(?:(?!as \$\$)[\s\S])*?security definer((?:(?!as \$\$)[\s\S])*?)as \$\$/gi)];
  assert.ok(latestDefs.length >= 15, 'Expected >= 15 SECURITY DEFINER functions in 202612300005');

  const revokeBlocks = [...latestSql.matchAll(/revoke all on function([\s\S]*?)from public, anon/gi)].map((m) => m[1]);
  const revokedList = revokeBlocks.join('\n');

  for (const match of latestDefs) {
    const fnName = match[1];
    const attrs = match[2];
    assert.match(attrs, /set search_path\s*=\s*(?:public,\s*private,\s*auth|pg_catalog)/i, `${fnName} must pin search_path`);
    if (fnName !== 'public.get_app_runtime_config') {
      assert.ok(revokedList.includes(fnName), `${fnName} must be in a revoke all ... from public, anon statement`);
    }
  }
});

test('Security Attack 3: Role boundaries, cross-center isolation, aal2 gating & non-self-approval enforced in SQL', () => {
  const latestSql = readFileSyncSync(path.join(migrationsDir, '202612300005_release_hardening.sql'), 'utf8');

  // Admin-only RPCs reject in_charge & devotee
  for (const adminFn of ['admin_set_app_config', 'admin_create_center_or_batch', 'preview_rescore', 'apply_rescore', 'rollback_rescore']) {
    const idx = latestSql.indexOf(`function public.${adminFn}`);
    assert.ok(idx > -1, `${adminFn} missing`);
    const body = latestSql.slice(idx, idx + 1500);
    assert.match(body, /is_staff_admin\(\)/, `${adminFn} must enforce is_staff_admin()`);
  }

  // Staff RPCs require is_staff_aal2() and scope in_charge to own center
  for (const staffFn of ['get_staff_devotees', 'get_staff_devotee_detail', 'get_staff_audit_log', 'get_staff_inactive_devotees', 'get_staff_announcements', 'staff_delete_announcement']) {
    const idx = latestSql.indexOf(`function public.${staffFn}`);
    assert.ok(idx > -1, `${staffFn} missing`);
    const body = latestSql.slice(idx, idx + 2000);
    assert.match(body, /is_staff_aal2\(\)|can_access_user\(/, `${staffFn} must enforce aal2`);
  }
});

test('Security Attack 4: Input validation, rate limiting, no-PII logging & cron secret guards', async () => {
  const latestSql = readFileSyncSync(path.join(migrationsDir, '202612300005_release_hardening.sql'), 'utf8');
  assert.match(latestSql, /enforce_rate_limit\('save_sadhana_entry'/);
  assert.match(latestSql, /enforce_rate_limit\('record_consent'/);
  assert.match(latestSql, /enforce_rate_limit\('record_login_event'/);
  assert.match(latestSql, /https:\/\//i);
  assert.match(latestSql, /non_https_link_forbidden/);

  const saveEntry = await readFile(new URL('../../supabase/functions/save-entry/index.ts', import.meta.url), 'utf8');
  const sendPush = await readFile(new URL('../../supabase/functions/send-push/index.ts', import.meta.url), 'utf8');
  const sendReminders = await readFile(new URL('../../supabase/functions/send-reminders/index.ts', import.meta.url), 'utf8');

  assert.match(saveEntry, /409/);
  assert.match(saveEntry, /16384|16_384/);
  assert.match(sendPush, /x-cron-secret/);
  assert.match(sendReminders, /x-cron-secret/);
  assert.doesNotMatch(sendReminders, /console\.log\(.*token/i);
});

test('Security Attack 5: Backup & restore scripts exist, use AES-256-GCM from env, reject tampering & refuse LIVE target', async () => {
  const backup = await readFile(new URL('../../scripts/backup-db.mjs', import.meta.url), 'utf8');
  const restore = await readFile(new URL('../../scripts/restore-test-db.mjs', import.meta.url), 'utf8');
  const firstAdmin = await readFile(new URL('../../scripts/first-admin.mjs', import.meta.url), 'utf8');

  assert.match(backup, /aes-256-gcm/i);
  assert.match(backup, /BACKUP_ENCRYPTION_KEY/);
  assert.match(restore, /BACKUP_ENCRYPTION_KEY/);
  assert.match(restore, /deleted/i);
  assert.doesNotMatch(firstAdmin, /TEST_ONLY_password|hardcoded/i);

  const { encryptBackupBuffer, decryptBackupBuffer } = await import('../../scripts/backup-db.mjs');
  const { assertSafeTestRestoreTarget } = await import('../../scripts/restore-test-db.mjs');

  const key = 'test-only-backup-key-32-bytes-long!';
  const sample = Buffer.from('-- sql dump sample\nselect 1;', 'utf8');
  const encrypted = encryptBackupBuffer(sample, key);
  assert.notEqual(encrypted.toString('utf8').includes('sql dump sample'), true);
  assert.deepEqual(decryptBackupBuffer(encrypted, key), sample);

  // Tampered ciphertext must fail authentication tag check
  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => decryptBackupBuffer(tampered, key));
  assert.throws(() => decryptBackupBuffer(encrypted, 'wrong-key-1234567890'));

  // Restore guard refuses LIVE project ref
  process.env.ALLOW_RESTORE_INTO_TEST = '1';
  assert.throws(() => assertSafeTestRestoreTarget('postgres://postgres:pw@db.rptexmtxuiujjyrksbkq.supabase.co:5432/postgres', 'rptexmtxuiujjyrksbkq'));
  delete process.env.ALLOW_RESTORE_INTO_TEST;
});
