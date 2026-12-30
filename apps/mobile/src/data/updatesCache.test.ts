import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { syncCachedPosts, type UpdatesStorage } from './updatesCache.js';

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
        deletedAt: null,
      },
    ]);
    assert.equal(next.posts.length, 1);
    assert.equal(next.posts[0]?.id, 'p1');
    assert.ok(stored !== null && stored.includes('"version":1'));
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
