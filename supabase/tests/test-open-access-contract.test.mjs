import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration08Path = new URL('../migrations/202612300008_test_open_access.sql', import.meta.url);
const migration11Path = new URL('../migrations/202612300011_release1_phase1_phase2.sql', import.meta.url);
const seedPath = new URL('../seed.sql', import.meta.url);
const hooksPath = new URL('../../apps/mobile/src/data/hooks.ts', import.meta.url);

test('Release 1 Defect 1: open_test_access path is completely removed and invitation-only linkage is enforced', async () => {
  // Prior migration 0008 stays untouched for history, while forward migration 0011 removes open_test_access.
  const oldSql = await readFile(migration08Path, 'utf8');
  assert.match(oldSql, /open_test_access/i);

  const sql = await readFile(migration11Path, 'utf8');
  assert.match(sql, /delete from public\.app_config where key = 'open_test_access'/i);
  assert.doesNotMatch(sql, /test_open_access_auto_activate/i);

  const linkIdx = sql.indexOf('create or replace function public.link_verified_account');
  assert.ok(linkIdx > -1);
  const linkBody = sql.slice(linkIdx, sql.indexOf('$$;', linkIdx));
  assert.doesNotMatch(linkBody, /open_test_access/i);
  assert.doesNotMatch(linkBody, /insert into public\.staff_members/i);
  assert.match(linkBody, /if not found then\s*return false;/i);

  const seed = await readFile(seedPath, 'utf8');
  assert.doesNotMatch(seed, /open_test_access/i);
});

test('mobile refresh links a verified account before reading its profile', async () => {
  const hooks = await readFile(hooksPath, 'utf8');
  assert.match(hooks, /client\.rpc\('link_verified_account', \{ p_user_id: userId \}\)/i);
  assert.ok(hooks.indexOf("client.rpc('link_verified_account'") < hooks.indexOf("client.rpc('record_app_open')"));
});
