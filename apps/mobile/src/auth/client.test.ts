import assert from 'node:assert/strict';
import test from 'node:test';
import {
  completeWebOAuthCallback,
  exchangeNativeGoogleToken,
  mapAuthError,
  sha256Hex,
  startWebGoogleOAuth,
  verifyActiveSessionOnServer,
  verifyTokenHash,
  type AuthIntent,
  type SocialLoginBridge,
} from './client.js';
import { resolveSignInScreenState } from './signInMode.js';

test('sha256Hex computes lowercase SHA-256 hex matching WebCrypto', async () => {
  const digest = await sha256Hex('nonce-for-this-attempt');
  assert.equal(digest.length, 64);
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(digest, await sha256Hex('nonce-for-this-attempt'));
});

test('native Google exchange initializes SocialLogin with webClientId, sends SHA-256 hex digest to Google, and raw nonce to Supabase', async () => {
  const intent: AuthIntent = { provider: 'google-native', nonce: 'raw-nonce-for-this-attempt' };
  const expectedDigest = await sha256Hex(intent.nonce);
  const initCalls: Array<{ webClientId: string }> = [];
  const loginCalls: Array<{ nonce: string }> = [];
  const bridge: SocialLoginBridge = {
    async initialize(webClientId) {
      initCalls.push({ webClientId });
    },
    async login(nonceDigest) {
      loginCalls.push({ nonce: nonceDigest });
      return { idToken: 'test-only-google-id-token' };
    },
  };
  let supabaseCall: Record<string, string> | undefined;
  const client = {
    auth: {
      async signInWithIdToken(input: { provider: string; token: string; nonce: string }) {
        supabaseCall = input;
        return { error: null };
      },
    },
  } as never;

  await exchangeNativeGoogleToken(client, bridge, intent, 'test-web-client.apps.googleusercontent.com');

  assert.deepEqual(initCalls, [{ webClientId: 'test-web-client.apps.googleusercontent.com' }]);
  assert.deepEqual(loginCalls, [{ nonce: expectedDigest }]);
  assert.deepEqual(supabaseCall, {
    provider: 'google',
    token: 'test-only-google-id-token',
    nonce: 'raw-nonce-for-this-attempt',
  });
});

test('native Google exchange fails closed when the Test Web client ID is absent', async () => {
  const intent: AuthIntent = { provider: 'google-native', nonce: 'nonce' };
  const bridge: SocialLoginBridge = {
    async initialize() {},
    async login() { return { idToken: 'unused' }; },
  };
  const client = { auth: { signInWithIdToken: async () => ({ error: null }) } } as never;

  await assert.rejects(
    exchangeNativeGoogleToken(client, bridge, intent, ''),
    /GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED/,
  );
});

test('mapAuthError maps Google, Supabase, network, cancel, and uninvited messages clearly', () => {
  assert.match(mapAuthError(new Error('Developer console is not set up correctly [28444]')), /SHA-1|package name/i);
  assert.match(mapAuthError(new Error('ApiException: 10:')), /SHA-1|package name/i);
  assert.match(mapAuthError(new Error('Unacceptable audience in id_token')), /Web OAuth client ID/i);
  assert.match(mapAuthError(new Error('Error 400: redirect_uri_mismatch')), /redirect URI/i);
  assert.match(mapAuthError(new Error('Access blocked: This app is currently being tested')), /testing mode|test user/i);
  assert.match(mapAuthError(new Error('USER_CANCELLED: Google Sign-In cancelled by user')), /cancelled/i);
  assert.match(mapAuthError(new Error('TypeError: Failed to fetch')), /offline|network/i);
  assert.match(mapAuthError(new Error('uninvited')), /This email has not been invited yet/i);
  const missingTokenMsg = mapAuthError(new Error('GOOGLE_ID_TOKEN_MISSING: Google did not return an identity token.'));
  assert.doesNotMatch(missingTokenMsg, /GOOGLE_ID_TOKEN_MISSING/);
  assert.match(missingTokenMsg, /Google/i);
  const notConfiguredMsg = mapAuthError(new Error('AUTH_NOT_CONFIGURED: missing VITE_SUPABASE_URL'));
  assert.doesNotMatch(notConfiguredMsg, /AUTH_NOT_CONFIGURED|VITE_/);
  assert.match(notConfiguredMsg, /not available|configured/i);
});

test('verifyTokenHash calls supabase.auth.verifyOtp and rejects empty token hashes', async () => {
  let received: { token_hash: string; type: string } | undefined;
  const fakeClient = {
    auth: {
      async verifyOtp(input: { token_hash: string; type: string }) {
        received = input;
        return { data: { session: null, user: null }, error: null };
      },
    },
  } as never;

  await verifyTokenHash('hash-abc-123', 'signup', fakeClient);
  assert.deepEqual(received, { token_hash: 'hash-abc-123', type: 'signup' });

  await assert.rejects(verifyTokenHash('', 'recovery', fakeClient), /invalid|missing/i);
});

test('startWebGoogleOAuth passes openid email profile scopes and prompt select_account', async () => {
  let captured: Record<string, unknown> | undefined;
  const fakeClient = {
    auth: {
      async signInWithOAuth(input: Record<string, unknown>) {
        captured = input;
        return { error: null };
      },
    },
  } as never;

  await startWebGoogleOAuth(fakeClient, 'https://sadhana-mobile.vercel.app/auth/callback');
  assert.deepEqual(captured, {
    provider: 'google',
    options: {
      redirectTo: 'https://sadhana-mobile.vercel.app/auth/callback',
      scopes: 'openid email profile',
      queryParams: { prompt: 'select_account' },
    },
  });
});

test('completeWebOAuthCallback handles ?error, existing session, and PKCE ?code exchange cleanly', async () => {
  const errResult = await completeWebOAuthCallback('?error=access_denied&error_description=User+cancelled', '', {} as never);
  assert.equal(errResult.status, 'error');
  assert.match(errResult.message ?? '', /cancelled/i);

  const hashErrResult = await completeWebOAuthCallback('', '#error_description=Access+blocked', {} as never);
  assert.equal(hashErrResult.status, 'error');
  assert.match(hashErrResult.message ?? '', /testing mode|access blocked/i);

  let exchangeCalls = 0;
  const alreadySignedInClient = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'u1' } } }, error: null }; },
      async exchangeCodeForSession() { exchangeCalls += 1; return { data: { session: null }, error: null }; },
    },
    rpc: async () => ({ error: null }),
  } as never;
  const existing = await completeWebOAuthCallback('?code=pkce-already', '', alreadySignedInClient);
  assert.equal(existing.status, 'ok');
  assert.equal(exchangeCalls, 0);

  let exchangedCode: string | null = null;
  const pkceClient = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      async exchangeCodeForSession(code: string) {
        exchangedCode = code;
        return { data: { session: { user: { id: 'u2' } } }, error: null };
      },
    },
    rpc: async () => ({ error: null }),
  } as never;
  const exchanged = await completeWebOAuthCallback('?code=pkce-123', '', pkceClient);
  assert.equal(exchanged.status, 'ok');
  assert.equal(exchangedCode, 'pkce-123');
});

test('resolveSignInScreenState is password-only by default and allows an explicit Google opt-in', () => {
  const v1Default = resolveSignInScreenState({
    emailAuthFlag: undefined,
    signupEnabledFlag: undefined,
    pauseSignup: false,
    requestedMode: 'invited',
  });
  assert.equal(v1Default.v1PasswordOnly, true);
  assert.equal(v1Default.googleAuthEnabled, false);
  assert.equal(v1Default.emailAuthEnabled, true);
  assert.equal(v1Default.turnstileEnabled, false);
  assert.equal(v1Default.signupDisabled, true);
  assert.equal(v1Default.resetDisabled, true);
  assert.equal(v1Default.effectiveMode, 'sign-in');

  const v1GoogleOptIn = resolveSignInScreenState({
    emailAuthFlag: 'true',
    signupEnabledFlag: 'true',
    googleAuthFlag: 'true',
    pauseSignup: false,
    requestedMode: 'reset',
  });
  assert.equal(v1GoogleOptIn.effectiveMode, 'sign-in');
  assert.equal(v1GoogleOptIn.googleAuthEnabled, true);
});

test('verifyActiveSessionOnServer signs out locally when server rejects session (password reset / suspended), preserves session offline', async () => {
  let signOutScope: string | null = null;
  const revokedClient = {
    auth: {
      async getUser() {
        return { data: { user: null }, error: { message: 'User from sub claim in JWT does not exist', status: 403 } };
      },
      async signOut(opts?: { scope?: string }) {
        signOutScope = opts?.scope ?? 'default';
        return { error: null };
      },
    },
  } as never;

  const revokedResult = await verifyActiveSessionOnServer(revokedClient);
  assert.equal(revokedResult.valid, false);
  assert.equal(revokedResult.signedOut, true);
  assert.equal(signOutScope, 'local');

  let offlineSignedOut = false;
  const offlineClient = {
    auth: {
      async getUser() {
        return { data: { user: null }, error: { message: 'TypeError: Failed to fetch' } };
      },
      async signOut() {
        offlineSignedOut = true;
        return { error: null };
      },
    },
  } as never;

  const offlineResult = await verifyActiveSessionOnServer(offlineClient);
  assert.equal(offlineResult.valid, true);
  assert.equal(offlineResult.signedOut, false);
  assert.equal(offlineResult.offline, true);
  assert.equal(offlineSignedOut, false);
});

test('maps Android [16] reauth failure and PKCE verifier errors cleanly, and recovers if detectSessionInUrl already exchanged session', async () => {
  assert.match(
    mapAuthError(new Error('Google Sign-In failed: [16] Account reauth failed.')),
    /re-authentication failed/i,
  );
  assert.match(
    mapAuthError(new Error('PKCE code verifier not found in storage.')),
    /another browser or window/i,
  );

  let sessionReads = 0;
  const raceClient = {
    auth: {
      async getSession() {
        sessionReads += 1;
        return { data: { session: sessionReads >= 2 ? { user: { id: 'u3' } } : null }, error: null };
      },
      async exchangeCodeForSession() {
        return { data: { session: null }, error: { message: 'PKCE code verifier not found in storage.' } };
      },
    },
    rpc: async () => ({ error: null }),
  } as never;

  const recovered = await completeWebOAuthCallback('?code=pkce-race', '', raceClient);
  assert.equal(recovered.status, 'ok');
  assert.equal(sessionReads, 2);
});
