/// <reference types="vite/client" />

export type RuntimeEnvironment = 'test' | 'live';

type ClientEnv = ImportMetaEnv & {
  readonly VITE_SADHANA_ENV?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_GIT_COMMIT?: string;
};

const env = ((import.meta as ImportMeta & { env?: ClientEnv }).env ?? {}) as ClientEnv;
const runtime: RuntimeEnvironment = env.VITE_SADHANA_ENV === 'live' ? 'live' : 'test';

export const clientConfig = Object.freeze({
  runtime,
  supabaseUrl: env.VITE_SUPABASE_URL?.trim() ?? '',
  supabasePublishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '',
  googleWebClientId: env.VITE_GOOGLE_WEB_CLIENT_ID?.trim() ?? '',
  turnstileSiteKey: env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '',
});

declare const __ADMIN_APP_VERSION__: string | undefined;
declare const __ADMIN_GIT_COMMIT__: string | undefined;

export const appBuildInfo = Object.freeze({
  version: typeof __ADMIN_APP_VERSION__ === 'string' && __ADMIN_APP_VERSION__ ? __ADMIN_APP_VERSION__ : '0.1.0',
  commit:
    env.VITE_GIT_COMMIT?.trim().slice(0, 7)
    || (typeof __ADMIN_GIT_COMMIT__ === 'string' && __ADMIN_GIT_COMMIT__ ? __ADMIN_GIT_COMMIT__ : 'local'),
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
