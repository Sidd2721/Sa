import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  beginStaffGoogleSignInWithClient,
  completeStaffOAuthCallbackWithClient,
  restoreStaffSessionWithClient,
  startStaffTotpEnrollmentWithClient,
  toTotpQrDataUrl,
  type StaffAuthClientLike,
  type StaffTotpEnrollmentClientLike,
} from './client.js';

describe('TOTP QR formatting', () => {
  it('converts raw SVG into a data URL and preserves existing data URLs', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>';
    const encoded = toTotpQrDataUrl(svg);
    assert.ok(encoded.startsWith('data:image/svg+xml;utf-8,'));
    assert.equal(toTotpQrDataUrl(encoded), encoded);
  });
});

function createMockClient(options: {
  sessionUser?: { id: string; email?: string | null } | null;
  aal?: 'aal1' | 'aal2';
  staffMember?: { role: string; center_id: string | null } | null;
  profile?: { status: string; access_until: string | null } | null;
  staffContext?: { role: 'admin' | 'in_charge'; center_id: string | null } | null;
  exchangeError?: string | null;
} = {}): {
  client: StaffAuthClientLike;
  oauthCalls: Array<{ provider: string; options?: Record<string, unknown> }>;
  exchangeCalls: string[];
} {
  const oauthCalls: Array<{ provider: string; options?: Record<string, unknown> }> = [];
  const exchangeCalls: string[] = [];
  let currentSession = options.sessionUser
    ? { user: { id: options.sessionUser.id, email: options.sessionUser.email ?? 'staff@example.org' } }
    : null;

  const client: StaffAuthClientLike = {
    auth: {
      async getSession() {
        return { data: { session: currentSession }, error: null };
      },
      async signInWithOAuth(params) {
        oauthCalls.push(params as { provider: string; options?: Record<string, unknown> });
        return { error: null };
      },
      async exchangeCodeForSession(code: string) {
        exchangeCalls.push(code);
        if (options.exchangeError) {
          return { data: { session: null }, error: { message: options.exchangeError } };
        }
        currentSession = {
          user: {
            id: options.sessionUser?.id ?? 'user-1',
            email: options.sessionUser?.email ?? 'google-user@example.org',
          },
        };
        return { data: { session: currentSession }, error: null };
      },
      mfa: {
        async getAuthenticatorAssuranceLevel() {
          return { data: { currentLevel: options.aal ?? 'aal1' }, error: null };
        },
      },
    },
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === 'staff_members') {
                    return { data: options.staffMember ?? null, error: null };
                  }
                  if (table === 'profiles') {
                    return { data: options.profile ?? null, error: null };
                  }
                  return { data: null, error: null };
                },
              };
            },
          };
        },
      };
    },
    async rpc(fn: string) {
      if (fn === 'current_staff_context') {
        if (!options.staffContext) {
          return { data: null, error: { message: 'staff_required' } };
        }
        return { data: options.staffContext, error: null };
      }
      return { data: null, error: null };
    },
  };

  return { client, oauthCalls, exchangeCalls };
}

describe('admin Google OAuth PKCE setup', () => {
  it('uses PKCE flowType on createClient and passes scopes + select_account without raw nonce', async () => {
    const clientSource = fs.readFileSync(path.resolve('src/auth/client.ts'), 'utf8');
    assert.match(clientSource, /flowType:\s*['"]pkce['"]/);

    const { client, oauthCalls } = createMockClient();
    await beginStaffGoogleSignInWithClient(client, 'https://admin.example.org/auth/callback');
    assert.equal(oauthCalls.length, 1);
    assert.equal(oauthCalls[0]!.provider, 'google');
    assert.equal(oauthCalls[0]!.options?.scopes, 'openid email profile');
    assert.deepEqual(oauthCalls[0]!.options?.queryParams, { prompt: 'select_account' });
  });
});

describe('restoreStaffSession eligibility guard before TOTP', () => {
  it('returns forbidden (never totp_required) for non-staff Google users at aal1', async () => {
    const { client } = createMockClient({
      sessionUser: { id: 'devotee-1', email: 'devotee@example.org' },
      aal: 'aal1',
      staffMember: null,
      profile: { status: 'active', access_until: null },
    });
    const res = await restoreStaffSessionWithClient(client);
    assert.equal(res.kind, 'forbidden');
    if (res.kind === 'forbidden') {
      assert.equal(res.email, 'devotee@example.org');
    }
  });

  it('returns forbidden for inactive or expired staff accounts at aal1', async () => {
    const { client: pendingClient } = createMockClient({
      sessionUser: { id: 'staff-pending', email: 'pending@example.org' },
      aal: 'aal1',
      staffMember: { role: 'in_charge', center_id: 'c1' },
      profile: { status: 'pending', access_until: null },
    });
    assert.equal((await restoreStaffSessionWithClient(pendingClient)).kind, 'forbidden');

    const { client: expiredClient } = createMockClient({
      sessionUser: { id: 'staff-expired', email: 'expired@example.org' },
      aal: 'aal1',
      staffMember: { role: 'admin', center_id: null },
      profile: { status: 'active', access_until: '2020-01-01' },
    });
    assert.equal((await restoreStaffSessionWithClient(expiredClient)).kind, 'forbidden');
  });

  it('returns totp_required for active eligible staff at aal1 and authenticated at aal2', async () => {
    const { client: aal1Client } = createMockClient({
      sessionUser: { id: 'admin-1', email: 'admin@example.org' },
      aal: 'aal1',
      staffMember: { role: 'admin', center_id: null },
      profile: { status: 'active', access_until: null },
    });
    assert.deepEqual(await restoreStaffSessionWithClient(aal1Client), {
      kind: 'totp_required',
      email: 'admin@example.org',
    });

    const { client: aal2Client } = createMockClient({
      sessionUser: { id: 'admin-1', email: 'admin@example.org' },
      aal: 'aal2',
      staffMember: { role: 'admin', center_id: null },
      profile: { status: 'active', access_until: null },
      staffContext: { role: 'admin', center_id: null },
    });
    assert.deepEqual(await restoreStaffSessionWithClient(aal2Client), {
      kind: 'authenticated',
      email: 'admin@example.org',
      context: { role: 'admin', center_id: null },
    });
  });
});

describe('admin OAuth callback handling', () => {
  it('surfaces query/hash OAuth errors without exchanging code', async () => {
    const { client, exchangeCalls } = createMockClient();
    const res = await completeStaffOAuthCallbackWithClient(
      client,
      '?error=access_denied&error_description=Access%20denied%20by%20user',
      '',
    );
    assert.equal(res.status, 'error');
    if (res.status === 'error') {
      assert.match(res.message, /Access denied/i);
    }
    assert.equal(exchangeCalls.length, 0);

    const hashErr = await completeStaffOAuthCallbackWithClient(
      client,
      '',
      '#error=server_error&error_description=Unable+to+exchange+external+code',
    );
    assert.equal(hashErr.status, 'error');
    if (hashErr.status === 'error') {
      assert.match(hashErr.message, /Unable to exchange external code/i);
    }
  });

  it('exchanges ?code= once if session is absent and skips duplicate exchange if session already exists', async () => {
    const fresh = createMockClient({
      aal: 'aal1',
      staffMember: { role: 'admin', center_id: null },
      profile: { status: 'active', access_until: null },
    });
    const resFresh = await completeStaffOAuthCallbackWithClient(fresh.client, '?code=pkce-123', '');
    assert.deepEqual(fresh.exchangeCalls, ['pkce-123']);
    assert.equal(resFresh.status, 'session');
    if (resFresh.status === 'session') {
      assert.equal(resFresh.session.kind, 'totp_required');
    }

    const alreadyDetected = createMockClient({
      sessionUser: { id: 'non-staff', email: 'visitor@example.org' },
      aal: 'aal1',
      staffMember: null,
      profile: { status: 'active', access_until: null },
    });
    const resDetected = await completeStaffOAuthCallbackWithClient(alreadyDetected.client, '?code=pkce-456', '');
    assert.deepEqual(alreadyDetected.exchangeCalls, []);
    assert.equal(resDetected.status, 'session');
    if (resDetected.status === 'session') {
      assert.equal(resDetected.session.kind, 'forbidden');
    }
  });
});

describe('admin initial devotee pagination', () => {
  it('requests 50 devotees per page on initial load', () => {
    const adminDataSource = fs.readFileSync(path.resolve('src/ui/adminData.ts'), 'utf8');
    assert.match(adminDataSource, /get_staff_devotees',\s*\{[^}]*p_limit:\s*50/);
  });
});

describe('first-time TOTP enrollment deduplication (#162)', () => {
  it('deduplicates concurrent and back-to-back enrollment calls to a single /factors enroll', async () => {
    const allFactors: Array<{ id: string; factor_type: string; status: string }> = [];
    let enrollCount = 0;
    let unenrollCount = 0;

    const client: StaffTotpEnrollmentClientLike = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: 'staff-new-1', email: 'new-admin@example.org' } } },
          error: null,
        }),
        signInWithOAuth: async () => ({ error: null }),
        exchangeCodeForSession: async () => ({ data: { session: null }, error: null }),
        mfa: {
          getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1' }, error: null }),
          listFactors: async () => ({
            data: {
              totp: allFactors.filter((f) => f.status === 'verified'),
              all: [...allFactors],
            },
            error: null,
          }),
          challenge: async ({ factorId }) => ({ data: { id: `ch-${factorId}` }, error: null }),
          enroll: async () => {
            enrollCount += 1;
            const id = `factor-${enrollCount}`;
            await new Promise((resolve) => setTimeout(resolve, 15));
            allFactors.push({ id, factor_type: 'totp', status: 'unverified' });
            return {
              data: {
                id,
                totp: {
                  qr_code: `<svg><text>${id}</text></svg>`,
                  secret: `SECRET_${id}`,
                  uri: `otpauth://totp/${id}`,
                },
              },
              error: null,
            };
          },
          unenroll: async ({ factorId }) => {
            unenrollCount += 1;
            const idx = allFactors.findIndex((f) => f.id === factorId);
            if (idx >= 0) allFactors.splice(idx, 1);
            return { error: null };
          },
        },
      },
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              if (table === 'staff_members') return { data: { role: 'admin', center_id: null }, error: null };
              return { data: { status: 'active', access_until: null }, error: null };
            },
          }),
        }),
      }),
      rpc: async () => ({ data: null, error: null }),
    };

    // Simulate submitPassword catch + App.tsx totp mount racing concurrently
    const [first, second] = await Promise.all([
      startStaffTotpEnrollmentWithClient(client),
      startStaffTotpEnrollmentWithClient(client),
    ]);
    assert.equal(enrollCount, 1);
    assert.equal(unenrollCount, 0);
    assert.equal(first.kind, 'enroll');
    assert.equal(second.kind, 'enroll');
    if (first.kind === 'enroll' && second.kind === 'enroll') {
      assert.equal(first.factorId, second.factorId);
    }

    // Immediate back-to-back mount call reuses the active unverified enrollment without racing
    const third = await startStaffTotpEnrollmentWithClient(client);
    assert.equal(enrollCount, 1);
    assert.equal(unenrollCount, 0);
    if (first.kind === 'enroll' && third.kind === 'enroll') {
      assert.equal(third.factorId, first.factorId);
    }

    // Explicit "New QR" forceNew creates a fresh enrollment cleanly
    const forced = await startStaffTotpEnrollmentWithClient(client, { forceNew: true });
    assert.equal(enrollCount, 2);
    assert.equal(unenrollCount, 1);
    assert.equal(forced.kind, 'enroll');
    if (forced.kind === 'enroll') {
      assert.equal(forced.factorId, 'factor-2');
    }

    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.match(appSource, /key="staff-auth"/);
    const signInSource = fs.readFileSync(path.resolve('src/screens/AdminSignIn.tsx'), 'utf8');
    assert.match(signInSource, /enrollmentStartedRef/);
  });
});
