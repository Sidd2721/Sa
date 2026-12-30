import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceTokenHash } from './pushRegistration';

test('device token hashing is deterministic and does not expose the raw token', async () => {
  const raw = 'synthetic-fcm-token-for-test-only';
  const hash = await deviceTokenHash(raw);
  assert.equal(hash.length, 64);
  assert.notEqual(hash, raw);
  assert.equal(hash, await deviceTokenHash(raw));
});
