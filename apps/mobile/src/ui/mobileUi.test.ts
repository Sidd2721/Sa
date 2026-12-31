import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalizeHomeSnapshot } from '../data/hooks.js';
import { shouldRedirectFromSignIn } from './navigation.js';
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
  assert.match(signInSrc, /Use the account your center gave you\./);
  assert.match(signInSrc, /Forgot password\? Ask your in-charge\./);
  assert.match(appSrc, /AuthCallbackScreen/);
});

test('release 1 tokens use solid white cards on warm cream page with no glass blur and 3 tabs + Settings gear', async () => {
  const tokens = await readFile(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--bg-canvas-top:\s*#FBF9F2/i);
  assert.match(tokens, /--teal:\s*#115E67/i);
  assert.match(tokens, /--teal-hover:\s*#0D4B52/i);
  assert.match(tokens, /--gold-text:\s*#7A5300/i);
  assert.match(tokens, /--gold-accent:\s*#F1DFAA/i);
  assert.match(tokens, /--radius-tile:\s*16px/);

  const css = await readFile(new URL('../styles/mobile.css', import.meta.url), 'utf8');
  assert.equal(/backdrop-filter:\s*blur/i.test(css), false, 'mobile.css must not use glass backdrop blur');
  assert.match(css, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);

  const shell = await readFile(new URL('./AppShell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /label:\s*'Today'/);
  assert.match(shell, /label:\s*'Week'/);
  assert.match(shell, /label:\s*'Updates'/);
  assert.equal(shell.includes("label: 'You'"), false);
  assert.match(shell, /data-testid="nav-settings"/);

  const todaySrc = await readFile(new URL('../screens/TodayScreen.tsx', import.meta.url), 'utf8');
  assert.equal(todaySrc.includes('Not yet sent to server'), false);
  assert.equal(/\bIST\b/.test(todaySrc), false);
  assert.match(todaySrc, /copyYesterdayRest/);
  assert.match(todaySrc, /saveCardDraft/);
  assert.match(todaySrc, /validateCardEntryPayload/);
  assert.match(todaySrc, /today-update-required/);
  assert.match(todaySrc, /today-score-summary/);

  const homeSrc = await readFile(new URL('../screens/HomeScreen.tsx', import.meta.url), 'utf8');
  assert.match(homeSrc, /useHomeSnapshot/);
  assert.equal(homeSrc.includes('useAnnouncements'), false, 'HomeScreen must load with a single server call');
  assert.match(homeSrc, /needs 5 members/i);

  const progressSrc = await readFile(new URL('../screens/ProgressScreen.tsx', import.meta.url), 'utf8');
  assert.match(progressSrc, /Scores being confirmed/);
  assert.equal(progressSrc.includes('Provisional scores: official chart pending'), false);

  const calendarSrc = await readFile(new URL('../screens/CalendarScreen.tsx', import.meta.url), 'utf8');
  assert.match(calendarSrc, /role="gridcell"/);
  assert.equal(calendarSrc.includes('Provisional scores: official chart pending'), false);

  const settingsSrc = await readFile(new URL('../screens/SettingsAndDeletionScreens.tsx', import.meta.url), 'utf8');
  assert.match(settingsSrc, /settings-how-marks-work/);
  assert.match(settingsSrc, /describeBatchScoringRules/);
  assert.match(settingsSrc, /settings-change-password/);
  assert.match(settingsSrc, /settings-app-commit/);

  const viteCfg = await readFile(new URL('../../vite.config.ts', import.meta.url), 'utf8');
  assert.match(viteCfg, /version\.json/);
  assert.match(viteCfg, /VITE_GIT_COMMIT/);
  assert.match(viteCfg, /VERCEL_GIT_COMMIT_SHA/);
  assert.match(viteCfg, /git rev-parse --short=7 HEAD/);
});

test('normalizeHomeSnapshot maps single-call get_my_home_snapshot fields accurately', () => {
  const snapshot = normalizeHomeSnapshot(
    {
      today: '2026-12-31',
      card_date: '2026-12-31',
      week_start: '2026-12-28',
      schema_version: 2,
      editable: true,
      historical_read_only: false,
      lock_reason: null,
      rules_missing: false,
      profile: {
        user_id: 'u-1',
        full_name: 'Arjuna Das',
        status: 'active',
        center_id: 'c-1',
        center_name: 'Mumbai',
        batch_id: 'b-1',
        batch_name: 'Nakula',
        exclude_from_averages: false,
        reminders_enabled: true,
        announcements_enabled: true,
        support_code: 'U1SUPPORT',
      },
      yesterday_rest: {
        card_date: '2026-12-30',
        sleep: '22:15',
        wake: '04:15',
        day_rest: 30,
      },
      week_summary: {
        week_start: '2026-12-28',
        week_end: '2027-01-03',
        as_of_date: '2026-12-31',
        past_days: 4,
        remaining_days: 3,
        batch_name: 'Nakula',
        targets: {
          reading: { done: 90, target: 150, percentage: 60 },
        },
        body: { raw_earned: 180, floored_earned: 180, maximum: 200, percentage: 90 },
        morning: { enabled: true, earned: 160, maximum: 180, percentage: 88.9 },
        dimensions: { soul: 75, body: 90, seva: 50, reading: 60, hearing: 80 },
        overall_percentage: 71.7,
        filled_days: 4,
        days: [{ card_date: '2026-12-31', filled: true, is_complete: true, score_percentage: 90 }],
      },
      center_average: {
        center_id: 'c-1',
        week_start: '2026-12-28',
        eligible_count: 4,
        average_percentage: null,
        min_members_required: 5,
      },
      unread_updates_count: 2,
    },
    '2026-12-31',
  );

  assert.ok(snapshot);
  assert.equal(snapshot.batchSpec?.name, 'Nakula');
  assert.equal(snapshot.yesterdayRest?.sleep, '22:15');
  assert.equal(snapshot.weekSummary?.targets.reading.remaining, 60);
  assert.equal(snapshot.weekSummary?.targets.reading.dailyPaceNeeded, 15);
  assert.equal(snapshot.centerAverage?.minMembersRequired, 5);
  assert.equal(snapshot.unreadUpdatesCount, 2);
});

test('shouldRedirectFromSignIn leaves signed-in users off /sign-in while keeping legal public routes accessible', async () => {
  assert.equal(shouldRedirectFromSignIn('/sign-in', { status: 'ready', userId: 'u-1' }), true);
  assert.equal(
    shouldRedirectFromSignIn('/sign-in', { status: 'offline', userId: 'u-1', sessionWasPreviouslyEstablished: true }),
    true,
  );
  assert.equal(shouldRedirectFromSignIn('/sign-in', { status: 'empty', userId: null }), false);
  assert.equal(shouldRedirectFromSignIn('/privacy', { status: 'ready', userId: 'u-1' }), false);
  assert.equal(shouldRedirectFromSignIn('/terms', { status: 'ready', userId: 'u-1' }), false);
  assert.equal(shouldRedirectFromSignIn('/delete-account-request', { status: 'ready', userId: 'u-1' }), false);

  const appSrc = await readFile(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(appSrc, /shouldRedirectFromSignIn/);
  assert.match(appSrc, /V1_PUBLIC_ROUTES\.has\(pathname\) && !signedInOnSignInRoute/);

  const signInSrc = await readFile(new URL('../screens/SignInScreen.tsx', import.meta.url), 'utf8');
  assert.match(signInSrc, /window\.location\.pathname === '\/sign-in'/);
});
