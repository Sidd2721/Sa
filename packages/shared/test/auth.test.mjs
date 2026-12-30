import test from 'node:test';
import assert from 'node:assert/strict';

const mod = await import('../src/auth.ts');

const base = {
  userId: 'u1', status: 'active', isOffline: false, sessionWasPreviouslyEstablished: true,
  legalConsentVersion: 'v1', requiredLegalConsentVersion: 'v1', hasProfile: true,
  age: 30, guardianConfirmed: true, remindersExplained: true,
};

test('guard keeps the required order', () => {
  assert.equal(mod.firstGate({ ...base, userId: null }), 'today', 'offline/known session is not signed out');
  assert.equal(mod.firstGate({ ...base, mustChangePassword: true }), 'change-password');
  assert.equal(mod.firstGate({ ...base, legalConsentVersion: 'old' }), 'consent');
  assert.equal(mod.firstGate({ ...base, hasProfile: false }), 'profile');
  assert.equal(mod.firstGate({ ...base, age: 17, guardianConfirmed: false }), 'guardian');
  assert.equal(mod.firstGate({ ...base, status: 'pending' }), 'pending');
  assert.equal(mod.firstGate({ ...base, status: 'suspended' }), 'blocked');
  assert.equal(mod.firstGate({ ...base, remindersExplained: false }), 'reminders');
  assert.equal(mod.firstGate(base), 'today');
});

test('new users must sign in', () => {
  assert.equal(mod.firstGate({ ...base, userId: null, sessionWasPreviouslyEstablished: false }), 'sign-in');
});

test('provider and embedded browser rules are explicit', () => {
  assert.equal(mod.googleProvider(true), 'google-native');
  assert.equal(mod.googleProvider(false), 'google-redirect');
  assert.equal(mod.isEmbeddedBrowser('Mozilla/5.0; wv) Android'), true);
  assert.equal(mod.isEmbeddedBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'), true);
  assert.equal(mod.isEmbeddedBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), false);
  assert.equal(mod.isEmbeddedBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1'), false);
  assert.equal(mod.isEmbeddedBrowser('Mozilla/5.0 Chrome/130 Safari/537.36'), false);
});
