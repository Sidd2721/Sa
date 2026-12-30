import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('account deletion is caller-bound and re-authentication gated', async () => {
  const sql = await readFile(new URL('../migrations/202612290007_account_deletion.sql', import.meta.url), 'utf8');
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /reauthentication_required/);
  assert.match(sql, /delete from auth\.users where id = v_user_id/i);
  assert.doesNotMatch(sql, /p_user_id/);
  assert.match(sql, /grant execute on function public\.delete_my_account\(\) to authenticated/);
});
