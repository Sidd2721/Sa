import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/202612300008_test_open_access.sql', import.meta.url);
const seedPath = new URL('../seed.sql', import.meta.url);
const hooksPath = new URL('../../apps/mobile/src/data/hooks.ts', import.meta.url);

test('TEST open access is server-controlled and never grants staff access', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /open_test_access/i);
  assert.match(sql, /not v_open_test_access then\s*return false/i);
  assert.match(sql, /from public\.centers c\s+join public\.batches b/i);
  assert.match(sql, /where not b\.exclude_from_averages/i);
  assert.match(sql, /status = 'active'/i);
  assert.match(sql, /insert into public\.devotee_assignments/i);
  assert.match(sql, /test_open_access_auto_activate/i);
  assert.doesNotMatch(sql, /insert into public\.staff_members/i);
});

test('hosted TEST seed enables open access explicitly', async () => {
  const seed = await readFile(seedPath, 'utf8');
  assert.match(seed, /\('open_test_access', 'true'::jsonb\)/i);
});

test('mobile refresh links a verified account before reading its profile', async () => {
  const hooks = await readFile(hooksPath, 'utf8');
  assert.match(hooks, /client\.rpc\('link_verified_account', \{ p_user_id: userId \}\)/i);
  assert.ok(hooks.indexOf("client.rpc('link_verified_account'") < hooks.indexOf("client.rpc('record_app_open')"));
});
