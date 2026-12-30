import { googleProvider, type AuthProvider, type SignOutMode } from '@sadhana/shared';
import { registerPlugin } from '@capacitor/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clientConfig, isClientConfigured, missingClientConfig } from '../config';
import { unregisterConsumerPushNotifications } from '../notifications/pushRegistration';

export type AuthIntent = { provider: AuthProvider; nonce: string; redirectTo?: string };
export type CaptchaToken = string | undefined;
export type NativeGoogleBridge = {
  signIn(options: { serverClientId: string; nonce: string }): Promise<{ idToken?: string }>;
};

const nativeGoogle = registerPlugin<NativeGoogleBridge>('SadhanaGoogleSignIn');

export function createNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function googleIntent(isAndroid: boolean, redirectTo = `${location.origin}/auth/callback`): AuthIntent {
  return { provider: googleProvider(isAndroid), nonce: createNonce(), redirectTo };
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

export function getSupabaseClient(): SupabaseClient | null {
  if (supabase !== undefined) return supabase;
  supabase = isClientConfigured()
    ? createClient(clientConfig.supabaseUrl, clientConfig.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
    : null;
  return supabase;
}

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function exchangeNativeGoogleToken(
  client: Pick<SupabaseClient, 'auth'>,
  bridge: NativeGoogleBridge,
  intent: AuthIntent,
  serverClientId: string,
): Promise<void> {
  if (!serverClientId) {
    throw new Error('GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED: set VITE_GOOGLE_WEB_CLIENT_ID to the Web OAuth client ID.');
  }
  const response = await bridge.signIn({ serverClientId, nonce: intent.nonce });
  if (!response.idToken) throw new Error('GOOGLE_ID_TOKEN_MISSING: Google did not return an identity token.');
  const { error } = await client.auth.signInWithIdToken({
    provider: 'google',
    token: response.idToken,
    nonce: intent.nonce,
  });
  throwIfError(error);
}

export function configuredAuthClient(): AuthClient {
  const client = getSupabaseClient();
  if (!client) return unavailableAuthClient();
  return {
    async signInWithGoogle(intent) {
      if (intent.provider === 'google-native') {
        await exchangeNativeGoogleToken(client, nativeGoogle, intent, clientConfig.googleWebClientId);
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          ...(intent.redirectTo ? { redirectTo: intent.redirectTo } : {}),
          queryParams: { nonce: intent.nonce },
        },
      });
      throwIfError(error);
    },
    async signInWithPassword(email, password, captchaToken) {
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });
      throwIfError(error);
    },
    async signUp(email, password, captchaToken) {
      const { error } = await client.auth.signUp({
        email,
        password,
        options: { ...(captchaToken ? { captchaToken } : {}), emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      throwIfError(error);
    },
    async resetPassword(email, captchaToken) {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
        ...(captchaToken ? { captchaToken } : {}),
      });
      throwIfError(error);
    },
    async signOut(mode) {
      await unregisterConsumerPushNotifications(client);
      const { error } = await client.auth.signOut({ scope: mode === 'all-devices' ? 'global' : 'local' });
      throwIfError(error);
    },
  };
}

export function authConfigurationError(): string | null {
  const missing = missingClientConfig();
  return missing.length ? `AUTH_NOT_CONFIGURED: missing ${missing.join(', ')}` : null;
}

export function unavailableAuthClient(): AuthClient {
  const unavailable = async (): Promise<void> => { throw new Error('AUTH_NOT_CONFIGURED: connect the TEST Supabase project before using sign-in.'); };
  return { signInWithGoogle: unavailable, signInWithPassword: unavailable, signUp: unavailable, resetPassword: unavailable, signOut: unavailable };
}
