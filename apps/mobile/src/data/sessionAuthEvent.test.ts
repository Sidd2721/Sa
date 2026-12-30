import assert from 'node:assert/strict';
import test from 'node:test';
import { broadcastSessionRefresh, handleSessionAuthEvent, subscribeSessionRefresh } from './hooks.js';

test('handleSessionAuthEvent refreshes full profile/consents on SIGNED_IN and USER_UPDATED without looping on INITIAL_SESSION', () => {
  const calls: string[] = [];
  const deps = {
    refresh: () => { calls.push('refresh'); },
    resetSignedOut: () => { calls.push('resetSignedOut'); },
    updateOfflineUser: (userId: string | null) => { calls.push(`offlineUser:${userId ?? 'none'}`); },
    drainQueue: (userId: string) => { calls.push(`drain:${userId}`); },
    isOnline: () => true,
  };

  handleSessionAuthEvent('SIGNED_IN', 'user-1', deps);
  assert.deepEqual(calls, ['refresh']);

  calls.length = 0;
  handleSessionAuthEvent('USER_UPDATED', 'user-1', deps);
  assert.deepEqual(calls, ['refresh']);

  calls.length = 0;
  handleSessionAuthEvent('INITIAL_SESSION', 'user-1', deps);
  assert.deepEqual(calls, []);

  calls.length = 0;
  handleSessionAuthEvent('TOKEN_REFRESHED', 'user-1', deps);
  assert.deepEqual(calls, ['drain:user-1']);

  calls.length = 0;
  handleSessionAuthEvent('SIGNED_OUT', null, deps);
  assert.deepEqual(calls, ['resetSignedOut']);
});

test('handleSessionAuthEvent preserves offline session state when offline', () => {
  const calls: string[] = [];
  const deps = {
    refresh: () => { calls.push('refresh'); },
    resetSignedOut: () => { calls.push('resetSignedOut'); },
    updateOfflineUser: (userId: string | null) => { calls.push(`offlineUser:${userId ?? 'none'}`); },
    drainQueue: (userId: string) => { calls.push(`drain:${userId}`); },
    isOnline: () => false,
  };

  handleSessionAuthEvent('SIGNED_IN', 'user-1', deps);
  assert.deepEqual(calls, ['offlineUser:user-1']);

  calls.length = 0;
  handleSessionAuthEvent('TOKEN_REFRESHED', null, deps);
  assert.deepEqual(calls, ['offlineUser:none']);
});

test('broadcastSessionRefresh notifies all mounted useSession listeners (e.g. App + GateScreen)', () => {
  let appRefreshes = 0;
  let gateRefreshes = 0;
  const unsubApp = subscribeSessionRefresh(() => { appRefreshes += 1; });
  const unsubGate = subscribeSessionRefresh(() => { gateRefreshes += 1; });

  broadcastSessionRefresh();
  assert.equal(appRefreshes, 1);
  assert.equal(gateRefreshes, 1);

  unsubGate();
  broadcastSessionRefresh();
  assert.equal(appRefreshes, 2);
  assert.equal(gateRefreshes, 1);
  unsubApp();
});
