import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('staff_members policy uses a definer helper instead of recursively querying itself', async () => {
  const sql = await readFile(new URL('../migrations/202612300004_final_audit_fixes.sql', import.meta.url), 'utf8');
  assert.match(sql, /create or replace function private\.is_staff_admin/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /drop policy if exists staff_members_self_or_admin/i);
  assert.match(sql, /using \(user_id = auth\.uid\(\) or private\.is_staff_admin\(\)\)/i);
});
