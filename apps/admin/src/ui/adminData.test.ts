import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  adminRenameBatchWithClient,
  adminRenameCenterWithClient,
  createAccountWithClient,
  findDisallowedAnnouncementPersonalInfo,
  findDisallowedBodyLinks,
  formatStaffError,
  isTestOnlyPreviewAllowed,
  mapStaffDashboardOverview,
  parseBulkInviteCsv,
  resetTempPasswordWithClient,
  staffActionWithClient,
  validateHttpsLink,
  validateOrgRenameName,
} from './adminData.js';
import { appBuildInfo } from '../config.js';
import { reportClientError } from '@sadhana/shared';

describe('admin preview guard', () => {
  it('is false when window is absent or in non-preview runtime', () => {
    assert.equal(isTestOnlyPreviewAllowed(), false);
  });
});

describe('announcement link and content validation', () => {
  it('accepts https links and rejects http or javascript links', () => {
    assert.equal(validateHttpsLink('https://example.org/notes?a=1'), 'https://example.org/notes?a=1');
    assert.equal(validateHttpsLink('   '), null);
    assert.throws(() => validateHttpsLink('http://example.org/insecure'), /https:\/\//);
    assert.throws(() => validateHttpsLink('javascript:alert(1)'), /https:\/\//);
  });

  it('allows normal words like marks, phone, email while blocking real email addresses, phone digits, and HTML', () => {
    assert.equal(
      findDisallowedAnnouncementPersonalInfo('Check your chanting marks and email phone help desk details in settings.'),
      null,
    );
    assert.match(findDisallowedAnnouncementPersonalInfo('Write to helper@example.org today.') ?? '', /email/i);
    assert.match(findDisallowedAnnouncementPersonalInfo('Call +91 98765 43210 now.') ?? '', /phone/i);
    assert.match(findDisallowedAnnouncementPersonalInfo('<b>Notice</b>') ?? '', /HTML/);
  });
});

describe('CSV bulk invite parser', () => {
  const centers = [{ id: 'c1', name: 'Mumbai Center' }];
  const batches = [
    { id: 'b1', centerId: 'c1', name: 'Batch A', excludeFromAverages: false },
    { id: 'b2', centerId: 'c2', name: 'Other Batch', excludeFromAverages: false },
  ];

  it('skips header row, handles quoted names, normalizes emails, and matches batch in center', () => {
    const csv = [
      'email,center,batch',
      '  Devotee1@Example.ORG , "Mumbai Center", Batch A',
      'bad@example.org, Mumbai Center, Other Batch',
    ].join('\n');
    const rows = parseBulkInviteCsv(csv, centers, batches);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]!.email, 'devotee1@example.org');
    assert.equal(rows[0]!.centerId, 'c1');
    assert.equal(rows[0]!.batchId, 'b1');
    assert.equal(rows[1]!.centerId, 'c1');
    assert.equal(rows[1]!.batchId, null);
  });
});

describe('staff error formatting', () => {
  it('translates backend error codes to plain English', () => {
    assert.match(formatStaffError(new Error('guardian_confirmation_required'), 'fallback'), /under-18/i);
    assert.match(formatStaffError(new Error('cross_center_denied'), 'fallback'), /own center/i);
    assert.match(formatStaffError(new Error('staff_aal2_required'), 'fallback'), /TOTP/i);
  });
});

describe('admin deployment privacy & headers', () => {
  it('includes noindex meta and Vercel security + cache headers', () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/>/i);

    const vercelRaw = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
    const vercel = JSON.parse(vercelRaw) as {
      rewrites: Array<{ source: string; destination: string }>;
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    assert.equal(vercel.rewrites[0]?.destination, '/index.html');
    const allHeaders = vercel.headers.flatMap((h) => h.headers);
    assert.ok(allHeaders.some((h) => h.key === 'X-Robots-Tag' && h.value === 'noindex, nofollow'));
    assert.ok(allHeaders.some((h) => h.key === 'X-Frame-Options' && h.value === 'DENY'));
    assert.ok(allHeaders.some((h) => h.key === 'Content-Security-Policy' && h.value.includes("frame-ancestors 'none'")));
    assert.ok(allHeaders.some((h) => h.key === 'Cache-Control' && h.value.includes('no-cache')));
    assert.ok(allHeaders.some((h) => h.key === 'Cache-Control' && h.value.includes('immutable')));
  });
});

describe('admin PII-free error reporting', () => {
  it('wires error and unhandledrejection listeners in main.tsx and scrubs PII', () => {
    const mainSource = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
    assert.match(mainSource, /addEventListener\(['"]error['"]/);
    assert.match(mainSource, /addEventListener\(['"]unhandledrejection['"]/);
    assert.match(mainSource, /reportClientError/);

    const captured: string[] = [];
    reportClientError(new Error('Failed for devotee@example.org +919876543210'), {
      source: 'admin-web',
      appVersion: '1.0.0',
      transport: (r) => captured.push(JSON.stringify(r)),
    });
    assert.equal(captured.length, 1);
    assert.ok(!captured[0]!.includes('devotee@example.org'));
    assert.ok(!captured[0]!.includes('9876543210'));
  });
});

describe('admin center and batch rename RPCs', () => {
  it('validates trimmed organization names between 2 and 80 characters', () => {
    assert.equal(validateOrgRenameName('  Mumbai East  '), 'Mumbai East');
    assert.throws(() => validateOrgRenameName('   '), /between 2 and 80/i);
    assert.throws(() => validateOrgRenameName('A'), /between 2 and 80/i);
    assert.throws(() => validateOrgRenameName('X'.repeat(81)), /between 2 and 80/i);
  });

  it('calls admin_rename_center and admin_rename_batch with trimmed names and surfaces errors', async () => {
    const rpcCalls: Array<{ fn: string; params: Record<string, unknown> | undefined }> = [];
    const client = {
      async rpc(fn: string, params?: Record<string, unknown>) {
        rpcCalls.push({ fn, params });
        if (params?.p_name === 'FAIL') {
          return { data: null, error: { message: 'admin_aal2_required' } };
        }
        return { data: { ok: true, id: params?.p_center_id ?? params?.p_batch_id, name: params?.p_name }, error: null };
      },
    };

    await adminRenameCenterWithClient(client, 'c-1', '  Mumbai Center  ');
    await adminRenameBatchWithClient(client, 'b-1', '  Batch Alpha  ');
    assert.deepEqual(rpcCalls, [
      { fn: 'admin_rename_center', params: { p_center_id: 'c-1', p_name: 'Mumbai Center' } },
      { fn: 'admin_rename_batch', params: { p_batch_id: 'b-1', p_name: 'Batch Alpha' } },
    ]);

    await assert.rejects(() => adminRenameCenterWithClient(client, 'c-1', 'FAIL'), /administrators|aal2|admin/i);
  });

  it('gates rename center/batch UI to admin role with stable testids and keeps no public admin sign-up', () => {
    const govSource = fs.readFileSync(path.resolve('src/screens/GovernanceScreens.tsx'), 'utf8');
    assert.match(govSource, /staffRole === 'admin'/);
    assert.match(govSource, /rename-center-open-/);
    assert.match(govSource, /rename-batch-open-/);
    assert.match(govSource, /data-testid="rename-org-input"/);
    assert.match(govSource, /data-testid="rename-org-save"/);

    const signInSource = fs.readFileSync(path.resolve('src/screens/AdminSignIn.tsx'), 'utf8');
    assert.ok(!/signUp\(/i.test(signInSource));
  });
});

describe('STEP 2 error formatting, CSS responsiveness, and double-submit guards', () => {
  it('translates all backend RPC error codes into plain English without raw snake_case codes', () => {
    const cases: Array<[string, RegExp]> = [
      ['invalid_name', /between 2 and 80/i],
      ['center_not_found', /center/i],
      ['batch_not_found', /batch/i],
      ['target_not_found', /devotee|account/i],
      ['not_approvable', /pending|assigned/i],
      ['birth_date_required', /birth date/i],
      ['duplicate_email', /duplicate/i],
      ['rescore_already_rolled_back', /already rolled back/i],
      ['invalid_apk_url', /https:\/\//i],
      ['rate_limit_exceeded', /too many requests/i],
      ['AUTH_NOT_CONFIGURED', /connection settings/i],
    ];
    for (const [code, pattern] of cases) {
      const msg = formatStaffError(new Error(code), 'fallback');
      assert.match(msg, pattern);
      assert.ok(!msg.includes(code), `Expected "${msg}" not to leak raw code "${code}"`);
    }
  });

  it('keeps narrow-viewport and 200%-font wrapping rules in admin.css', () => {
    const css = fs.readFileSync(path.resolve('src/styles/admin.css'), 'utf8');
    assert.match(css, /\.password-input-wrap[\s\S]*?flex-wrap:\s*wrap/);
    assert.match(css, /\.topbar-week-input[\s\S]*?min-width:\s*min\(100%,\s*9\.5rem\)/);
    assert.match(css, /\.stats-grid[\s\S]*?min\(100%,\s*7rem\)/);
  });

  it('disables export and guardian buttons while saving', () => {
    const devoteesSource = fs.readFileSync(path.resolve('src/screens/DevoteesScreens.tsx'), 'utf8');
    assert.match(devoteesSource, /data-testid="profile-guardian-submit"[\s\S]*?disabled=\{profileWrite\.state === 'saving'\}/);
    const govSource = fs.readFileSync(path.resolve('src/screens/GovernanceScreens.tsx'), 'utf8');
    assert.match(govSource, /data-testid="inactive-export"[\s\S]*?disabled=\{rows\.length === 0 \|\| exportHook\.state === 'saving'\}/);
    const overviewSource = fs.readFileSync(path.resolve('src/screens/OverviewAndScoresScreens.tsx'), 'utf8');
    assert.match(overviewSource, /data-testid="center-scores-export"[\s\S]*?disabled=\{centerSummaries\.length === 0 \|\| exportHook\.state === 'saving'\}/);
  });
});

describe('v1 admin create-account, password reset, who-filled-today, and scope hiding', () => {
  it('calls create-account Edge Function for create and reset_password actions', async () => {
    const calls: Array<{ fn: string; body: Record<string, unknown> }> = [];
    const client = {
      functions: {
        async invoke(fn: string, options: { body: Record<string, unknown> }) {
          calls.push({ fn, body: options.body });
          if (options.body.action === 'create') {
            return {
              data: {
                ok: true,
                userId: 'u-new',
                email: 'new@example.org',
                temporaryPassword: 'TempPass!1234567',
                mustChangePassword: true,
              },
              error: null,
            };
          }
          return {
            data: {
              ok: true,
              userId: 'u-1',
              email: 'devotee@example.org',
              temporaryPassword: 'ResetPass!123456',
            },
            error: null,
          };
        },
      },
    };

    const created = await createAccountWithClient(client, {
      email: '  New@Example.ORG ',
      centerId: 'c-1',
      batchId: 'b-1',
      role: 'devotee',
    });
    assert.equal(created.email, 'new@example.org');
    assert.equal(created.temporaryPassword, 'TempPass!1234567');
    assert.equal(created.mustChangePassword, true);

    const reset = await resetTempPasswordWithClient(client, 'u-1');
    assert.equal(reset.temporaryPassword, 'ResetPass!123456');

    assert.deepEqual(calls, [
      {
        fn: 'create-account',
        body: { action: 'create', email: 'new@example.org', centerId: 'c-1', batchId: 'b-1', role: 'devotee' },
      },
      {
        fn: 'create-account',
        body: { action: 'reset_password', userId: 'u-1' },
      },
    ]);
  });

  it('keeps Google sign-in opt-in while keeping unfinished dashboard areas hidden', () => {
    const signInSource = fs.readFileSync(path.resolve('src/screens/AdminSignIn.tsx'), 'utf8');
    assert.match(signInSource, /VITE_ENABLE_GOOGLE_AUTH/);
    assert.match(signInSource, /=== 'true'/);

    const dashboardSource = fs.readFileSync(path.resolve('src/screens/DashboardScreen.tsx'), 'utf8');
    assert.ok(!/nav-scoring/.test(dashboardSource));
    assert.ok(!/nav-audit/.test(dashboardSource));

    const searchSource = fs.readFileSync(path.resolve('src/ui/CommandSearchModal.tsx'), 'utf8');
    assert.ok(!/id:\s*'scoring'/.test(searchSource));
    assert.ok(!/id:\s*'audit'/.test(searchSource));

    const devoteesSource = fs.readFileSync(path.resolve('src/screens/DevoteesScreens.tsx'), 'utf8');
    assert.ok(!/data-testid="bulk-invite-csv"/.test(devoteesSource));
    assert.match(devoteesSource, /data-testid="temp-password-once"/);
    assert.match(devoteesSource, /data-testid="profile-reset-password-btn"/);
    assert.match(devoteesSource, /data-testid="profile-temp-password-once"/);

    const updatesSource = fs.readFileSync(path.resolve('src/screens/UpdatesAndSyllabusScreens.tsx'), 'utf8');
    assert.ok(!/data-testid="compose-publish-at"/.test(updatesSource));
    assert.ok(!/data-testid="notification-stats"/.test(updatesSource));
    assert.ok(!/<dt>Acknowledged<\/dt>/.test(updatesSource));

    const overviewSource = fs.readFileSync(path.resolve('src/screens/OverviewAndScoresScreens.tsx'), 'utf8');
    assert.match(overviewSource, /data-testid="who-filled-today-section"/);
  });
});

describe('Release 1 warm light tokens, 4-step typography, five-tab navigation, row menus, and version metadata', () => {
  it('uses lighter warm #FFFDF3->#F8EBB8 page gradient, solid #FFFFFF cards without blur, 16px radius, and 4 text sizes / 2 weights', () => {
    const tokens = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
    assert.match(tokens, /--bg-canvas-start:\s*#FFFDF3/);
    assert.match(tokens, /--bg-canvas-end:\s*#F8EBB8/);
    assert.match(tokens, /--bg-surface:\s*#FFFFFF/);
    assert.match(tokens, /--bg-surface-subtle:\s*#FFF8DF/);
    assert.match(tokens, /--ink:\s*#211903/);
    assert.match(tokens, /--ink-secondary:\s*#4F4216/);
    assert.match(tokens, /--teal:\s*#0C4A52/);
    assert.match(tokens, /--teal-hover:\s*#08373E/);
    assert.match(tokens, /--gold-start:\s*#E0AE2B/);
    assert.match(tokens, /--gold-text:\s*#684500/);
    assert.match(tokens, /--border-strong:\s*#A88D44/);
    assert.match(tokens, /--border-subtle:\s*rgba\(134,\s*105,\s*26,\s*0\.22\)/);
    assert.match(tokens, /--leaf-text:\s*#155A37/);
    assert.match(tokens, /--warning-text:\s*#7A3E00/);
    assert.match(tokens, /--danger:\s*#951B1B/);
    assert.match(tokens, /--radius-tile:\s*16px/);
    assert.match(tokens, /--text-h1:\s*28px/);
    assert.match(tokens, /--text-h2:\s*20px/);
    assert.match(tokens, /--text-body:\s*16px/);
    assert.match(tokens, /--text-caption:\s*13px/);

    const css = fs.readFileSync(path.resolve('src/styles/admin.css'), 'utf8');
    assert.match(css, /background-attachment:\s*fixed/);
    assert.match(css, /\.row-menu-popover/);
    // Cards and subtle panels must stay solid without backdrop-filter blur
    const cardBlock = css.match(/\.card\s*\{[^}]*\}/)?.[0] ?? '';
    assert.ok(cardBlock.length > 0 && !/backdrop-filter/i.test(cardBlock));
    const cardSubtleBlock = css.match(/\.card-subtle\s*\{[^}]*\}/)?.[0] ?? '';
    assert.ok(cardSubtleBlock.length > 0 && !/backdrop-filter/i.test(cardSubtleBlock));
    const authCardBlock = css.match(/\.auth-card\s*\{[^}]*\}/)?.[0] ?? '';
    assert.ok(authCardBlock.length > 0 && !/backdrop-filter/i.test(authCardBlock));
    // Only 400 and 600 font weights
    assert.ok(!/font-weight:\s*(?:500|700)\b/.test(css));
    // No 12px spacing (--space-3)
    assert.ok(!/--space-3/.test(css));
  });

  it('exposes the five Release 1 tabs and commit version metadata', () => {
    const dashboardSource = fs.readFileSync(path.resolve('src/screens/DashboardScreen.tsx'), 'utf8');
    assert.match(dashboardSource, /label:\s*'Today'/);
    assert.match(dashboardSource, /label:\s*'Devotees'/);
    assert.match(dashboardSource, /label:\s*'Updates'/);
    assert.match(dashboardSource, /label:\s*'Accounts'/);
    assert.match(dashboardSource, /label:\s*'Settings'/);

    const govSource = fs.readFileSync(path.resolve('src/screens/GovernanceScreens.tsx'), 'utf8');
    assert.match(govSource, /settings-version-info/);
    assert.match(govSource, /scores-being-confirmed-badge/);
    assert.match(govSource, /RowActionMenu/);
    assert.match(govSource, /CreateAccountPanel/);

    const devoteesSource = fs.readFileSync(path.resolve('src/screens/DevoteesScreens.tsx'), 'utf8');
    assert.match(devoteesSource, /RowActionMenu/);
    assert.match(devoteesSource, /confirm-row-suspend-dialog/);

    assert.ok(appBuildInfo.version.length > 0);
    assert.ok(appBuildInfo.commit.length > 0);
  });

  it('maps get_staff_dashboard_overview cleanly and removes client limit(5000) queries', () => {
    const overview = mapStaffDashboardOverview(
      {
        center_id: null,
        center_name: null,
        week_start: '2026-12-28',
        today: '2026-12-31',
        updated_at: '2026-12-31T08:00:00Z',
        filled_count: 14,
        total_count: 20,
        not_filled_count: 6,
        inactive_count: 2,
        pending_count: 1,
        pending_guardian_count: 0,
        center_average: {
          eligible_count: 18,
          average_percentage: 81.5,
          min_members_required: 5,
          computed_at: '2026-12-31T08:00:00Z',
        },
        follow_up: [
          {
            user_id: 'u-1',
            display_name: 'Devotee A',
            center_name: 'Mumbai',
            batch_name: 'Arjuna',
            status: 'active',
            last_entry_date: '2026-12-20',
            reason: 'Inactive 7+ days',
            support_code: 'U1SUPPORT',
          },
        ],
        participation_14d: [{ date: '2026-12-31', filled_count: 14, total_count: 20 }],
        weakest_practice: { key: 'reading', label: 'Reading', average_pct: 58.2, devotee_count: 18 },
      },
      '2026-12-28',
      '2026-12-31',
    );
    assert.ok(overview);
    assert.equal(overview.filledCount, 14);
    assert.equal(overview.totalCount, 20);
    assert.equal(overview.notFilledCount, 6);
    assert.equal(overview.centerAverage.averagePercentage, 81.5);
    assert.equal(overview.followUp[0]?.reason, 'Inactive 7+ days');
    assert.equal(overview.weakestPractice?.label, 'Reading');

    const adminDataSource = fs.readFileSync(path.resolve('src/ui/adminData.ts'), 'utf8');
    assert.ok(!/\.limit\(5000\)/.test(adminDataSource));
    assert.match(adminDataSource, /get_staff_dashboard_overview/);
    assert.match(adminDataSource, /export_staff_devotees_page/);
    assert.match(adminDataSource, /staff_move_batch/);
    assert.match(adminDataSource, /admin_migrate_legacy_batch/);

    const overviewSource = fs.readFileSync(path.resolve('src/screens/OverviewAndScoresScreens.tsx'), 'utf8');
    assert.match(overviewSource, /participation-14d-section/);
    assert.match(overviewSource, /weakest-practice-card/);
    assert.match(overviewSource, /copy-followup-btn/);

    const devoteesSource = fs.readFileSync(path.resolve('src/screens/DevoteesScreens.tsx'), 'utf8');
    assert.match(devoteesSource, /devotees-export-csv/);
    assert.match(devoteesSource, /profile-4-weeks/);
    assert.match(devoteesSource, /profile-weekly-targets/);
    assert.match(devoteesSource, /profile-score-explanations/);
    assert.match(devoteesSource, /profile-move-assignment/);
    assert.ok(!/Group A|Group B/.test(devoteesSource));
    assert.ok(!/Group A|Group B/.test(overviewSource));

    const govSource = fs.readFileSync(path.resolve('src/screens/GovernanceScreens.tsx'), 'utf8');
    assert.match(govSource, /migrate-legacy-batch-form/);

    const viteConfigSource = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
    assert.match(viteConfigSource, /VITE_GIT_COMMIT/);
    assert.match(viteConfigSource, /VERCEL_GIT_COMMIT_SHA/);
    assert.match(viteConfigSource, /git rev-parse --short/);
  });
});

describe('fast pending approval and existing-account activation', () => {
  it('passes center_id and batch_id in staffActionWithClient approve payload and formats validation errors', async () => {
    const rpcCalls: Array<{ fn: string; params: Record<string, unknown> | undefined }> = [];
    const client = {
      async rpc(fn: string, params?: Record<string, unknown>) {
        rpcCalls.push({ fn, params });
        if (params?.p_target_user_id === 'u-missing-dob') {
          return { data: null, error: { message: 'birth_date_required' } };
        }
        if (params?.p_target_user_id === 'u-unassigned') {
          return { data: null, error: { message: 'not_approvable' } };
        }
        return { data: { ok: true, action: 'approve' }, error: null };
      },
    };

    await staffActionWithClient(client, 'approve', 'u-pending-1', {
      center_id: 'c-1',
      batch_id: 'b-1',
    });
    assert.deepEqual(rpcCalls[0], {
      fn: 'staff_actions',
      params: {
        p_action: 'approve',
        p_target_user_id: 'u-pending-1',
        p_payload: { center_id: 'c-1', batch_id: 'b-1' },
      },
    });

    await assert.rejects(
      () => staffActionWithClient(client, 'approve', 'u-missing-dob', { center_id: 'c-1', batch_id: 'b-1' }),
      /birth date/i,
    );
    await assert.rejects(
      () => staffActionWithClient(client, 'approve', 'u-unassigned', {}),
      /center and batch/i,
    );
  });

  it('handles activatedExisting responses in createAccountWithClient without requiring a temporary password', async () => {
    const client = {
      functions: {
        async invoke(fn: string, options: { body: Record<string, unknown> }) {
          assert.equal(fn, 'create-account');
          if (options.body.email === 'active@example.org') {
            return {
              data: { error: 'An account with this email already exists. Use Reset temporary password instead.' },
              error: null,
            };
          }
          return {
            data: {
              ok: true,
              activatedExisting: true,
              userId: 'u-google-1',
              email: 'google.pending@example.org',
            },
            error: null,
          };
        },
      },
    };

    const res = await createAccountWithClient(client, {
      email: 'Google.Pending@Example.ORG',
      centerId: 'c-1',
      batchId: 'b-1',
      role: 'devotee',
    });
    assert.equal(res.ok, true);
    assert.equal(res.activatedExisting, true);
    assert.equal(res.userId, 'u-google-1');
    assert.equal(res.email, 'google.pending@example.org');
    assert.equal(res.temporaryPassword, undefined);

    await assert.rejects(
      () =>
        createAccountWithClient(client, {
          email: 'active@example.org',
          centerId: 'c-1',
          batchId: 'b-1',
        }),
      /already exists/i,
    );
  });

  it('exposes quick-assign, per-row center/batch, bulk approve, and activated-existing testids in UI screens', () => {
    const govSource = fs.readFileSync(path.resolve('src/screens/GovernanceScreens.tsx'), 'utf8');
    for (const marker of [
      'pending-quick-assign-bar',
      'pending-default-center',
      'pending-default-batch',
      'pending-select-all',
      'pending-approve-selected',
      'pending-center-',
      'pending-batch-',
      'pending-select-',
    ]) {
      assert.ok(govSource.includes(marker), `GovernanceScreens.tsx missing ${marker}`);
    }

    const devoteesSource = fs.readFileSync(path.resolve('src/screens/DevoteesScreens.tsx'), 'utf8');
    assert.ok(devoteesSource.includes('activated-existing-account'));
  });
});
