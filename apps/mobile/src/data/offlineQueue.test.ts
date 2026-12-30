import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { OfflineQueue, PersistentOfflineQueue, type QueueStorage } from './offlineQueue.js';

describe('offline queue', () => {
  it('is user-keyed and only removes after confirmation', () => {
    const queue = new OfflineQueue<{ value: number }>();
    queue.enqueue('user-a', { value: 1 }, 'entry');
    queue.enqueue('user-b', { value: 2 }, 'entry');
    assert.equal(queue.forUser('user-a').length, 1);
    assert.equal(queue.forUser('user-a')[0]?.attempts, 0);
    queue.markAttempt('user-a', 'entry');
    assert.equal(queue.forUser('user-a')[0]?.attempts, 1);
    queue.removeAfterConfirmed('user-b', 'entry');
    assert.equal(queue.forUser('user-a').length, 1);
    queue.removeAfterConfirmed('user-a', 'entry');
    assert.equal(queue.forUser('user-a').length, 0);
  });
});

describe('persistent offline queue', () => {
  it('survives a new queue instance and isolates users', async () => {
    let value: string | null = null;
    const storage: QueueStorage = { read: async () => value, write: async (_key, next) => { value = next; } };
    const first = new PersistentOfflineQueue<{ value: number }>(storage);
    await first.enqueue('user-a', { value: 1 }, 'entry-a');
    const afterRestart = new PersistentOfflineQueue<{ value: number }>(storage);
    assert.equal((await afterRestart.forUser('user-a')).length, 1);
    assert.equal((await afterRestart.forUser('user-b')).length, 0);
    await afterRestart.markAttempt('user-a', 'entry-a');
    assert.equal((await afterRestart.forUser('user-a'))[0]?.attempts, 1);
  });
});
