import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { isSafeHttpsUrl } from './safeLinks.js';

test('isSafeHttpsUrl accepts only valid https URLs and rejects http/javascript/data', () => {
  assert.equal(isSafeHttpsUrl('https://sadhana.example/update?a=1'), 'https://sadhana.example/update?a=1');
  assert.equal(isSafeHttpsUrl('http://sadhana.example'), null);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(isSafeHttpsUrl(''), null);
  assert.equal(isSafeHttpsUrl(null), null);
});

test('mobile.css defines badge--warning and responsive password-row wrapping for 360px / 200% font', async () => {
  const css = await readFile(new URL('../styles/mobile.css', import.meta.url), 'utf8');
  assert.match(css, /\.badge--warning/);
  assert.match(css, /\.password-row\s*\{[\s\S]*flex-wrap:\s*wrap/);
});

test('mobile screens do not expose TEST_ONLY or hook pending jargon in user copy', async () => {
  const files = [
    '../screens/HomeScreen.tsx',
    '../screens/TodayScreen.tsx',
    '../screens/ProgressScreen.tsx',
    '../screens/CalendarScreen.tsx',
    '../screens/GateScreens.tsx',
    '../screens/SettingsAndDeletionScreens.tsx',
    '../screens/PublicDeleteInfoScreen.tsx',
    '../screens/AuthTokenScreens.tsx',
  ];
  for (const rel of files) {
    const src = await readFile(new URL(rel, import.meta.url), 'utf8');
    assert.equal(src.includes('TEST_ONLY'), false, `${rel} must not contain TEST_ONLY`);
    assert.equal(src.includes('hook pending'), false, `${rel} must not contain hook pending`);
    assert.equal(src.includes('app.sadhana.example'), false, `${rel} must not contain placeholder domain`);
  }
});

test('v1 scope hides auth token/syllabus routes, enforces change-password gate, and uses password-only deletion reauth', async () => {
  const appSrc = await readFile(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(appSrc, /V1_HIDDEN_ROUTES/);
  for (const route of ['/auth/callback', '/auth/confirm', '/reset-password', '/sign-up', '/forgot-password', '/syllabus']) {
    assert.ok(appSrc.includes(`'${route}'`), `App.tsx should list ${route} in V1_HIDDEN_ROUTES`);
  }

  const gateSrc = await readFile(new URL('../screens/GateScreens.tsx', import.meta.url), 'utf8');
  assert.match(gateSrc, /gate === 'change-password'/);
  assert.match(gateSrc, /change-password-submit/);
  assert.match(gateSrc, /useCompletePasswordChange/);

  const settingsSrc = await readFile(new URL('../screens/SettingsAndDeletionScreens.tsx', import.meta.url), 'utf8');
  assert.equal(settingsSrc.includes('delete-google-reauth'), false);
  assert.match(settingsSrc, /refreshLocalReminders/);

  const signInSrc = await readFile(new URL('../screens/SignInScreen.tsx', import.meta.url), 'utf8');
  assert.match(signInSrc, /data-testid="google-sign-in"/);
  assert.match(signInSrc, /googleIntent\(Capacitor\.getPlatform\(\) === 'android'\)/);
  assert.match(appSrc, /AuthCallbackScreen/);
});
