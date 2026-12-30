import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('staff actions contain the required fail-closed controls', async () => {
  const sql = await readFile(new URL('../migrations/202612290003_staff_actions.sql', import.meta.url), 'utf8');
  for (const text of ['staff_aal2_required', 'cross_center_denied', 'cannot_suspend_self', 'guardian_required', 'audit_log_append_only', 'invite_scope_denied']) assert.match(sql, new RegExp(text));
  assert.match(sql, /grant execute on function public\.staff_actions/);
});
