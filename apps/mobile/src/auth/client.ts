import { SocialLogin } from '@capgo/capacitor-social-login';
import { Capacitor } from '@capacitor/core';
import { googleProvider, type AuthProvider, type SignOutMode } from '@sadhana/shared';
import { createClient, type EmailOtpType, type SupabaseClient } from '@supabase/supabase-js';
import { clientConfig, isClientConfigured, missingClientConfig } from '../config';
import { unregisterConsumerPushNotifications } from '../notifications/pushRegistration';
import {
  createSupabaseStorageAdapter,
  migrateLegacySupabaseSession,
  NativeSecureStorage,
} from './sessionStore';

export type AuthIntent = { provider: AuthProvider; nonce: string; redirectTo?: string };
export type CaptchaToken = string | undefined;

export interface SocialLoginBridge {
  initialize(webClientId: string): Promise<void>;
  login(nonceDigest: string): Promise<{ idToken?: string | null }>;
}

let initializedWebClientId: string | null = null;

const capgoSocialLoginBridge: SocialLoginBridge = {
  async initialize(webClientId: string) {
    if (initializedWebClientId === webClientId) return;
    await SocialLogin.initialize({
      google: {
        webClientId,
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
    });
    initializedWebClientId = webClientId;
  },
  async login(nonceDigest: string) {
    const response = await SocialLogin.login({
      provider: 'google',
      options: {
        nonce: nonceDigest,
        style: 'standard',
        filterByAuthorizedAccounts: false,
        autoSelectEnabled: false,
      },
    });
    const result = response.result as { idToken?: string | null; responseType?: string };
    return { idToken: result.idToken ?? null };
  },
};

export function createNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function googleIntent(
  isAndroid: boolean,
  redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : 'https://localhost/auth/callback',
): AuthIntent {
  return { provider: googleProvider(isAndroid), nonce: createNonce(), redirectTo };
}

export function mapAuthError(cause: unknown): string {
  const raw = cause instanceof Error
    ? cause.message
    : typeof cause === 'object' && cause !== null && 'message' in cause
      ? String((cause as { message: unknown }).message)
      : String(cause ?? '');
  const text = raw.trim();
  const lower = text.toLowerCase();

  if (text.includes('GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED')) {
    return 'Google Sign-In is not configured for this build.';
  }
  if (text.includes('GOOGLE_ID_TOKEN_MISSING')) {
    return 'Google did not return a sign-in token. Please try again.';
  }
  if (text.includes('AUTH_NOT_CONFIGURED')) {
    return 'Sign-in service is not configured for this build yet.';
  }
  if (lower.includes('28444') || lower.includes('28404') || lower.includes('developer console') || /(?:^|\s|:)10(?::|$)/.test(text)) {
    return 'Google Sign-In configuration mismatch (code 10/28444): check that the Android package name (org.sadhana.app) and signing SHA-1 match the Google Cloud Android OAuth client.';
  }
  if (lower.includes('unacceptable audience')) {
    return 'Google Sign-In audience mismatch: verify the Web OAuth client ID is listed first in the Supabase Google provider settings.';
  }
  if (lower.includes('redirect_uri_mismatch')) {
    return 'Google redirect URI mismatch: confirm the Web OAuth client allows the Supabase /auth/v1/callback URI.';
  }
  if (lower.includes('access blocked') || lower.includes('access_blocked') || lower.includes('org_internal')) {
    return 'Access blocked by Google OAuth consent screen: the app is in testing mode — ask the owner to add your email as a test user or publish the consent screen.';
  }
  if (lower.includes('account reauth failed') || /\[16\]|\bcode\s*16\b/.test(lower)) {
    return 'Google account re-authentication failed on this device. Confirm your Google account on this phone and try again, or sign in with your center email and password.';
  }
  if (lower.includes('pkce') || lower.includes('code verifier')) {
    return 'Your sign-in link was started in another browser or window. Please tap Sign in again from this browser.';
  }
  if (lower.includes('signups not allowed')) {
    return 'New account sign-up is closed on this server. Sign in with an account created by your center, or ask the owner to allow new Google sign-ins.';
  }
  if (lower.includes('user_cancelled') || lower.includes('cancelled') || lower.includes('canceled')) {
    return 'Google Sign-In was cancelled.';
  }
  if (lower.includes('uninvited') || lower.includes('not invited')) {
    return 'This email has not been invited yet. Ask your center in-charge or admin to invite your email.';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('offline')
  ) {
    return 'You appear to be offline or unable to reach the network. Check your connection and try again.';
  }
  if (lower.includes('otp_expired') || lower.includes('token has expired') || lower.includes('invalid token')) {
    return 'This verification link has expired or has already been used. Please request a new link.';
  }
  if (lower.includes('captcha')) {
    return 'Security verification failed. Please complete the check and try again.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  return text || 'Unable to complete authentication.';
}

/** Adapter boundary: the real Supabase/Capacitor implementation is injected by deployment config. */
export interface AuthClient {
  signInWithGoogle(intent: AuthIntent, captchaToken?: CaptchaToken): Promise<void>;
  signInWithPassword(email: string, password: string, captchaToken?: CaptchaToken): Promise<void>;
  signUp(email: string, password: string, captchaToken?: CaptchaToken): Promise<void>;
  resetPassword(email: string, captchaToken?: CaptchaToken): Promise<void>;
  signOut(mode: SignOutMode): Promise<void>;
}

let supabase: SupabaseClient | null | undefined;
let migrationPromise: Promise<void> | null = null;
const nativeSecureStorage = new NativeSecureStorage();

export async function ensureSessionStorageMigrated(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (!migrationPromise) {
    migrationPromise = migrateLegacySupabaseSession(nativeSecureStorage)
      .then(() => undefined)
      .catch(() => undefined);
  }
  await migrationPromise;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (supabase !== undefined) return supabase;
  if (!isClientConfigured()) {
    supabase = null;
    return supabase;
  }
  const isNative = Capacitor.isNativePlatform();
  const storage = createSupabaseStorageAdapter({
    isNative,
    secureStorage: nativeSecureStorage,
    localStorageRef: typeof localStorage !== 'undefined' ? localStorage : undefined,
  });
  supabase = createClient(clientConfig.supabaseUrl, clientConfig.supabasePublishableKey, {
    auth: {
      storage,
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  if (isNative) {
    void ensureSessionStorageMigrated();
  }
  return supabase;
}

function throwMappedError(error: { message: string } | null): void {
  if (error) throw new Error(mapAuthError(error));
}

export async function exchangeNativeGoogleToken(
  client: Pick<SupabaseClient, 'auth'>,
  bridge: SocialLoginBridge,
  intent: AuthIntent,
  webClientId: string,
): Promise<void> {
  if (!webClientId.trim()) {
    throw new Error('GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED: set VITE_GOOGLE_WEB_CLIENT_ID to the Web OAuth client ID.');
  }
  const nonceDigest = await sha256Hex(intent.nonce);
  await bridge.initialize(webClientId.trim());
  let response: { idToken?: string | null };
  try {
    response = await bridge.login(nonceDigest);
  } catch (cause) {
    throw new Error(mapAuthError(cause));
  }
  if (!response.idToken) {
    throw new Error('GOOGLE_ID_TOKEN_MISSING: Google did not return an identity token.');
  }
  const { error } = await client.auth.signInWithIdToken({
    provider: 'google',
    token: response.idToken,
    nonce: intent.nonce,
  });
  throwMappedError(error);
}

export async function verifyTokenHash(
  tokenHash: string,
  type: EmailOtpType,
  clientOverride?: Pick<SupabaseClient, 'auth'>,
): Promise<void> {
  const trimmed = tokenHash.trim();
  if (!trimmed) {
    throw new Error('Invalid or missing verification token.');
  }
  const client = clientOverride ?? getSupabaseClient();
  if (!client) {
    throw new Error('AUTH_NOT_CONFIGURED: connect the TEST Supabase project before verifying links.');
  }
  const { error } = await client.auth.verifyOtp({
    token_hash: trimmed,
    type,
  });
  throwMappedError(error);
}

export async function updatePasswordWithSession(
  newPassword: string,
  clientOverride?: Pick<SupabaseClient, 'auth'>,
): Promise<void> {
  const client = clientOverride ?? getSupabaseClient();
  if (!client) {
    throw new Error('AUTH_NOT_CONFIGURED: connect the TEST Supabase project before updating password.');
  }
  const { error } = await client.auth.updateUser({ password: newPassword });
  throwMappedError(error);
}

async function recordLoginEventBestEffort(client: Pick<SupabaseClient, 'rpc'>, provider: string): Promise<void> {
  try {
    await client.rpc('record_login_event', { p_provider: provider });
  } catch {
    // Non-blocking audit event; never fail sign-in on transient logging failure.
  }
}

export async function startWebGoogleOAuth(
  client: Pick<SupabaseClient, 'auth'>,
  redirectTo?: string,
): Promise<void> {
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      ...(redirectTo ? { redirectTo } : {}),
      scopes: 'openid email profile',
      queryParams: { prompt: 'select_account' },
    },
  });
  throwMappedError(error);
}

export type WebOAuthCallbackResult = Readonly<{
  status: 'ok' | 'error' | 'pending';
  message?: string;
}>;

const pendingCodeExchanges = new Map<string, Promise<WebOAuthCallbackResult>>();

export async function completeWebOAuthCallback(
  urlSearch: string,
  urlHash = '',
  clientOverride?: Pick<SupabaseClient, 'auth' | 'rpc'>,
): Promise<WebOAuthCallbackResult> {
  const searchParams = new URLSearchParams(urlSearch);
  const hashParams = new URLSearchParams(urlHash.startsWith('#') ? urlHash.slice(1) : urlHash);
  const rawError =
    searchParams.get('error_description') ??
    searchParams.get('error') ??
    hashParams.get('error_description') ??
    hashParams.get('error');
  if (rawError) {
    return { status: 'error', message: mapAuthError(rawError) };
  }

  const client = clientOverride ?? getSupabaseClient();
  if (!client) {
    return {
      status: 'error',
      message: 'AUTH_NOT_CONFIGURED: connect the TEST Supabase project before using sign-in.',
    };
  }

  const sessionRes = await client.auth.getSession();
  if (sessionRes.error) {
    return { status: 'error', message: mapAuthError(sessionRes.error) };
  }
  if (sessionRes.data.session?.user) {
    await recordLoginEventBestEffort(client, 'google');
    return { status: 'ok' };
  }

  const code = searchParams.get('code')?.trim();
  if (!code) {
    return { status: 'pending' };
  }

  const inFlight = pendingCodeExchanges.get(code);
  if (inFlight) return inFlight;

  const exchangePromise = (async (): Promise<WebOAuthCallbackResult> => {
    const exchangeRes = await client.auth.exchangeCodeForSession(code);
    if (exchangeRes.error) {
      const msg = (exchangeRes.error.message ?? '').toLowerCase();
      if (msg.includes('pkce') || msg.includes('code verifier')) {
        const retrySession = await client.auth.getSession();
        if (retrySession.data.session?.user) {
          await recordLoginEventBestEffort(client, 'google');
          return { status: 'ok' };
        }
      }
      return { status: 'error', message: mapAuthError(exchangeRes.error) };
    }
    if (exchangeRes.data.session?.user) {
      await recordLoginEventBestEffort(client, 'google');
      return { status: 'ok' };
    }
    return { status: 'pending' };
  })().finally(() => {
    pendingCodeExchanges.delete(code);
  });

  pendingCodeExchanges.set(code, exchangePromise);
  return exchangePromise;
}

export const resolveOAuthCallback = completeWebOAuthCallback;

export function configuredAuthClient(): AuthClient {
  const client = getSupabaseClient();
  if (!client) return unavailableAuthClient();
  return {
    async signInWithGoogle(intent) {
      if (intent.provider === 'google-native') {
        await exchangeNativeGoogleToken(client, capgoSocialLoginBridge, intent, clientConfig.googleWebClientId);
        await recordLoginEventBestEffort(client, 'google');
        return;
      }
      await startWebGoogleOAuth(client, intent.redirectTo);
    },
    async signInWithPassword(email, password, captchaToken) {
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });
      throwMappedError(error);
      await recordLoginEventBestEffort(client, 'email');
    },
    async signUp(email, password, captchaToken) {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
      const { error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          ...(captchaToken ? { captchaToken } : {}),
          emailRedirectTo: `${origin}/auth/confirm`,
        },
      });
      throwMappedError(error);
    },
    async resetPassword(email, captchaToken) {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/reset-password`,
        ...(captchaToken ? { captchaToken } : {}),
      });
      throwMappedError(error);
    },
    async signOut(mode) {
      await unregisterConsumerPushNotifications(client);
      const { error } = await client.auth.signOut({ scope: mode === 'all-devices' ? 'global' : 'local' });
      throwMappedError(error);
    },
  };
}

export type ServerSessionCheckResult = Readonly<{
  valid: boolean;
  signedOut: boolean;
  offline: boolean;
  reason?: string | undefined;
}>;

function isNetworkAuthCheckError(cause: unknown): boolean {
  if (!cause || typeof cause !== 'object') return false;
  const err = cause as { message?: unknown; status?: unknown };
  if (err.status === 401 || err.status === 403) return false;
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('timeout') ||
    msg.includes('econnrefused')
  );
}

/**
 * Verifies the persisted session against Supabase Auth so suspended accounts
 * or admin-forced password resets end access cleanly on an already signed-in
 * device, while preserving offline sessions when the network is unreachable.
 */
export async function verifyActiveSessionOnServer(
  client: Pick<SupabaseClient, 'auth'>,
): Promise<ServerSessionCheckResult> {
  try {
    const { data, error } = await client.auth.getUser();
    if (!error && data.user) {
      return { valid: true, signedOut: false, offline: false };
    }
    if (error && isNetworkAuthCheckError(error)) {
      return { valid: true, signedOut: false, offline: true };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false && (!error || !('status' in error) || (error as { status?: number }).status === 0)) {
      return { valid: true, signedOut: false, offline: true };
    }
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch {
      // Local sign-out failure must not leave the caller believing the session is valid.
    }
    return {
      valid: false,
      signedOut: true,
      offline: false,
      reason: error ? mapAuthError(error) : 'Your session ended. Please sign in again.',
    };
  } catch (cause) {
    if (isNetworkAuthCheckError(cause) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return { valid: true, signedOut: false, offline: true };
    }
    return { valid: false, signedOut: false, offline: false, reason: mapAuthError(cause) };
  }
}

export function authConfigurationError(): string | null {
  const missing = missingClientConfig();
  return missing.length ? `AUTH_NOT_CONFIGURED: missing ${missing.join(', ')}` : null;
}

export function unavailableAuthClient(): AuthClient {
  const unavailable = async (): Promise<void> => {
    throw new Error('AUTH_NOT_CONFIGURED: connect the TEST Supabase project before using sign-in.');
  };
  return {
    signInWithGoogle: unavailable,
    signInWithPassword: unavailable,
    signUp: unavailable,
    resetPassword: unavailable,
    signOut: unavailable,
  };
}
