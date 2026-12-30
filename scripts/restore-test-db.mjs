#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { decryptBackupBuffer } from './backup-db.mjs';

export function assertSafeTestRestoreTarget(dbUrl, liveRef = process.env.SUPABASE_PROJECT_REF_LIVE ?? '') {
  if (!dbUrl) {
    throw new Error('SUPABASE_TEST_DB_URL is required.');
  }
  if (process.env.ALLOW_RESTORE_INTO_TEST !== '1') {
    throw new Error('Set ALLOW_RESTORE_INTO_TEST=1 to confirm restoring into TEST/local database only.');
  }
  if (liveRef && dbUrl.includes(liveRef)) {
    throw new Error('REFUSED: restore target matches SUPABASE_PROJECT_REF_LIVE. Never restore into LIVE.');
  }
}

function runPsql(dbUrl, sqlInput) {
  const result = spawnSync(
    'psql',
    [dbUrl, '--set', 'ON_ERROR_STOP=1', '--tuples-only', '--no-align'],
    { input: sqlInput, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  if (result.error) {
    throw new Error(`BLOCKED: psql failed to start (${result.error.message}). Install PostgreSQL client tools.`);
  }
  if (result.status !== 0) {
    throw new Error(`psql exited with code ${result.status}: ${result.stderr}`);
  }
  return result.stdout.trim();
}

function main() {
  const dbUrl = process.env.SUPABASE_TEST_DB_URL ?? '';
  const encKey = process.env.BACKUP_ENCRYPTION_KEY ?? '';
  const backupFile = process.env.BACKUP_FILE_PATH ?? '';
  const restoredEmail = (process.env.VERIFY_RESTORED_EMAIL ?? '').trim().toLowerCase();
  const deletedEmail = (process.env.VERIFY_DELETED_EMAIL ?? '').trim().toLowerCase();

  if (!dbUrl || !encKey || !backupFile) {
    console.error('BLOCKED: set SUPABASE_TEST_DB_URL, BACKUP_ENCRYPTION_KEY, BACKUP_FILE_PATH, and ALLOW_RESTORE_INTO_TEST=1.');
    process.exit(2);
  }

  assertSafeTestRestoreTarget(dbUrl);

  const encrypted = readFileSync(backupFile);
  const sqlBytes = decryptBackupBuffer(encrypted, encKey);
  runPsql(dbUrl, sqlBytes.toString('utf8'));

  const userCount = Number(runPsql(dbUrl, 'select count(*) from auth.users;'));
  const profileCount = Number(runPsql(dbUrl, 'select count(*) from public.profiles;'));
  if (!Number.isFinite(userCount) || userCount < 1 || profileCount < 1) {
    throw new Error(`Restore verification failed: auth.users=${userCount}, public.profiles=${profileCount}`);
  }

  if (restoredEmail) {
    const safeEmail = restoredEmail.replaceAll("'", "''");
    const existsCount = Number(runPsql(dbUrl, `select count(*) from auth.users where lower(email) = '${safeEmail}';`));
    if (existsCount !== 1) {
      throw new Error(`Expected restored user ${restoredEmail} to exist in auth.users, found ${existsCount}`);
    }
  }

  if (deletedEmail) {
    const safeDeleted = deletedEmail.replaceAll("'", "''");
    const deletedCount = Number(runPsql(dbUrl, `select count(*) from auth.users where lower(email) = '${safeDeleted}';`));
    if (deletedCount !== 0) {
      throw new Error(`Deleted user ${deletedEmail} unexpectedly reappeared after restore (count=${deletedCount})`);
    }
  }

  console.log(`Restore drill verified: auth.users=${userCount}, public.profiles=${profileCount}; deleted user stayed deleted.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(message);
    process.exit(message.startsWith('BLOCKED:') ? 2 : 1);
  }
}
