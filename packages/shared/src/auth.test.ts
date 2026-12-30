import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareAppVersions,
  formatSupportCode,
  isPublicMobileRoute,
  isSignedInEscapeRoute,
  isVersionUpdateRequired,
  type ConsentKind,
} from './auth.js';

test('ConsentKind supports announcements and F-07 public/escape routes are strict', () => {
  const announcementsKind: ConsentKind = 'announcements';
  assert.equal(announcementsKind, 'announcements');

  for (const path of [
    '/sign-in',
    '/sign-up',
    '/auth/callback',
    '/auth/confirm',
    '/forgot-password',
    '/reset-password',
    '/privacy',
    '/terms',
    '/delete-account-request',
  ]) {
    assert.equal(isPublicMobileRoute(path), true, `${path} should be public`);
  }

  for (const path of ['/', '/card', '/today', '/progress', '/calendar', '/center-scores', '/announcements', '/settings', '/settings/history']) {
    assert.equal(isPublicMobileRoute(path), false, `${path} must require gate`);
  }

  assert.equal(isSignedInEscapeRoute('/delete-account'), true);
  assert.equal(isSignedInEscapeRoute('/settings/delete-account'), true);
  assert.equal(isSignedInEscapeRoute('/sign-out'), true);
  assert.equal(isSignedInEscapeRoute('/announcements'), false);
});

test('version comparison and min-version requirement check', () => {
  assert.equal(compareAppVersions('1.0.0', '1.0.1'), -1);
  assert.equal(compareAppVersions('1.2.0', '1.2.0'), 0);
  assert.equal(compareAppVersions('2.0.0', '1.9.9'), 1);

  assert.equal(isVersionUpdateRequired({ currentCode: 1, currentVersion: '1.0.0', minCode: 2, minVersion: '1.0.0' }), true);
  assert.equal(isVersionUpdateRequired({ currentCode: 1, currentVersion: '1.0.0', minCode: 1, minVersion: '1.1.0' }), true);
  assert.equal(isVersionUpdateRequired({ currentCode: 2, currentVersion: '1.1.0', minCode: 2, minVersion: '1.1.0' }), false);
});

test('formatSupportCode produces short deterministic non-PII code', () => {
  const code = formatSupportCode('a1b2c3d4-e5f6-7890-abcd-ef1234567890');
  assert.equal(code, 'A1B2C3D4');
  assert.equal(formatSupportCode(null), null);
});
