import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

function headerMapFor(config, source) {
  const rule = (config.headers ?? []).find((entry) => entry.source === source);
  assert.ok(rule, `Expected header rule for "${source}"`);
  return new Map((rule.headers ?? []).map((h) => [h.key, h.value]));
}

function assertCommonSecurityHeaders(headers, label) {
  const csp = headers.get('Content-Security-Policy') ?? '';
  assert.match(csp, /default-src 'self'/, `${label} CSP must include default-src 'self'`);
  assert.match(csp, /frame-ancestors 'none'/, `${label} CSP must include frame-ancestors 'none'`);
  assert.match(csp, /base-uri 'self'/, `${label} CSP must include base-uri 'self'`);
  assert.match(csp, /form-action 'self'/, `${label} CSP must include form-action 'self'`);
  assert.match(csp, /https:\/\/\*\.supabase\.co/, `${label} CSP must allow Supabase HTTPS`);
  assert.match(csp, /wss:\/\/\*\.supabase\.co/, `${label} CSP must allow Supabase WSS`);
  assert.match(csp, /https:\/\/challenges\.cloudflare\.com/, `${label} CSP must allow Turnstile`);

  const scriptSrc = csp
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('script-src '));
  assert.ok(scriptSrc, `${label} CSP must declare script-src`);
  assert.doesNotMatch(scriptSrc, /'unsafe-inline'/, `${label} script-src must not allow 'unsafe-inline'`);

  const hsts = headers.get('Strict-Transport-Security') ?? '';
  assert.match(hsts, /max-age=31536000/, `${label} HSTS must enforce >= 1 year max-age`);
  assert.equal(headers.get('X-Frame-Options'), 'DENY', `${label} must set X-Frame-Options: DENY`);
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff', `${label} must set X-Content-Type-Options: nosniff`);
  assert.equal(headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin', `${label} must set Referrer-Policy`);
}

function assertCacheHeaders(config, label, { requireSw }) {
  const indexCache = headerMapFor(config, '/index.html').get('Cache-Control') ?? '';
  assert.match(indexCache, /no-cache/, `${label} /index.html must disable caching`);
  assert.match(indexCache, /no-store/, `${label} /index.html must set no-store`);
  assert.match(indexCache, /must-revalidate/, `${label} /index.html must set must-revalidate`);

  if (requireSw) {
    const swCache = headerMapFor(config, '/sw.js').get('Cache-Control') ?? '';
    assert.match(swCache, /no-cache/, `${label} /sw.js must disable caching`);
    assert.match(swCache, /no-store/, `${label} /sw.js must set no-store`);
    assert.match(swCache, /must-revalidate/, `${label} /sw.js must set must-revalidate`);
  }

  const assetsCache = headerMapFor(config, '/assets/(.*)').get('Cache-Control') ?? '';
  assert.match(assetsCache, /public/, `${label} /assets/(.*) must be public`);
  assert.match(assetsCache, /max-age=31536000/, `${label} /assets/(.*) must set 1-year max-age`);
  assert.match(assetsCache, /immutable/, `${label} /assets/(.*) must be immutable`);
}

function assertSpaRewriteExcludingVersion(config, label) {
  const spaRule = (config.rewrites ?? []).find((r) => r.destination === '/index.html');
  assert.ok(spaRule, `${label} vercel.json must define SPA rewrite to /index.html`);
  const pattern = new RegExp(`^${spaRule.source}$`);
  assert.ok(pattern.test('/today'), `${label} SPA rewrite must match app routes like /today`);
  assert.ok(!pattern.test('/version.json'), `${label} SPA rewrite must exclude /version.json`);
  const versionCache = headerMapFor(config, '/version.json').get('Cache-Control') ?? '';
  assert.match(versionCache, /no-cache/, `${label} /version.json must disable caching`);
}

test('apps/mobile/vercel.json has SPA rewrite, strict headers, and cache rules', async () => {
  const mobileConfig = JSON.parse(
    await readFile(new URL('../../apps/mobile/vercel.json', import.meta.url), 'utf8'),
  );
  assertSpaRewriteExcludingVersion(mobileConfig, 'mobile');
  assertCommonSecurityHeaders(headerMapFor(mobileConfig, '/(.*)'), 'mobile');
  assertCacheHeaders(mobileConfig, 'mobile', { requireSw: true });
});

test('apps/admin/vercel.json and index.html enforce SPA rewrite, security headers, cache rules, and noindex', async () => {
  const adminConfig = JSON.parse(
    await readFile(new URL('../../apps/admin/vercel.json', import.meta.url), 'utf8'),
  );
  assertSpaRewriteExcludingVersion(adminConfig, 'admin');
  const globalHeaders = headerMapFor(adminConfig, '/(.*)');
  assertCommonSecurityHeaders(globalHeaders, 'admin');
  assert.equal(globalHeaders.get('X-Robots-Tag'), 'noindex, nofollow', 'admin must send X-Robots-Tag: noindex, nofollow');
  assertCacheHeaders(adminConfig, 'admin', { requireSw: false });

  const adminHtml = await readFile(new URL('../../apps/admin/index.html', import.meta.url), 'utf8');
  assert.match(adminHtml, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/?>/i);
});
