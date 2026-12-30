#!/usr/bin/env node
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAGIC = Buffer.from('SADHANA_BK_V1', 'ascii');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;

function deriveKey(secret, salt) {
  if (!secret || secret.length < 16) {
    throw new Error('BACKUP_ENCRYPTION_KEY must be at least 16 characters.');
  }
  return scryptSync(secret, salt, 32);
}

export function encryptBackupBuffer(plaintext, secret) {
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = deriveKey(secret, salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, salt, iv, tag, ciphertext]);
}

export function decryptBackupBuffer(payload, secret) {
  const headerLen = MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;
  if (payload.length < headerLen || !payload.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Invalid encrypted backup header.');
  }
  let offset = MAGIC.length;
  const salt = payload.subarray(offset, offset + SALT_LEN);
  offset += SALT_LEN;
  const iv = payload.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const tag = payload.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const ciphertext = payload.subarray(offset);

  const key = deriveKey(secret, salt);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function runBackup() {
  const dbUrl = process.env.SUPABASE_DB_URL ?? '';
  const encKey = process.env.BACKUP_ENCRYPTION_KEY ?? '';
  if (!dbUrl || !encKey) {
    console.error('BLOCKED: set SUPABASE_DB_URL and BACKUP_ENCRYPTION_KEY in environment (outside GitHub repo).');
    process.exit(2);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = process.env.BACKUP_OUT_PATH ?? path.resolve('.temp', 'backups', `sadhana-backup-${stamp}.sql.enc`);
  mkdirSync(path.dirname(outPath), { recursive: true });

  const dump = spawnSync(
    'pg_dump',
    [
      dbUrl,
      '--format=plain',
      '--no-owner',
      '--no-privileges',
      '--schema=public',
      '--schema=auth',
      '--clean',
      '--if-exists',
    ],
    { encoding: null, maxBuffer: 256 * 1024 * 1024 },
  );

  if (dump.error) {
    console.error(`BLOCKED: pg_dump failed to start (${dump.error.message}). Install PostgreSQL client tools.`);
    process.exit(2);
  }
  if (dump.status !== 0) {
    console.error(`pg_dump exited with code ${dump.status}: ${dump.stderr?.toString('utf8') ?? ''}`);
    process.exit(1);
  }

  const encrypted = encryptBackupBuffer(dump.stdout, encKey);
  writeFileSync(outPath, encrypted);
  console.log(`Encrypted backup written to ${outPath} (${encrypted.length} bytes, AES-256-GCM)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runBackup();
}
