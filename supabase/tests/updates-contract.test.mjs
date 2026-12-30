import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('updates use overlap and function-only writes', async () => {
  const sql = await readFile(new URL('../migrations/202612290004_updates_functions.sql', import.meta.url), 'utf8');
  assert.match(sql, /interval '60 seconds'/);
  for (const fn of ['acknowledge_post', 'mark_channel_read', 'register_device']) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}`));
  }
  assert.match(sql, /revoke all on function/);
});
