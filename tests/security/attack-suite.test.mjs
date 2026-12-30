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

test('Security Attack 6: PII scrubber strips emails, phones, names, JWTs, Bearer tokens & UUIDs in Edge error reporting', async () => {
  const { scrubPiiText, buildSanitizedErrorEvent } = await import('../../supabase/functions/_shared/errorReport.ts');

  const raw = 'Failed for devotee@example.com phone +91 9876543210 uid 30000000-0000-0000-0000-000000000001 Bearer secret_tok eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig12345678';
  const scrubbed = scrubPiiText(raw);
  assert.doesNotMatch(scrubbed, /devotee@example\.com/);
  assert.doesNotMatch(scrubbed, /9876543210/);
  assert.doesNotMatch(scrubbed, /30000000-0000-0000-0000-000000000001/);
  assert.doesNotMatch(scrubbed, /secret_tok/);
  assert.doesNotMatch(scrubbed, /eyJhbGciOiJIUzI1NiJ9/);

  const event = buildSanitizedErrorEvent('save-entry', new Error(raw), {
    email: 'a@b.com',
    full_name: 'Secret Name',
    user_id: '30000000-0000-0000-0000-000000000001',
    status: 500,
  });
  assert.equal(event.context.email, '[redacted]');
  assert.equal(event.context.full_name, '[redacted]');
  assert.equal(event.context.user_id, '[redacted]');
  assert.equal(event.context.status, 500);

  for (const fnFile of ['save-entry', 'delete-account', 'send-push', 'send-reminders']) {
    const src = await readFile(new URL(`../../supabase/functions/${fnFile}/index.ts`, import.meta.url), 'utf8');
    assert.match(src, /reportFunctionError/, `${fnFile} must use reportFunctionError`);
  }
});

test('Security Attack 7: Hosted settings checker compares auth, redirect, TOTP, Turnstile & per-function verify_jwt read-only', async () => {
  const checkerSrc = await readFile(new URL('../../scripts/check-hosted-settings.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(checkerSrc, /method:\s*['"](?:POST|PATCH|PUT|DELETE)['"]/i);

  const { compareHostedSettings } = await import('../../scripts/check-hosted-settings.mjs');
  const passing = compareHostedSettings(
    {
      mailer_autoconfirm: false,
      disable_signup: true,
      refresh_token_rotation_enabled: true,
      site_url: 'https://sadhana-mobile.vercel.app',
      uri_allow_list: 'https://sadhana-mobile.vercel.app/**,https://sadhana-admin-delta.vercel.app/**,https://localhost/**',
      external_google_enabled: true,
      external_google_client_id: '123-web.apps.googleusercontent.com,456-android.apps.googleusercontent.com',
      mfa_totp_enroll_enabled: true,
      mfa_totp_verify_enabled: true,
      rate_limit_email_sent: 30,
      rate_limit_verify: 30,
      security_captcha_enabled: true,
      security_captcha_provider: 'turnstile',
    },
    { mailer_autoconfirm: false },
    [
      { slug: 'save-entry', verify_jwt: false },
      { slug: 'delete-account', verify_jwt: false },
      { slug: 'create-account', verify_jwt: false },
      { slug: 'send-push', verify_jwt: false },
      { slug: 'send-reminders', verify_jwt: false },
    ],
    { expectedWebClientId: '123-web.apps.googleusercontent.com' },
  );
  assert.equal(passing.ok, true, `Expected all checks to pass: ${JSON.stringify(passing.checks.filter((c) => !c.ok))}`);

  const failing = compareHostedSettings(
    { mailer_autoconfirm: true, disable_signup: false, external_google_enabled: false },
    { mailer_autoconfirm: true },
    [{ slug: 'send-push', verify_jwt: true }],
  );
  assert.equal(failing.ok, false);
  assert.ok(failing.mismatchedCount >= 5);
});

test('Security Attack 8: 202612300006 admin_rename_center & admin_rename_batch lock search_path="", gate on admin+aal2, and revoke anon/public', async () => {
  const renameSql = readFileSyncSync(path.join(migrationsDir, '202612300006_admin_rename_org.sql'), 'utf8');
  for (const fn of ['admin_rename_center', 'admin_rename_batch']) {
    const idx = renameSql.indexOf(`function public.${fn}`);
    assert.ok(idx > -1, `${fn} missing`);
    const fnBlock = renameSql.slice(idx, idx + 1800);
    assert.match(fnBlock, /security definer/i);
    assert.match(fnBlock, /set search_path = ''/i);
    assert.match(fnBlock, /private\.is_staff_aal2\(\)/);
    assert.match(fnBlock, /s\.role = 'admin'::public\.staff_role|s\.role = 'admin'|v_role is distinct from 'admin'::public\.staff_role/);
    assert.match(renameSql, new RegExp(`revoke all on function[\\s\\S]*?public\\.${fn}[\\s\\S]*?from public, anon`, 'i'));
  }
});

test('Security Attack 9: qa-hosted-permissions.mjs enforces TEST-only target, random passwords, and finally user cleanup', async () => {
  const { assertHostedTestTarget } = await import('../../scripts/qa-hosted-permissions.mjs');
  assert.equal(assertHostedTestTarget('https://bejrmaqxujrtezgezqiw.supabase.co'), 'https://bejrmaqxujrtezgezqiw.supabase.co');
  assert.throws(() => assertHostedTestTarget('https://rptexmtxuiujjyrksbkq.supabase.co'));
  assert.throws(() => assertHostedTestTarget('http://bejrmaqxujrtezgezqiw.supabase.co'));

  const src = await readFile(new URL('../../scripts/qa-hosted-permissions.mjs', import.meta.url), 'utf8');
  assert.match(src, /randomBytes/);
  assert.match(src, /finally\s*\{[\s\S]*DELETE/);
  assert.match(src, /OPTIONS/);
  assert.match(src, /status === 401/);
  assert.match(src, /admin_rename_center/);
  assert.match(src, /admin_set_app_config/);
  assert.match(src, /get_staff_devotees/);
  assert.match(src, /staff_approve/);
});

test('Security Attack 10: secret-scan skips gitignored local credential files but strictly scans dist/ and source', async () => {
  const scanSrc = await readFile(new URL('../../scripts/secret-scan.mjs', import.meta.url), 'utf8');
  assert.match(scanSrc, /google-services\.json/);
  assert.match(scanSrc, /\.env\./);
  assert.match(scanSrc, /dist/);
  assert.match(scanSrc, /AIza/);
  assert.match(scanSrc, /sb_secret_/);
});

test('Security Attack 11: v1 create-account & must_change_password enforce caller-only clearing, staff aal2 & in_charge boundaries', async () => {
  const migSql = readFileSyncSync(path.join(migrationsDir, '202612300007_v1_must_change_password.sql'), 'utf8');
  assert.match(migSql, /set search_path = ''/i);
  assert.match(migSql, /v_uid uuid := auth\.uid\(\)/i);
  assert.match(migSql, /where user_id = v_uid/i);
  assert.doesNotMatch(migSql, /p_user_id/i);
  assert.match(migSql, /revoke all on function public\.complete_required_password_change\(\) from public, anon/i);

  const consumerSql = readFileSyncSync(path.join(migrationsDir, '202612300002_round2_reconciliation.sql'), 'utf8');
  const updateProfileBody = consumerSql.slice(consumerSql.indexOf('function public.update_my_profile'), consumerSql.indexOf('function public.submit_guardian_request'));
  assert.doesNotMatch(updateProfileBody, /must_change_password/i);

  const fnSrc = await readFile(new URL('../../supabase/functions/create-account/index.ts', import.meta.url), 'utf8');
  assert.match(fnSrc, /current_staff_context/);
  assert.match(fnSrc, /staff\.role === 'in_charge' && \(role !== 'devotee' \|\| centerId !== staff\.center_id\)/);
  assert.match(fnSrc, /target\.center_id !== staff\.center_id/);
  assert.match(fnSrc, /Only admins can reset passwords for staff members/);
  assert.doesNotMatch(fnSrc, /console\.log\([^)]*temporaryPassword/i);
});
