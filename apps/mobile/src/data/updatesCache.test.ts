import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  readUserCachedPosts,
  syncCachedPosts,
  syncUserCachedPosts,
  upsertUserCachedPost,
  type UpdatesStorage,
} from './updatesCache.js';

function memoryUpdatesStorage(): UpdatesStorage {
  const map = new Map<string, string>();
  return {
    read: async (key) => map.get(key) ?? null,
    write: async (key, value) => { map.set(key, value); },
  };
}

describe('updatesCache', () => {
  it('recovers cleanly from malformed JSON in local cache', async () => {
    let stored: string | null = '{corrupt-json';
    const storage: UpdatesStorage = {
      read: async () => stored,
      write: async (_key, value) => { stored = value; },
    };
    const next = await syncCachedPosts(storage, [
      {
        id: 'p1',
        title: 'Update 1',
        body: 'Body 1',
        publishAt: '2026-12-29T10:00:00Z',
        updatedAt: '2026-12-29T10:00:00Z',
        deleted: false,
      },
    ]);
    assert.equal(next.posts.length, 1);
    assert.equal(next.posts[0]?.id, 'p1');
    assert.ok(stored !== null && stored.includes('"version":1'));
  });

  it('isolates cached announcements per user and resets cursor on center/batch change', async () => {
    const storage = memoryUpdatesStorage();
    await syncUserCachedPosts(storage, 'user-a', [{
      id: 'post-a',
      channelId: 'ch-1',
      title: 'Center A',
      body: 'Body A',
      publishAt: '2026-12-29T10:00:00Z',
      updatedAt: '2026-12-29T10:00:00Z',
      deleted: false,
    }], { centerId: 'c1', batchId: 'b1' });

    await upsertUserCachedPost(storage, 'user-b', {
      id: 'post-b',
      channelId: 'ch-2',
      title: 'Center B',
      body: 'Body B',
      publishAt: '2026-12-30T10:00:00Z',
      updatedAt: '2026-12-30T10:00:00Z',
      deleted: false,
      acked: true,
    });

    const aPosts = await readUserCachedPosts(storage, 'user-a');
    const bPosts = await readUserCachedPosts(storage, 'user-b');
    assert.deepEqual(aPosts.map((p) => p.id), ['post-a']);
    assert.deepEqual(bPosts.map((p) => p.id), ['post-b']);
    assert.equal(bPosts[0]?.acked, true);

    const moved = await syncUserCachedPosts(storage, 'user-a', [{
      id: 'post-a2',
      channelId: 'ch-9',
      title: 'New Center',
      body: 'Moved',
      publishAt: '2026-12-30T11:00:00Z',
      updatedAt: '2026-12-30T11:00:00Z',
      deleted: false,
    }], { centerId: 'c2', batchId: 'b2' });
    assert.deepEqual(moved.posts.map((p) => p.id), ['post-a2']);
  });
});

describe('service worker safe activation', () => {
  it('does not call skipWaiting unconditionally during install', async () => {
    const swSource = await readFile(new URL('../../public/sw.js', import.meta.url), 'utf8');
    const installBlock = swSource.slice(
      swSource.indexOf("addEventListener('install'"),
      swSource.indexOf("addEventListener('activate'"),
    );
    assert.equal(installBlock.includes('skipWaiting'), false);
    assert.match(swSource, /SKIP_WAITING/);
  });
});
