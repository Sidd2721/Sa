import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumePendingPushRoute,
  deviceTokenHash,
  extractPushTarget,
  recordPendingPushRoute,
} from './pushRegistration.js';

test('device token hashing is deterministic and does not expose the raw token', async () => {
  const raw = 'synthetic-fcm-token-for-test-only';
  const hash = await deviceTokenHash(raw);
  assert.equal(hash.length, 64);
  assert.notEqual(hash, raw);
  assert.equal(hash, await deviceTokenHash(raw));
});

test('extractPushTarget handles both post_id and postId payloads', () => {
  assert.equal(extractPushTarget({ route: '/announcements', post_id: 'p-123' }), '/announcements?postId=p-123');
  assert.equal(extractPushTarget({ route: '/announcements', postId: 'p-456' }), '/announcements?postId=p-456');
  assert.equal(extractPushTarget({ route: '/announcements/p-789' }), '/announcements?postId=p-789');
  assert.equal(extractPushTarget({}), null);
});

test('pending cold-start push route can be recorded and consumed once', () => {
  recordPendingPushRoute('/announcements?postId=abc');
  assert.equal(consumePendingPushRoute(), '/announcements?postId=abc');
  assert.equal(consumePendingPushRoute(), null);
});
