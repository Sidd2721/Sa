import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MemorySecureStorage, SessionStore } from './sessionStore.js';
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

  it('accepts only approved deep-link paths', () => {
    assert.deepEqual(parseDeepLink('org.sadhana.app://reset-password?token=x'), { path: '/reset-password', token: 'x' });
    assert.deepEqual(parseDeepLink('https://app.example/reset-password?token=x'), { path: '/reset-password', token: 'x' });
    assert.equal(parseDeepLink('https://app.example/unsafe?token=x'), null);
  });
});
