import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/202612300006_admin_rename_org.sql', import.meta.url);
const seedPath = new URL('../seed.sql', import.meta.url);
const deployTestPath = new URL('../../.github/workflows/deploy-test.yml', import.meta.url);

test('202612300006 adds admin_rename_center and admin_rename_batch with empty search_path, admin+aal2 gate, and audit logging', async () => {
  const sql = await readFile(migrationPath, 'utf8');

  for (const fn of ['admin_rename_center', 'admin_rename_batch']) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\(`, 'i'));
    const idx = sql.indexOf(`public.${fn}(`);
    const body = sql.slice(idx, idx + 1800);
    assert.match(body, /security definer/i, `${fn} must be SECURITY DEFINER`);
    assert.match(body, /set search_path = ''/i, `${fn} must set empty search_path`);
    assert.match(body, /private\.is_staff_aal2\(\)/i, `${fn} must require active staff aal2`);
    assert.match(body, /(?:s\.role = 'admin'|v_role is distinct from 'admin'::public\.staff_role)/i, `${fn} must require admin role`);
    assert.match(body, /insert into public\.audit_log/i, `${fn} must insert audit_log`);
    assert.match(sql, new RegExp(`revoke all on function[\\s\\S]*?public\\.${fn}[\\s\\S]*?from public, anon`, 'i'));
    assert.match(sql, new RegExp(`grant execute on function[\\s\\S]*?public\\.${fn}[\\s\\S]*?to authenticated`, 'i'));
  }
});

test('seed.sql uses TEST* center and batch names for UAT', async () => {
  const seed = await readFile(seedPath, 'utf8');
  assert.match(seed, /'TEST Center 1'/);
  assert.match(seed, /'TEST Center 2'/);
  assert.match(seed, /'TEST Batch A'/);
  assert.match(seed, /'TEST Sahadev'/);
  assert.match(seed, /'TEST Batch B'/);
});

test('deploy-test.yml supports pooler or linked-password Test deployment and sets ALLOWED_WEB_ORIGINS', async () => {
  const wf = await readFile(deployTestPath, 'utf8');
  assert.match(wf, /SUPABASE_TEST_POOLER_URL/);
  assert.match(wf, /SUPABASE_TEST_DB_PASSWORD/);
  assert.match(wf, /supabase migration list[\s\S]*?--db-url/);
  assert.match(wf, /supabase db push[\s\S]*?--db-url/);
  assert.match(wf, /supabase link[\s\S]*?--project-ref[\s\S]*?--password/);
  assert.match(wf, /supabase migration list --linked/);
  assert.match(wf, /supabase db push[\s\S]*?--linked/);
  assert.match(wf, /ALLOWED_WEB_ORIGINS=/);
  assert.match(wf, /https:\/\/sadhana-mobile\.vercel\.app/);
  assert.match(wf, /https:\/\/sadhana-admin-delta\.vercel\.app/);
  assert.match(wf, /CRON_SHARED_SECRET is not set; scheduled push\/reminder functions remain fail-closed/);
  assert.match(wf, /if \[\[ -n "\$\{CRON_SHARED_SECRET:-\}" \]\]/);
});
