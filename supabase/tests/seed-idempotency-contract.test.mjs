import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const seed = await readFile(new URL('../seed.sql', import.meta.url), 'utf8');
const migration11 = await readFile(new URL('../migrations/202612300011_release1_phase1_phase2.sql', import.meta.url), 'utf8');
const verifyProject = await readFile(new URL('../../scripts/verify-test-project.mjs', import.meta.url), 'utf8');
const hostedSettings = await readFile(new URL('../../scripts/check-hosted-settings.mjs', import.meta.url), 'utf8');

test('hosted seed idempotently creates official batches and NEVER overwrites official score_rules', () => {
  assert.match(seed, /private\.seed_official_batches_for_center/);
  assert.doesNotMatch(seed, /on conflict \(batch_id, effective_from\)/);
  assert.doesNotMatch(seed, /update public\.score_rules/i);
  assert.doesNotMatch(seed, /TEST_ONLY|"test_only"\s*:\s*true/i);

  assert.match(migration11, /if not exists\s*\(\s*select 1 from public\.score_rules/i);
  assert.match(migration11, /effective_to\s*=\s*date '2026-12-27'/i);
  assert.match(migration11, /date '2026-12-28'/i);
});

test('new publishable-key probes use the apikey header without a fake Bearer token', () => {
  assert.match(verifyProject, /const headers = \{ apikey: publishableKey \};/);
  assert.match(verifyProject, /SUPABASE_TEST_SERVICE_ROLE_KEY/);
  assert.match(verifyProject, /BLOCKED: Auth is reachable, but centers is protected/);
  assert.doesNotMatch(verifyProject, /Authorization:\s*`Bearer \$\{publishableKey\}`/);
  assert.doesNotMatch(hostedSettings, /Authorization:\s*`Bearer \$\{publishableKey\}`/);
});
