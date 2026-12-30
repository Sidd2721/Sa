import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  adminRenameBatchWithClient,
  adminRenameCenterWithClient,
  createAccountWithClient,
  findDisallowedBodyLinks,
  formatStaffError,
  isTestOnlyPreviewAllowed,
  parseBulkInviteCsv,
  resetTempPasswordWithClient,
  validateHttpsLink,
  validateOrgRenameName,
} from './adminData.js';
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

  it('allows plain text with https links and blocks HTML or non-https links in body', () => {
    assert.equal(findDisallowedBodyLinks('Join us at https://example.org/meeting at 7 PM IST.'), null);
    assert.match(findDisallowedBodyLinks('See http://example.org/bad') ?? '', /https:\/\//);
    assert.match(findDisallowedBodyLinks('<script>alert(1)</script>') ?? '', /HTML/);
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

  it('shows Google sign-in by default while keeping unfinished dashboard areas hidden', () => {
    const signInSource = fs.readFileSync(path.resolve('src/screens/AdminSignIn.tsx'), 'utf8');
    assert.match(signInSource, /VITE_ENABLE_GOOGLE_AUTH/);
    assert.match(signInSource, /!== 'false'/);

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
