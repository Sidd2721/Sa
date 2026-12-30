import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { firstRequiredRoute, type GateState } from './routeGuard.js';

const base: GateState = { signedIn: true, consentCurrent: true, profileComplete: true, under18: false, guardianConfirmed: true, status: 'active', remindersExplained: true };

describe('mobile gate order', () => {
  it('applies gates in the required order', () => {
    assert.equal(firstRequiredRoute({ ...base, signedIn: false }), 'sign-in');
    assert.equal(firstRequiredRoute({ ...base, consentCurrent: false }), 'consent');
    assert.equal(firstRequiredRoute({ ...base, profileComplete: false }), 'profile');
    assert.equal(firstRequiredRoute({ ...base, under18: true, guardianConfirmed: false }), 'guardian');
    assert.equal(firstRequiredRoute({ ...base, status: 'pending' }), 'pending');
    assert.equal(firstRequiredRoute({ ...base, status: 'suspended' }), 'blocked');
    assert.equal(firstRequiredRoute({ ...base, remindersExplained: false }), 'reminders');
    assert.equal(firstRequiredRoute(base), 'today');
  });
});
