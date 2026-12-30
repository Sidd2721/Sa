import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('consumer write RPCs are caller-bound and do not accept protected fields', async () => {
  const sql = await readFile(new URL('../migrations/202612300001_consumer_writes.sql', import.meta.url), 'utf8');
  assert.match(sql, /create or replace function public\.update_my_profile/i);
  assert.match(sql, /auth\.uid\(\)/i);
  assert.match(sql, /set full_name = trim\(p_full_name\)/i);
  assert.match(sql, /p_phone_sharing_consent/i);
  assert.doesNotMatch(sql, /p_status|p_center_id|p_batch_id|p_role|p_joined_on/);
  assert.match(sql, /revoke all on function public\.update_my_profile/i);
  assert.match(sql, /grant execute on function public\.update_my_profile.*authenticated/i);
});

test('guardian request is self-submitted but confirmation remains staff-owned', async () => {
  const sql = await readFile(new URL('../migrations/202612300001_consumer_writes.sql', import.meta.url), 'utf8');
  assert.match(sql, /create or replace function public\.submit_guardian_request/i);
  assert.match(sql, /date_part\('year', age\(\(now\(\) at time zone 'Asia\/Kolkata'\)::date, p\.birth_date\)\) < 18/i);
  assert.match(sql, /kind, version, granted, guardian_name, guardian_contact/i);
  assert.match(sql, /'requested'/i);
  assert.doesNotMatch(sql, /confirmed_by\s*=|confirmed_at\s*=/i);
});
