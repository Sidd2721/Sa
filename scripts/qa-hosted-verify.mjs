#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';

const TEST_HOST = 'bejrmaqxujrtezgezqiw.supabase.co';
const TEST_PROJECT_REF = 'bejrmaqxujrtezgezqiw';
const MOBILE_URL = (process.env.QA_MOBILE_URL || 'https://sadhana-mobile.vercel.app').replace(/\/$/, '');
const ADMIN_URL = (process.env.QA_ADMIN_URL || 'https://sadhana-admin-delta.vercel.app').replace(/\/$/, '');
const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-reports/qa');

function assertTestOnlyEnv() {
  for (const key of ['SUPABASE_TEST_URL', 'VITE_SUPABASE_URL']) {
    const val = (process.env[key] || '').trim();
    if (!val) continue;
    const host = new URL(val).hostname.toLowerCase();
    if (host !== TEST_HOST) {
      throw new Error(`REFUSED_NON_TEST_TARGET: ${key} must target ${TEST_HOST} (got ${host})`);
    }
  }
}

async function createOptionalAuthenticatedSession() {
  const supabaseUrl = (process.env.SUPABASE_TEST_URL || '').trim().replace(/\/$/, '');
  const serviceKey = (process.env.SUPABASE_TEST_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_TEST_PUBLISHABLE_KEY || '').trim();
  if (!supabaseUrl || !serviceKey || !anonKey) {
    return { mode: 'public', storageKey: null, sessionJson: null, cleanup: async () => {} };
  }

  const email = `qa-playwright-${Date.now()}-${crypto.randomBytes(4).toString('hex')}@test.invalid`;
  const password = `Qa!${crypto.randomBytes(18).toString('base64url')}9a`;

  const createResp = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'QA Temporary Harness User' },
    }),
  });
  if (!createResp.ok) {
    throw new Error(`Failed to create temporary TEST user: HTTP ${createResp.status}`);
  }
  const created = await createResp.json();
  const userId = created?.id || created?.user?.id;
  if (!userId) {
    throw new Error('Temporary TEST user creation did not return user id');
  }

  const cleanup = async () => {
    try {
      await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      });
    } catch {
      // Best-effort cleanup; never swallow primary verification results silently if needed
    }
  };

  try {
    const tokenResp = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
    if (!tokenResp.ok) {
      throw new Error(`Temporary TEST user password token failed: HTTP ${tokenResp.status}`);
    }
    const session = await tokenResp.json();
    const storageKey = `sb-${TEST_PROJECT_REF}-auth-token`;
    return {
      mode: 'authenticated',
      storageKey,
      sessionJson: JSON.stringify(session),
      cleanup,
    };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

const PYTHON_RUNNER = String.raw`
import os, sys, json
from playwright.sync_api import sync_playwright

mobile_url = sys.argv[1]
admin_url = sys.argv[2]
out_dir = sys.argv[3]
storage_key = os.environ.get("QA_AUTH_STORAGE_KEY", "")
session_json = os.environ.get("QA_AUTH_SESSION_JSON", "")
os.makedirs(out_dir, exist_ok=True)

results = []

def attach_and_run(page, name, url, shot_name, dark=False, font_200=False, check_auth_routes=False):
    console_errors = []
    page_errors = []
    server_5xx = []

    def on_console(msg):
        if msg.type == "error":
            console_errors.append(msg.text)
    def on_pageerror(err):
        page_errors.append(str(err))
    def on_response(resp):
        if resp.status >= 500:
            server_5xx.append(f"{resp.status} {resp.url}")

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("response", on_response)

    page.goto(url, wait_until="networkidle", timeout=30000)
    page.wait_for_timeout(600)
    if font_200:
        page.evaluate("document.documentElement.style.fontSize = '200%'")
        page.wait_for_timeout(200)

    metrics = page.evaluate("""() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        title: document.title,
        bodyLen: (document.body.innerText || '').trim().length
    })""")

    extra = {}
    if url.startswith(mobile_url) and ("/sign-in" in url or url.rstrip("/") == mobile_url):
        extra = {
            "google_btn_count": page.locator('[data-testid="google-sign-in"]').count(),
            "email_submit_count": page.locator('[data-testid="email-submit"]').count(),
            "invited_btn_count": page.locator('[data-testid="invited-account"]').count(),
            "reset_btn_count": page.locator('[data-testid="reset-password"]').count(),
        }
    elif url.startswith(admin_url):
        extra = {
            "screen_admin_sign_in": page.locator('[data-testid="screen-admin-sign-in"]').count(),
            "staff_google_submit": page.locator('[data-testid="staff-google-submit"]').count(),
            "staff_email": page.locator('[data-testid="staff-email"]').count(),
        }
    if check_auth_routes and storage_key:
        extra["auth_injected"] = True

    shot_path = os.path.join(out_dir, shot_name)
    page.screenshot(path=shot_path, full_page=True)

    page.remove_listener("console", on_console)
    page.remove_listener("pageerror", on_pageerror)
    page.remove_listener("response", on_response)

    results.append({
        "name": name,
        "url": url,
        "viewport": page.viewport_size,
        "dark": dark,
        "font_200": font_200,
        "metrics": metrics,
        "extra": extra,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "server_5xx": server_5xx,
        "screenshot": shot_path,
    })

def make_context(browser, width, height, color_scheme):
    ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=color_scheme)
    if storage_key and session_json:
        ctx.add_init_script(f"window.localStorage.setItem({json.dumps(storage_key)}, {json.dumps(session_json)});")
    return ctx

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx_360 = make_context(browser, 360, 800, "light")
    p360 = ctx_360.new_page()
    attach_and_run(p360, "mobile-root-360", f"{mobile_url}/", "mobile-root-360x800.png", check_auth_routes=bool(storage_key))
    attach_and_run(p360, "mobile-signin-360", f"{mobile_url}/sign-in", "mobile-sign-in-360x800.png")
    attach_and_run(p360, "mobile-privacy-360", f"{mobile_url}/privacy", "mobile-privacy-360x800.png")
    attach_and_run(p360, "mobile-terms-360", f"{mobile_url}/terms", "mobile-terms-360x800.png")
    attach_and_run(p360, "mobile-delete-req-360", f"{mobile_url}/delete-account-request", "mobile-delete-request-360x800.png")
    attach_and_run(p360, "mobile-auth-callback-360", f"{mobile_url}/auth/callback", "mobile-auth-callback-360x800.png")
    attach_and_run(p360, "admin-signin-360", f"{admin_url}/", "admin-sign-in-360x800.png")
    attach_and_run(p360, "mobile-signin-200pct-360", f"{mobile_url}/sign-in", "mobile-sign-in-200pct-360x800.png", font_200=True)
    attach_and_run(p360, "admin-signin-200pct-360", f"{admin_url}/", "admin-sign-in-200pct-360x800.png", font_200=True)
    ctx_360.close()

    ctx_dark = make_context(browser, 360, 800, "dark")
    pdark = ctx_dark.new_page()
    attach_and_run(pdark, "mobile-signin-dark-360", f"{mobile_url}/sign-in", "mobile-sign-in-dark-360x800.png", dark=True)
    attach_and_run(pdark, "admin-signin-dark-360", f"{admin_url}/", "admin-sign-in-dark-360x800.png", dark=True)
    ctx_dark.close()

    ctx_1280 = make_context(browser, 1280, 800, "light")
    p1280 = ctx_1280.new_page()
    attach_and_run(p1280, "mobile-signin-1280", f"{mobile_url}/sign-in", "mobile-sign-in-1280x800.png")
    attach_and_run(p1280, "admin-signin-1280", f"{admin_url}/", "admin-sign-in-1280x800.png")
    ctx_1280.close()
    browser.close()

print(json.dumps(results, indent=2))
`;

async function runPlaywrightSuite(authSession) {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const env = {
    ...process.env,
    QA_AUTH_STORAGE_KEY: authSession.storageKey || '',
    QA_AUTH_SESSION_JSON: authSession.sessionJson || '',
  };
  const stdout = execFileSync(
    'py',
    ['-', MOBILE_URL, ADMIN_URL, SCREENSHOT_DIR],
    { input: PYTHON_RUNNER, encoding: 'utf8', env },
  );
  const results = JSON.parse(stdout);
  const failures = [];
  for (const r of results) {
    if (r.metrics.overflowX) failures.push(`${r.name}: horizontal overflow (${r.metrics.scrollWidth} > ${r.metrics.clientWidth})`);
    if (r.console_errors.length) failures.push(`${r.name}: console errors: ${r.console_errors.join('; ')}`);
    if (r.page_errors.length) failures.push(`${r.name}: page errors: ${r.page_errors.join('; ')}`);
    if (r.server_5xx.length) failures.push(`${r.name}: 5xx responses: ${r.server_5xx.join('; ')}`);
    if (r.name === 'mobile-signin-360') {
      if (r.extra.email_submit_count !== 1) failures.push('mobile-signin-360: email-submit button missing in v1');
      if (r.extra.google_btn_count !== 0 || r.extra.invited_btn_count !== 0 || r.extra.reset_btn_count !== 0) {
        failures.push('mobile-signin-360: google/signup/reset controls should be hidden in v1');
      }
    }
    if (r.name === 'admin-signin-360') {
      if (r.extra.staff_email !== 1) failures.push('admin-signin-360: staff-email input missing in v1');
      if (r.extra.staff_google_submit !== 0) failures.push('admin-signin-360: staff-google-submit should be hidden in v1');
    }
  }
  console.log(`qa-hosted-verify (${authSession.mode}): ${results.length} checks completed, screenshots in ${SCREENSHOT_DIR}`);
  if (failures.length) {
    console.error('FAILURES:\n' + failures.join('\n'));
    process.exit(1);
  }
}

async function main() {
  assertTestOnlyEnv();
  const authSession = await createOptionalAuthenticatedSession();
  try {
    await runPlaywrightSuite(authSession);
  } finally {
    await authSession.cleanup();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
