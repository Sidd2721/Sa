import test from 'node:test';
import assert from 'node:assert/strict';
import { firstGate } from '../../packages/shared/src/auth.ts';

const active = { userId: 'u1', status: 'active', isOffline: false, sessionWasPreviouslyEstablished: true, legalConsentVersion: 'v1', requiredLegalConsentVersion: 'v1', hasProfile: true, age: 30, guardianConfirmed: true, remindersExplained: true };

test('every auth gate path resolves in the required order', () => {
  const cases = [
    [{ ...active, userId: null, sessionWasPreviouslyEstablished: false }, 'sign-in'],
    [{ ...active, mustChangePassword: true }, 'change-password'],
    [{ ...active, legalConsentVersion: 'old' }, 'consent'],
    [{ ...active, hasProfile: false }, 'profile'],
    [{ ...active, age: 17, guardianConfirmed: false }, 'guardian'],
    [{ ...active, status: 'pending' }, 'pending'],
    [{ ...active, status: 'suspended' }, 'blocked'],
    [{ ...active, status: 'expired' }, 'blocked'],
    [{ ...active, status: 'blocked' }, 'blocked'],
    [{ ...active, remindersExplained: false }, 'reminders'],
    [active, 'today'],
  ];
  for (const [snapshot, expected] of cases) assert.equal(firstGate(snapshot), expected);
});
