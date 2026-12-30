#!/usr/bin/env node
import { pathToFileURL } from 'node:url';

const DEFAULT_EXPECTED_URLS = [
  'https://sadhana-mobile.vercel.app',
  'https://sadhana-admin-delta.vercel.app',
  'https://localhost',
];

// Gateway verify_jwt=false so ES256 asymmetric user JWTs reach client.auth.getUser() cleanly.
const EXPECTED_FUNCTION_JWT = {
  'save-entry': false,
  'delete-account': false,
  'create-account': false,
  'send-push': false,
  'send-reminders': false,
};

export function compareHostedSettings(authConfig, publicAuthSettings, functionsList, options = {}) {
  const expectedSiteUrl = (options.expectedSiteUrl ?? 'https://sadhana-mobile.vercel.app').replace(/\/$/, '');
  const expectedRedirectHosts = options.expectedRedirectHosts ?? DEFAULT_EXPECTED_URLS;
  const expectedWebClientIdPrefix = options.expectedWebClientId ?? '';

  const checks = [];
  const add = (name, ok, actual, expected) => checks.push({ name, ok, actual, expected });

  // Email confirmation ON => mailer_autoconfirm must be false
  add(
    'email_confirmation_on',
    authConfig?.mailer_autoconfirm === false && publicAuthSettings?.mailer_autoconfirm !== true,
    { mgmt_mailer_autoconfirm: authConfig?.mailer_autoconfirm, auth_settings: publicAuthSettings?.mailer_autoconfirm },
    'mailer_autoconfirm=false',
  );

  // Public sign-up setting (matches supabase/config.toml enable_signup = false => disable_signup = true unless intentionally enabled)
  add(
    'enable_signup_false',
    authConfig?.disable_signup === true,
    authConfig?.disable_signup,
    'disable_signup=true',
  );

  // Refresh token rotation enabled
  add(
    'refresh_token_rotation',
    authConfig?.refresh_token_rotation_enabled === true,
    authConfig?.refresh_token_rotation_enabled,
    true,
  );

  // Site URL
  const actualSiteUrl = String(authConfig?.site_url ?? '').replace(/\/$/, '');
  add(
    'site_url',
    actualSiteUrl === expectedSiteUrl,
    actualSiteUrl || '(empty)',
    expectedSiteUrl,
  );

  // Redirect allow-list
  const rawRedirects = String(authConfig?.uri_allow_list ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const missingHosts = expectedRedirectHosts.filter(
    (host) => !rawRedirects.some((entry) => entry.startsWith(host)),
  );
  add(
    'redirect_allow_list',
    missingHosts.length === 0,
    rawRedirects,
    `Contains ${expectedRedirectHosts.join(', ')}`,
  );

  // Google provider enabled & web client ID first
  const clientIds = String(authConfig?.external_google_client_id ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const webIdFirstOk = expectedWebClientIdPrefix
    ? clientIds[0] === expectedWebClientIdPrefix
    : clientIds.length >= 1;
  add(
    'google_provider',
    authConfig?.external_google_enabled === true && webIdFirstOk,
    { enabled: authConfig?.external_google_enabled, firstClientId: clientIds[0] ? `${clientIds[0].slice(0, 12)}...` : null, count: clientIds.length },
    'external_google_enabled=true and webClientId first',
  );

  // TOTP MFA enabled
  add(
    'mfa_totp_enabled',
    authConfig?.mfa_totp_enroll_enabled === true && authConfig?.mfa_totp_verify_enabled === true,
    { enroll: authConfig?.mfa_totp_enroll_enabled, verify: authConfig?.mfa_totp_verify_enabled },
    'enroll=true & verify=true',
  );

  // Rate limits configured
  const hasRateLimits =
    typeof authConfig?.rate_limit_email_sent === 'number' &&
    authConfig.rate_limit_email_sent > 0 &&
    typeof authConfig?.rate_limit_verify === 'number' &&
    authConfig.rate_limit_verify > 0;
  add(
    'auth_rate_limits',
    hasRateLimits,
    {
      email_sent: authConfig?.rate_limit_email_sent ?? null,
      verify: authConfig?.rate_limit_verify ?? null,
      token_refresh: authConfig?.rate_limit_token_refresh ?? null,
    },
    'Positive numeric rate limits configured',
  );

  // CAPTCHA / Turnstile
  add(
    'captcha_turnstile',
    authConfig?.security_captcha_enabled === true && authConfig?.security_captcha_provider === 'turnstile',
    { enabled: authConfig?.security_captcha_enabled, provider: authConfig?.security_captcha_provider },
    'enabled=true, provider=turnstile',
  );

  // Per-function verify_jwt
  const fnMap = new Map((Array.isArray(functionsList) ? functionsList : []).map((fn) => [fn.slug ?? fn.name, fn]));
  for (const [slug, expectedJwt] of Object.entries(EXPECTED_FUNCTION_JWT)) {
    const fn = fnMap.get(slug);
    add(
      `function_${slug}_verify_jwt`,
      Boolean(fn) && fn.verify_jwt === expectedJwt,
      fn ? { deployed: true, verify_jwt: fn.verify_jwt } : { deployed: false },
      `deployed=true, verify_jwt=${expectedJwt}`,
    );
  }

  const mismatched = checks.filter((c) => !c.ok);
  return {
    ok: mismatched.length === 0,
    total: checks.length,
    mismatchedCount: mismatched.length,
    checks,
  };
}

async function fetchJson(url, headers) {
  const res = await fetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(10000) });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}: ${text.slice(0, 200)}`);
  }
  return text ? JSON.parse(text) : {};
}

async function main() {
  const token = (process.env.SUPABASE_ACCESS_TOKEN ?? '').trim();
  const projectRef = (process.env.SUPABASE_PROJECT_REF_TEST ?? '').trim();
  const supabaseUrl = (process.env.SUPABASE_TEST_URL ?? process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
  const publishableKey = (process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? '').trim();

  if (!token || !projectRef) {
    console.error(
      'BLOCKED: set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF_TEST in the environment (read-only check; never prints secrets).',
    );
    process.exit(2);
  }

  const mgmtHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  const [authConfig, functionsList, publicAuthSettings] = await Promise.all([
    fetchJson(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/config/auth`, mgmtHeaders),
    fetchJson(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/functions`, mgmtHeaders),
    supabaseUrl && publishableKey
      ? fetchJson(`${supabaseUrl}/auth/v1/settings`, { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` })
      : Promise.resolve({}),
  ]);

  const report = compareHostedSettings(authConfig, publicAuthSettings, functionsList, {
    expectedSiteUrl: process.env.EXPECTED_SITE_URL,
    expectedWebClientId: process.env.VITE_GOOGLE_WEB_CLIENT_ID,
  });

  for (const check of report.checks) {
    console.log(`[${check.ok ? 'PASS' : 'DIFF'}] ${check.name} | actual=${JSON.stringify(check.actual)} | expected=${JSON.stringify(check.expected)}`);
  }

  if (!report.ok) {
    console.error(`Hosted settings check found ${report.mismatchedCount} difference(s).`);
    process.exit(1);
  }
  console.log(`Hosted settings check passed (${report.total}/${report.total}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
