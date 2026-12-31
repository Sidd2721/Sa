import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSupabaseStorageAdapter,
  MemorySecureStorage,
  migrateLegacySupabaseSession,
  SessionStore,
  type SecureStorage,
} from './sessionStore.js';
import { parseDeepLink } from './deepLinks.js';

describe('session storage and deep links', () => {
  it('persists refresh token in secure storage and distinguishes sign-out modes', async () => {
    const storage = new MemorySecureStorage();
    let allDevices = 0;
    const sessions = new SessionStore(storage, async () => { allDevices += 1; });
    await sessions.saveRefreshToken('u1', 'refresh');
    assert.equal(await sessions.getRefreshToken('u1'), 'refresh');
    await sessions.signOut('u1', 'local');
    assert.equal(allDevices, 0);
    await sessions.saveRefreshToken('u1', 'refresh');
    await sessions.signOut('u1', 'all-devices');
    assert.equal(allDevices, 1);
    assert.equal(sessions.androidBackupExcluded, true);
  });

  it('migrates legacy localStorage Supabase session keys into native secure storage', async () => {
    const secure = new MemorySecureStorage();
    const localMap = new Map<string, string>([
      ['sb-bejrmaqxujrtezgezqiw-auth-token', '{"access_token":"tok"}'],
      ['sadhana.offline-queue.v1', '{"version":1,"items":[{"id":"c1"}]}'],
    ]);
    const localMock = {
      get length() { return localMap.size; },
      key: (i: number) => [...localMap.keys()][i] ?? null,
      getItem: (k: string) => localMap.get(k) ?? null,
      setItem: (k: string, v: string) => { localMap.set(k, v); },
      removeItem: (k: string) => { localMap.delete(k); },
    };

    const migrated = await migrateLegacySupabaseSession(secure, localMock);
    assert.equal(migrated, true);
    assert.equal(await secure.get('sb-bejrmaqxujrtezgezqiw-auth-token'), '{"access_token":"tok"}');
    assert.equal(localMap.has('sb-bejrmaqxujrtezgezqiw-auth-token'), false);
    assert.equal(localMap.get('sadhana.offline-queue.v1'), '{"version":1,"items":[{"id":"c1"}]}');
  });

  it('signs out cleanly on unreadable/corrupted secure storage without crashing or deleting offline queue', async () => {
    const brokenSecure: SecureStorage = {
      async get() { throw new Error('AEADBadTagException: keystore unreadable'); },
      async set() {},
      async remove() {},
    };
    const localMap = new Map<string, string>([
      ['sadhana.session-established', '1'],
      ['sadhana.offline-queue.v1', '{"version":1,"items":[{"id":"keep-me"}]}'],
      ['sadhana.drafts.v1.u1', '{"2026-12-30":{"sleep":"22:00"}}'],
    ]);
    const localMock = {
      get length() { return localMap.size; },
      key: (i: number) => [...localMap.keys()][i] ?? null,
      getItem: (k: string) => localMap.get(k) ?? null,
      setItem: (k: string, v: string) => { localMap.set(k, v); },
      removeItem: (k: string) => { localMap.delete(k); },
    };

    let corruptionEvents = 0;
    const adapter = createSupabaseStorageAdapter({
      isNative: true,
      secureStorage: brokenSecure,
      localStorageRef: localMock,
      onCorruptedStorage: () => { corruptionEvents += 1; },
    });

    const value = await adapter.getItem('sb-test-auth-token');
    assert.equal(value, null);
    assert.equal(corruptionEvents, 1);
    assert.equal(localMap.has('sadhana.session-established'), false);
    assert.equal(localMap.get('sadhana.offline-queue.v1'), '{"version":1,"items":[{"id":"keep-me"}]}');
    assert.equal(localMap.get('sadhana.drafts.v1.u1'), '{"2026-12-30":{"sleep":"22:00"}}');
  });

  it('accepts only approved deep-link paths', () => {
    assert.deepEqual(parseDeepLink('org.sadhana.app://reset-password?token=x'), { path: '/reset-password', token: 'x' });
    assert.deepEqual(parseDeepLink('https://app.example/reset-password?token=x'), { path: '/reset-password', token: 'x' });
    assert.equal(parseDeepLink('https://app.example/unsafe?token=x'), null);
  });
});
