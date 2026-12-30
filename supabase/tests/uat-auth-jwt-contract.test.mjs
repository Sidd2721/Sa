import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'ES256', typ: 'JWT' })}.${b64(payload)}.sig`;
}

test('Google reauth helper accepts newly issued equal session token within 5m, rejects stale equal token (>5m) and expired token (>15m)', async () => {
  const { evaluateGoogleReauthToken } = await import('../functions/_shared/reauth.ts');
  const now = 1_800_000_000;

  const freshEqual = makeJwt({ sub: 'u1', iat: now - 15 });
  assert.deepEqual(evaluateGoogleReauthToken(freshEqual, freshEqual, now), { ok: true });

  const staleEqual = makeJwt({ sub: 'u1', iat: now - 360 });
  assert.deepEqual(evaluateGoogleReauthToken(staleEqual, staleEqual, now), {
    ok: false,
    status: 401,
    error: 'reauthentication_not_fresh',
    message: 'Please re-authenticate with Google to confirm account deletion.',
  });

  const expiredOther = makeJwt({ sub: 'u1', iat: now - 1000 });
  const current = makeJwt({ sub: 'u1', iat: now - 10 });
  assert.deepEqual(evaluateGoogleReauthToken(expiredOther, current, now), {
    ok: false,
    status: 401,
    error: 'reauthentication_expired',
    message: 'Google verification expired. Please sign in with Google again.',
  });

  const freshOther = makeJwt({ sub: 'u1', auth_time: now - 60, iat: now - 60 });
  assert.deepEqual(evaluateGoogleReauthToken(freshOther, current, now), { ok: true });
});

test('Edge Functions deploy with --no-verify-jwt for ES256 asymmetric JWT compatibility and verify auth inside', async () => {
  const configToml = await readFile(new URL('../config.toml', import.meta.url), 'utf8');
  const deployTest = await readFile(new URL('../../.github/workflows/deploy-test.yml', import.meta.url), 'utf8');

  for (const fn of ['save-entry', 'delete-account', 'create-account', 'send-push', 'send-reminders']) {
    assert.match(configToml, new RegExp(`\\[functions\\.${fn}\\]\\s*\\r?\\nverify_jwt = false`));
  }
  assert.match(deployTest, /for function in save-entry delete-account create-account send-push send-reminders/);
  assert.match(deployTest, /--no-verify-jwt/);
});
