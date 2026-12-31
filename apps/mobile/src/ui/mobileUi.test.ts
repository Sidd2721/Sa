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

test('warm light tokens use #FFFDF3->#F8EBB8 gradient, solid #FFFFFF cards (glass only on bars/modals), and 3 tabs + Settings gear', async () => {
  const tokens = await readFile(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--bg-canvas-top:\s*#FFFDF3/i);
  assert.match(tokens, /--bg-canvas-bottom:\s*#F8EBB8/i);
  assert.match(tokens, /--bg-surface:\s*#FFFFFF/i);
  assert.match(tokens, /--bg-surface-subtle:\s*#FFF8DF/i);
  assert.match(tokens, /--ink:\s*#211903/i);
  assert.match(tokens, /--muted:\s*#4F4216/i);
  assert.match(tokens, /--teal:\s*#0C4A52/i);
  assert.match(tokens, /--teal-hover:\s*#08373E/i);
  assert.match(tokens, /--gold-end:\s*#E0AE2B/i);
  assert.match(tokens, /--gold-text:\s*#684500/i);
  assert.match(tokens, /--border-strong:\s*#A88D44/i);
  assert.match(tokens, /--border-subtle:\s*rgba\(134,\s*105,\s*26,\s*0\.22\)/i);
  assert.match(tokens, /--leaf-text:\s*#155A37/i);
  assert.match(tokens, /--warning:\s*#7A3E00/i);
  assert.match(tokens, /--danger:\s*#951B1B/i);
  assert.match(tokens, /--radius-tile:\s*16px/);
  // Dark theme left untouched
  assert.match(tokens, /:root\[data-theme='dark'\][\s\S]*--bg-canvas-top:\s*#0C1517/i);

  const css = await readFile(new URL('../styles/mobile.css', import.meta.url), 'utf8');
  assert.match(css, /background-attachment:\s*fixed/);
  assert.equal(/\.card\s*\{[^}]*backdrop-filter/i.test(css), false, '.card must stay solid without backdrop-filter');
  assert.equal(/\.sticky-save-bar\s*\{[^}]*backdrop-filter/i.test(css), false, '.sticky-save-bar must stay solid');
  assert.match(css, /\.top-bar\s*\{[^}]*backdrop-filter:\s*blur/i);
  assert.match(css, /\.floating-tab-bar\s*\{[^}]*backdrop-filter:\s*blur/i);
  assert.match(css, /\.sheet-panel\s*\{[^}]*backdrop-filter:\s*blur/i);
  assert.equal(/#[0-9a-fA-F]{3,8}|rgba?\(/i.test(css), false, 'mobile.css must use CSS tokens instead of hardcoded colors');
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
  assert.equal(/Group [AB]/.test(todaySrc), false, 'TodayScreen must not expose Group A / Group B');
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
  assert.match(progressSrc, /Being confirmed/i);
  assert.match(progressSrc, /Average of morning program/);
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
  // 2026-12-31 is already filled -> remainingDays = 3 (Fri-Sun), ceil(60 / 3) = 20
  assert.equal(snapshot.weekSummary?.targets.reading.dailyPaceNeeded, 20);
  assert.equal(snapshot.centerAverage?.minMembersRequired, 5);
  assert.equal(snapshot.unreadUpdatesCount, 2);

  // When today (2026-12-31) is NOT filled yet, today + remaining 3 days = 4 days -> ceil(60 / 4) = 15
  const unfilledToday = normalizeHomeSnapshot(
    {
      today: '2026-12-31',
      card_date: '2026-12-31',
      week_start: '2026-12-28',
      profile: { user_id: 'u-1', batch_name: 'Nakula' },
      week_summary: {
        week_start: '2026-12-28',
        week_end: '2027-01-03',
        as_of_date: '2026-12-31',
        remaining_days: 3,
        targets: { reading: { done: 90, target: 150, percentage: 60 } },
        days: [{ card_date: '2026-12-31', filled: false, is_complete: false }],
      },
    },
    '2026-12-31',
  );
  assert.equal(unfilledToday?.weekSummary?.targets.reading.dailyPaceNeeded, 15);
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
