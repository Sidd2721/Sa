/// <reference types="vite/client" />

export const APP_VERSION = '1.0.9';
export const APP_ANDROID_CODE = 10;
export const APP_COMMIT = (import.meta.env?.VITE_GIT_COMMIT as string | undefined)?.trim() || 'local';

export type RuntimeEnvironment = 'test' | 'live';

type ClientEnv = ImportMetaEnv & {
  readonly VITE_SADHANA_ENV?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_GIT_COMMIT?: string;
};

const env = (import.meta.env ?? {}) as ClientEnv;
const runtime: RuntimeEnvironment = env.VITE_SADHANA_ENV === 'live' ? 'live' : 'test';

export const clientConfig = Object.freeze({
  runtime,
  supabaseUrl: env.VITE_SUPABASE_URL?.trim() ?? '',
  supabasePublishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '',
  googleWebClientId: env.VITE_GOOGLE_WEB_CLIENT_ID?.trim() ?? '',
  turnstileSiteKey: env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '',
  appVersion: APP_VERSION,
  androidVersionCode: APP_ANDROID_CODE,
  appCommit: APP_COMMIT,
});

export function isClientConfigured(): boolean {
  return clientConfig.supabaseUrl.length > 0 && clientConfig.supabasePublishableKey.length > 0;
}

export function missingClientConfig(): string[] {
  const missing: string[] = [];
  if (!clientConfig.supabaseUrl) missing.push('VITE_SUPABASE_URL');
  if (!clientConfig.supabasePublishableKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY');
  return missing;
}
