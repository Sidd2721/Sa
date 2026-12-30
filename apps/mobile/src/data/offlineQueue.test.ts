import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBackoffMs,
  drainOfflineQueue,
  normalizeTodayCardRow,
  OfflineQueue,
  PersistentOfflineQueue,
  type QueueStorage,
} from './offlineQueue.js';

function memoryStorage(): QueueStorage {
  const store = new Map<string, string>();
  return {
    read: async (key) => store.get(key) ?? null,
    write: async (key, next) => { store.set(key, next); },
  };
}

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
  it('survives a new queue instance, deduplicates by id per user, and isolates users', async () => {
    const storage = memoryStorage();
    const first = new PersistentOfflineQueue<{ value: number }>(storage);
    await first.enqueue('user-a', { value: 1 }, 'entry-a');
    await first.enqueue('user-a', { value: 2 }, 'entry-a');
    const afterRestart = new PersistentOfflineQueue<{ value: number }>(storage);
    assert.equal((await afterRestart.forUser('user-a')).length, 1);
    assert.equal((await afterRestart.forUser('user-a'))[0]?.payload.value, 2);
    assert.equal((await afterRestart.forUser('user-b')).length, 0);
    await afterRestart.markAttempt('user-a', 'entry-a');
    assert.equal((await afterRestart.forUser('user-a'))[0]?.attempts, 1);
  });

  it('drains only target user items, applies backoff, captures 409 conflicts, and preserves outside-window locked cards', async () => {
    const storage = memoryStorage();
    const queue = new PersistentOfflineQueue<{ cardDate: string; entry: Record<string, unknown>; markComplete: boolean; clientVersion: number; savedAtIso: string }>(storage);
    await queue.enqueue('user-a', { cardDate: '2026-12-28', entry: { chanting: 16 }, markComplete: true, clientVersion: 0, savedAtIso: '2026-12-28T10:00:00Z' }, 'card-2026-12-28');
    await queue.enqueue('user-a', { cardDate: '2026-12-29', entry: { chanting: 12 }, markComplete: false, clientVersion: 1, savedAtIso: '2026-12-29T10:00:00Z' }, 'card-2026-12-29');
    await queue.enqueue('user-a', { cardDate: '2026-12-20', entry: { chanting: 8 }, markComplete: true, clientVersion: 0, savedAtIso: '2026-12-20T10:00:00Z' }, 'card-2026-12-20');
    await queue.enqueue('user-b', { cardDate: '2026-12-30', entry: { chanting: 16 }, markComplete: true, clientVersion: 0, savedAtIso: '2026-12-30T10:00:00Z' }, 'card-2026-12-30');

    const now = new Date('2026-12-30T12:00:00Z');
    const summary = await drainOfflineQueue({
      userId: 'user-a',
      queue,
      now,
      saveCard: async (payload) => {
        if (payload.cardDate === '2026-12-28') {
          return { ok: true, version: 1 };
        }
        if (payload.cardDate === '2026-12-29') {
          return { ok: false, conflict: true, serverVersion: 2, serverEntry: { chanting: 16 }, error: 'Stale save' };
        }
        return { ok: false, lockedReason: 'Date is outside the 3-day edit window (IST).', error: 'date_locked' };
      },
    });

    assert.equal(summary.attempted, 3);
    assert.equal(summary.synced, 1);
    assert.equal(summary.conflicted, 1);
    assert.equal(summary.locked, 1);
    assert.equal(summary.remaining, 2);

    const remainingA = await queue.forUser('user-a');
    assert.equal(remainingA.length, 2);
    const conflictItem = remainingA.find((i) => i.id === 'card-2026-12-29');
    assert.equal(conflictItem?.conflict?.serverVersion, 2);
    const lockedItem = remainingA.find((i) => i.id === 'card-2026-12-20');
    assert.equal(lockedItem?.lockedReason, 'Date is outside the 3-day edit window (IST).');
    assert.equal((await queue.forUser('user-b')).length, 1);
    assert.ok(computeBackoffMs(1) < computeBackoffMs(3));
  });

  it('preserves both local and server versions when one account edits on two phones (409 conflict)', async () => {
    const phoneAStorage = memoryStorage();
    const phoneBStorage = memoryStorage();
    const phoneAQueue = new PersistentOfflineQueue<{ cardDate: string; entry: Record<string, unknown>; markComplete: boolean; clientVersion: number; savedAtIso: string }>(phoneAStorage);
    const phoneBQueue = new PersistentOfflineQueue<{ cardDate: string; entry: Record<string, unknown>; markComplete: boolean; clientVersion: number; savedAtIso: string }>(phoneBStorage);

    let serverState = { version: 1, entry: { chanting: 8 } as Record<string, unknown> };
    await phoneAQueue.enqueue('shared-user', { cardDate: '2026-12-30', entry: { chanting: 16 }, markComplete: true, clientVersion: 1, savedAtIso: '2026-12-30T10:00:00Z' }, 'card-2026-12-30');
    await phoneBQueue.enqueue('shared-user', { cardDate: '2026-12-30', entry: { chanting: 12 }, markComplete: false, clientVersion: 1, savedAtIso: '2026-12-30T10:05:00Z' }, 'card-2026-12-30');

    const saveCard = async (payload: { cardDate: string; entry: Record<string, unknown>; clientVersion: number }) => {
      if (payload.clientVersion !== serverState.version) {
        return {
          ok: false,
          conflict: true,
          serverVersion: serverState.version,
          serverEntry: serverState.entry,
          error: 'Another phone saved a newer version.',
        };
      }
      serverState = { version: serverState.version + 1, entry: payload.entry };
      return { ok: true, version: serverState.version };
    };

    const summaryA = await drainOfflineQueue({ userId: 'shared-user', queue: phoneAQueue, saveCard });
    assert.equal(summaryA.synced, 1);
    assert.equal(serverState.version, 2);

    const summaryB = await drainOfflineQueue({ userId: 'shared-user', queue: phoneBQueue, saveCard });
    assert.equal(summaryB.conflicted, 1);
    assert.equal(summaryB.remaining, 1);

    const phoneBItems = await phoneBQueue.forUser('shared-user');
    assert.equal(phoneBItems[0]?.payload.entry.chanting, 12);
    assert.equal(phoneBItems[0]?.conflict?.serverVersion, 2);
    assert.equal(phoneBItems[0]?.conflict?.serverEntry?.chanting, 16);
  });

  it('normalizes TodayData server card rows cleanly for reload hydration', () => {
    assert.deepEqual(normalizeTodayCardRow(null), {
      saved: false,
      entry: null,
      isComplete: false,
      clientVersion: 0,
    });

    assert.deepEqual(normalizeTodayCardRow({
      entry: { chanting: 16, sleep: '22:00' },
      is_complete: true,
      client_version: 3,
    }), {
      saved: true,
      entry: { chanting: 16, sleep: '22:00' },
      isComplete: true,
      clientVersion: 3,
    });
  });
});
