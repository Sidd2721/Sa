import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canUseDashboard, STAFF_IDLE_MS, staffSessionExpired } from './idleGuard.js';

describe('dashboard authentication guard', () => {
  it('requires aal2 and expires after 30 minutes idle', () => {
    assert.equal(staffSessionExpired(100, 100 + STAFF_IDLE_MS), true);
    assert.equal(canUseDashboard({ role: 'admin', aal: 'aal1', active: true, accessUntil: null, today: '2026-12-29' }), false);
    assert.equal(canUseDashboard({ role: 'in_charge', aal: 'aal2', active: true, accessUntil: '2026-12-29', today: '2026-12-29' }), true);
  });
});
