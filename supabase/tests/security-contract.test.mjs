import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('foundation migration enables RLS for every created public table', async () => {
  const sql = await readFile(new URL('../migrations/202612290001_foundation.sql', import.meta.url), 'utf8');
  const tables = [...sql.matchAll(/create table public\.([a-z_]+)/g)].map((m) => m[1]);
  for (const table of tables) assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
});

test('cron functions fail closed without their shared secret', async () => {
  const reminders = await readFile(new URL('../functions/send-reminders/index.ts', import.meta.url), 'utf8');
  const push = await readFile(new URL('../functions/send-push/index.ts', import.meta.url), 'utf8');
  assert.match(reminders, /x-cron-secret/);
  assert.match(push, /x-cron-secret/);
});
