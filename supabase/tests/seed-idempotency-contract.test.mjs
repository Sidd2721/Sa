import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const seed = await readFile(new URL('../seed.sql', import.meta.url), 'utf8');
const verifyProject = await readFile(new URL('../../scripts/verify-test-project.mjs', import.meta.url), 'utf8');
const hostedSettings = await readFile(new URL('../../scripts/check-hosted-settings.mjs', import.meta.url), 'utf8');

test('hosted seed updates existing TEST_ONLY score rules without overlapping ranges', () => {
  assert.match(seed, /update public\.score_rules[\s\S]+coalesce\(\(rules->>'test_only'\)::boolean, false\)/);
  assert.match(seed, /if not found then[\s\S]+insert into public\.score_rules/);
  assert.doesNotMatch(seed, /on conflict \(batch_id, effective_from\)/);
});

test('new publishable-key probes use the apikey header without a fake Bearer token', () => {
  assert.match(verifyProject, /const headers = \{ apikey: publishableKey \};/);
  assert.match(verifyProject, /SUPABASE_TEST_SERVICE_ROLE_KEY/);
  assert.match(verifyProject, /BLOCKED: Auth is reachable, but centers is protected/);
  assert.doesNotMatch(verifyProject, /Authorization:\s*`Bearer \$\{publishableKey\}`/);
  assert.doesNotMatch(hostedSettings, /Authorization:\s*`Bearer \$\{publishableKey\}`/);
});
