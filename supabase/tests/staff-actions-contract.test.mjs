import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('staff actions are function-only and enforce the security invariants', async () => {
  const sql = await readFile(new URL('../migrations/202612290003_staff_actions.sql', import.meta.url), 'utf8');
  for (const fn of ['staff_invite', 'staff_approve', 'staff_confirm_guardian', 'staff_suspend', 'staff_set_access_until', 'staff_move_assignment', 'staff_unlock_date']) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}`));
    assert.match(sql, new RegExp(`${fn}\\([\\s\\S]*?security definer`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}`));
  }
  assert.match(sql, /pending AND has no center|status <> 'pending'|v_profile\.status <> 'pending'/i);
  assert.match(sql, /guardian_confirmation_required/);
  assert.match(sql, /cannot_suspend_self/);
  assert.match(sql, /audit_log_append_only/);
  assert.match(sql, /auth_user_verified_link/);
});
