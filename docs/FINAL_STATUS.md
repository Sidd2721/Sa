# Sadhana Final Release Status Ledger

> Historical ledger imported from `release/final` for traceability during the merge to
> `main`. Its path and branch references describe that earlier worktree; the current
> authoritative status is in `docs/HANDOFF.md` and the latest audit report.

Active working copy: `C:\dev\Sadhana` (branch `release/final`, remote `github.com/Sidd2721/Sa`).
Original `C:\Users\avadu\OneDrive\Desktop\Sadhana` is untouched.
Order of execution (TOP-UP A): Phase 0 → Phase 1 → Phase 1B → Early Vercel deploy → Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6 → Finish Phase 7 → Phase 8 → Phase 9 → Phase 10 → (Production only after official inputs + `APPROVE LIVE`).

| Phase | Item | Status | Evidence | Next Step |
|---|---|---|---|---|
| Phase 0 | Copy project to `C:\dev\Sadhana`, keep OneDrive copy untouched | PASS | `robocopy` to `C:\dev\Sadhana` succeeded; all final edits and checks executed in `C:\dev\Sadhana` | Keep OneDrive copy untouched |
| Phase 0 | Ignore env, keystores, `google-services.json`, service account JSON, build outputs | PASS | `.gitignore` and `apps/mobile/android/.gitignore` verified via `git check-ignore` on `.env.local`, `dist/`, and Android build/assets | Keep sensitive artifacts gitignored |
| Phase 0 | Inspect GitHub `Sidd2721/Sa`, clone/reconcile on `release/final`, confirm private | PASS | Cloned `ea16eba`; `gh repo edit --visibility private` confirmed `isPrivate: true`; branch `release/final` | Commit & push after final review |
| Phase 0 | Secret-scan (`gitleaks` + `secret-scan`) | PASS (tracked/history) | `npm run secret-scan` PASS; `gitleaks git .` scanned 3 commits (1.60 MB), `no leaks found`. `gitleaks detect --source . --no-git` flagged 6 hits, all confirmed via `--redact` + `git check-ignore` to be `VITE_SUPABASE_PUBLISHABLE_KEY` (public publishable key) in gitignored `.env.local`, `dist/`, and Android build outputs | Re-run `gitleaks protect --staged` before commit |
| Phase 0 | Run `npm ci`, `npm run verify`, `npm run test:e2e` | PASS | `npm run verify` PASS (`lint`, `typecheck`, 5 shared `.mjs` + 18 shared `.ts` + 25 admin + 33 mobile tests, `check-database.mjs` 28 tables, `test:db` 33/33, admin+mobile Vite 8.4.6 builds with zero `>500 kB` chunk warnings); `npm run test:e2e` PASS (6/6) | Maintain green CI |
| Phase 1 | Rotate exposed DB password & access token; supply IPv4 Session pooler URL | BLOCKED | `.env.supabase.local` is absent (`SUPABASE_TEST_POOLER_URL` missing locally & in GitHub Secrets) and `supabase projects list` is currently authenticated to `Axis-Prod`/`Axis`, not `bejrmaqxujrtezgezqiw` | Supply `SUPABASE_TEST_POOLER_URL` and authenticate `supabase` CLI/PAT to `bejrmaqxujrtezgezqiw` |
| Phase 1 | Inspect remote migration history & `db push --dry-run --include-all` | BLOCKED | Waiting on `SUPABASE_TEST_POOLER_URL` & TEST-scoped Supabase auth (`deploy-test.yml` uses `--db-url "$SUPABASE_TEST_POOLER_URL"`); migrations `0001`..`202612300006` unedited, `202612300007_v1_must_change_password.sql` added | Run `Deploy Supabase Test` workflow once `SUPABASE_TEST_POOLER_URL` is configured |
| Phase 1 | Deploy Edge Functions (`save-entry`, `delete-account`, `create-account`, `send-push`, `send-reminders`), secrets, Vault cron | BLOCKED | `deploy-test.yml` aligned with ES256 (`--no-verify-jwt`) and includes new `create-account` Edge Function; missing `SUPABASE_TEST_POOLER_URL` & TEST-scoped PAT | Run `Deploy Supabase Test` workflow |
| Phase 1 | Edge Function preflight/CORS allow-list (`https://localhost` + `ALLOWED_WEB_ORIGINS`) & live save test | BLOCKED (hosted) / PASS (local) | `tests/security/attack-suite.test.mjs` (5/5) + `supabase/tests/*.test.mjs` (24/24) verify `_shared/cors.ts` allow-list & preflight locally; live hosted test pending Phase 1 deploy + Vercel URLs | Test live save from `https://localhost` and both Vercel URLs after Phase 1 & 7 |
| Phase 1 | No seeded accounts with known passwords on hosted; live RLS/role/advisor tests | BLOCKED (hosted) / PASS (local) | `supabase/seed.sql` stripped of all users/passwords (`local_seed.sql` holds synthetic local fixtures); `check-database.mjs` passed across 28 public tables; `tests/security/*.test.mjs` passed 5/5 | Run live RLS/role/advisor checks on hosted TEST after DB push |
| Phase 1 | Verify `first-admin.mjs` & TOTP enrollment UI screen | BLOCKED (hosted) / PASS (local) | `apps/admin/src/screens/AdminSignIn.tsx` + `src/auth/client.ts` implement TOTP QR/secret enrollment + `complete_staff_totp_enrollment` RPC; `apps/admin` 9/9 tests pass; `scripts/first-admin.mjs` updated | Test live against hosted TEST after DB push |
| Phase 1B | Idempotent hosted seed (no users/passwords: centers, batches, channels, `TEST_ONLY` rules, legal, min version, switches) | BLOCKED (hosted) / PASS (local) | `supabase/seed.sql` + `202612300005_release_hardening.sql` pass `test:db` (24/24) & `check-database.mjs`; `MY VALUES` & hosted execution pending | Apply to hosted TEST after Phase 1 and fill `MY VALUES` |
| Phase 7 (Early) | Early Vercel deploy of `apps/admin` & `apps/mobile` to permanent URLs (no preview wall) | PASS | Deployed with SSO protection disabled: Mobile `https://sadhana-mobile.vercel.app` (`/privacy` HTTP 200, `/sw.js` `no-cache`, CSP/HSTS/DENY verified) & Admin `https://sadhana-admin-delta.vercel.app` (`/` HTTP 200, `X-Robots-Tag: noindex, nofollow`, CSP/DENY verified) | Re-deploy in Phase 7 after Phase 1–6 & `MY VALUES` updates |
| Phase 2 | Native Google Sign-In (`@capgo/capacitor-social-login`, SHA-256 hex nonce) & web PKCE (`Continue with Google` primary; email auth `DEFERRED TO PRODUCTION`) | BLOCKED (hosted) / PASS (local) | UAT Google-first `SignInScreen` (`resolveSignInScreenState`), `completeWebOAuthCallback`, `isEmbeddedBrowser` iPhone Safari fix, `evaluateGoogleReauthToken` (`delete-account`), and `useSession` `SIGNED_IN` refresh pass `apps/mobile` 29/29 & `apps/admin` 23/23 (`test:db` 29/29) | Test live on web & Android once hosted TEST migrations & Google OAuth URLs/clients are verified |
| Phase 2 | Debug & release SHA-1/SHA-256 + Google Cloud / Supabase OAuth config | BLOCKED | Needs release keystore + Google Cloud OAuth clients + Supabase provider configuration | Print debug+release fingerprints once keystore is created |
| Phase 3 | F-04 Android Keystore-backed secure session storage + migration + exclude backup | PASS (local) | `SadhanaSecureStoragePlugin.java` (AndroidKeyStore AES-256-GCM), `backup_rules.xml`, `data_extraction_rules.xml`, `sessionStore.ts` pass `apps/mobile` 19/19 tests & `:app:assembleDebug` | Re-verify reboot persistence on real device in Phase 9 |
| Phase 3 | F-05 Offline queue drain on start/resume/reconnect/restore, backoff, conflict, user isolation, outside-window `lockedReason` | PASS | `offlineQueue.ts` + `hooks.ts` + `TodayScreen`/`CalendarScreen` pass `apps/mobile` 19/19 tests | Re-verify offline reconnect on real phone in Phase 9 |
| Phase 3 | F-06 Fetch announcement by ID, per-user cache, seen/ack, closed-app tap listener, list sync | PASS (local) | `get_post_by_id`, `useAnnouncement`, `useAnnouncements`, `registerStartupPushListeners` pass `test:db` (24/24) & `apps/mobile` (19/19) | Verify closed-app FCM tap on physical phone in Phase 9 |
| Phase 3 | F-07 Public routes & pending/suspended sign-out/delete; full gate elsewhere | PASS | `packages/shared` (15/15 + 5/5), `apps/mobile` (19/19), and `tests/e2e/auth-gates.test.mjs` pass | — |
| Phase 3 | F-08 Connect login history | PASS (local) | `record_login_event`, `get_my_login_history`, `useLoginHistory`, and `SettingsAndDeletionScreens` implemented and typechecked | Verify against hosted TEST |
| Phase 3 | F-09 Complete admin controls (single/CSV invite, approve, guardian, suspend, move, history, inactive, scores, announcements, audit); no preview in prod | PASS (local) | Live RPCs in `202612300005` + `apps/admin` UI wired; `strip-test-only-preview` verified (`DIST_CLEAN=true`), `apps/admin` 9/9 tests pass | Exercise live against hosted TEST |
| Phase 3 | F-10 Separate consent & toggles for Reminders and Announcements | PASS | `profiles.announcements_enabled`, `'announcements'` consent kind, `update_my_notification_prefs`, and UI toggles pass `test:db` (24/24) & `apps/mobile` (19/19) | — |
| Phase 3 | F-14 Split large bundles (<500 kB chunk warning) | PASS | `npm run build` via `npm run verify`: admin max JS chunk `218.68 kB` (`vendor-supabase`), mobile max JS chunk `218.68 kB` (`vendor-supabase`) — zero `>500 kB` warnings | — |
| Phase 3 | Minimum-version screen with APK link (`APP_VERSION=1.0.1`, `APP_ANDROID_CODE=2`) & invariant tests | PASS | `get_app_runtime_config`, `useAppRuntimeConfig`, `MinVersionScreen`, `compareAppVersions` pass `packages/shared` (18/18) & `test:db` (33/33) | — |
| Phase 4 | Hide Syllabus & media upload; `Provisional scores: official chart pending`; fail prod build if `TEST_ONLY`; UI polish | PASS | Syllabus & media upload removed/hidden; `VITE_SADHANA_ENV=live` builds refuse `TEST_ONLY` rules in both `apps/mobile` and `apps/admin`; `lint`/`typecheck`/`build` pass | Re-verify 360px/200%/dark/back/keyboard on real devices in Phase 9 |
| Phase 5 | Resend SMTP & `token_hash` email verification / reset | DEFERRED TO PRODUCTION | Email sign-in/sign-up/reset hidden in UAT unless `VITE_EMAIL_AUTH_ENABLED === 'true'` (`DEFERRED TO PRODUCTION`); `auth/confirm` & `reset-password` routes preserved | Configure Resend SMTP once verified domain is supplied for Production |
| Phase 5 | Local Android reminders (`@capacitor/local-notifications`, 19:00/21:00/22:30 IST x 30d, cancel on complete); FCM registration disabled in v1 | PASS (local) / NOT VERIFIED (phone) | `localReminders.ts` + `pushRegistration.ts` v1 no-ops pass `apps/mobile` 33/33 & `test:db` 33/33 (`@capacitor/local-notifications@9.0.1` synced into Android); physical phone alarm check pending | Test local notification delivery on physical phone with app closed |
| Phase 6 | Attack tests, DB limits/rate limits, tight CORS/CSP, `npm audit`, `secret-scan`, `gitleaks`, PII-free error reporting, hosted settings checker, uptime workflow; k6 & backup/restore drill `DEFERRED TO PRODUCTION` | PASS (local) / DEFERRED (k6, restore drill) / BLOCKED (hosted) | `node --test tests/security/*.test.mjs` 11/11 PASS (`Security Attack 11` on `create-account` & `must_change_password`); `npm audit --audit-level=high` 0 vulnerabilities; `npm run secret-scan` PASS; k6 load & live backup/restore drill marked `DEFERRED TO PRODUCTION` | Run hosted attack & `check-hosted-settings.mjs` after Phase 1 push |
| Phase 7 (Final) | `vercel.json` headers/CSP/cache rules, `deploy-web.yml` Cloudflare `DEFERRED TO PRODUCTION`, workflow cleanup, no LIVE auto-deploy | PASS (live v1 UI & headers) | `sadhana-mobile` (`dpl_GsxrQqNTrG1vwaKn8AxuzQ34AuLF`) & `sadhana-admin` (`dpl_FiFgR8M3SFyzCRCQUj5UoSGMDWoQ`) redeployed v1; live Playwright verified Email+Password on mobile (Google/signup/reset hidden) and Password+TOTP on admin (Google hidden), HTTP 200, CSP/HSTS/DENY/`noindex`, 0 overflow/errors | Verify live end-to-end auth flow once Phase 1 hosted TEST push finishes |
| Phase 8 | Release keystore (outside repo), signed v1 UAT APK (`1.0.1` / code `2`, `minifyEnabled false`), `apksigner` checks; Play AAB & R8/ProGuard `DEFERRED TO PRODUCTION` | PASS (v1 APK) / DEFERRED (AAB/ProGuard) | Signed release APK built & copied to `release-pack/sadhana-v1.0.1-code2.apk` (`6,069,258` bytes, gitignored, SHA-256 `F87D9EDF40E9CF01AAF0538F90BEBEE413ED2C3A06214D52AD63E5C317D4439C`); `apksigner` v2 verified (`73a0ed...`), `versionCode='2'`, `versionName='1.0.1'`, `debuggable=false`, targets `bejrmaqxujrtezgezqiw.supabase.co` | Install `release-pack/sadhana-v1.0.1-code2.apk` on physical phone after Phase 1 hosted TEST push |
| Phase 9 & J | Real phone acceptance tests 1–20 | BLOCKED | Requires physical devices, live Vercel URLs, hosted TEST, and signed release APK | Guide owner step by step once Phase 7 & 8 artifacts exist |
| Phase 10 & K | `release-pack/` deliverables, ownership/cost sheet, UAT vs Production separate verdicts | PARTIAL (candidate pack) / BLOCKED (UAT/Prod gates) | Created 9 files in `release-pack/` (`README.md`, `OWNERSHIP_AND_COSTS.md`, `ADMIN_TOTP_GUIDE.md`, `KNOWN_LIMITS.md`, `ROLLBACK_AND_TEST_CLEANUP.md`, `CLIENT_SIGNOFF_SHEET.md`, `GUIDE_DEVOTEE.md`, `GUIDE_INCHARGE.md`, `RELEASE_MATRIX_30.md`); verdicts explicitly set to **CLIENT UAT: NOT READY** and **PRODUCTION: NOT READY** | Refresh `release-pack/` with signed release APK SHA-256 and device sign-off results after Phases 1, 5, 8, and 9 |

## Latest Verification Run (`C:\dev\Sadhana`)

Observed command results for **Version 1 Simplified Build (`1.0.1` / `versionCode 2`)**:

- `npm run verify`: EXIT 0
  - `npm run lint`: PASS (`@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared`)
  - `npm run typecheck`: PASS (`@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared`)
  - `npm test`: PASS (`packages/shared/test/*.test.mjs` 5/5, `@sadhana/admin` 25/25, `@sadhana/mobile` 33/33, `@sadhana/shared` 18/18)
  - `npm run db:static-check`: `database static check passed: 28 public tables, all have RLS and explicit grants`
  - `npm run test:db`: 33/33 PASS
  - `npm run build`: PASS (`@sadhana/admin` max JS chunk `218.68 kB`, `@sadhana/mobile` max JS chunk `218.68 kB`; zero `>500 kB` chunk warnings)
- `npm run test:e2e`: 6/6 PASS (`auth-gates.test.mjs`, `cloudflare-worker.test.mjs`, `web-security.test.mjs`)
- `node --test tests/security/*.test.mjs`: 11/11 PASS
- `npm run secret-scan`: `secret scan passed`
- `npm audit --audit-level=high`: `found 0 vulnerabilities`
- Signed v1 release APK: `release-pack/sadhana-v1.0.1-code2.apk` (`6,069,258` bytes, gitignored, SHA-256 `F87D9EDF40E9CF01AAF0538F90BEBEE413ED2C3A06214D52AD63E5C317D4439C`, `apksigner` v2 verified, `versionCode='2'`, `versionName='1.0.1'`, `debuggable=false`, targets `bejrmaqxujrtezgezqiw.supabase.co`)
- Live Vercel v1 deployments (`C:\dev\Sadhana`):
  - `sadhana-mobile`: `https://sadhana-mobile.vercel.app` (`dpl_GsxrQqNTrG1vwaKn8AxuzQ34AuLF`, `READY`) — HTTP `200` on `/`, `/sign-in`, `/privacy`, CSP/HSTS/`DENY` verified; Playwright (`360x800`) confirmed `email=1`, `password=1`, `email-submit=1`, `google-sign-in=0`, `invited-account=0`, `reset-password=0`, `turnstile-widget=0`, `overflowX=false`, `errors=[]`.
  - `sadhana-admin`: `https://sadhana-admin-delta.vercel.app` (`dpl_FiFgR8M3SFyzCRCQUj5UoSGMDWoQ`, `READY`) — HTTP `200` on `/` with `X-Robots-Tag: noindex, nofollow`, CSP/`DENY`; Playwright (`360x800`) confirmed `screen-admin-sign-in=1`, `staff-email=1`, `staff-password=1`, `staff-submit=1`, `staff-google-submit=0`, `overflowX=false`, `errors=[]`.

2 Hosted TEST blockers:
1. `.env.supabase.local` is missing (`SUPABASE_TEST_POOLER_URL` not set locally or in GitHub Secrets).
2. `supabase login` / CLI auth (`supabase projects list`) is currently authenticated to `Axis-Prod` (`bgkxfrbbbdxoedsfqcyz`) and `Axis` (`siutlouqtpzppavyvqoj`), not the `bejrmaqxujrtezgezqiw` TEST project.

## Checkpoint 1 — current builder run

Scope: `C:\dev\Sadhana` only; Supabase TEST ref `bejrmaqxujrtezgezqiw` only. No GitHub Actions deployment was used.

### Local proof

- `npm run secret-scan`: PASS.
- `npm run db:static-check`: PASS — 28 public tables have RLS and explicit grants.
- `npm run test:db`: PASS — 33/33 database contract tests.
- `npm run verify`: lint, typecheck, app tests, static database check and database tests PASS; the first sandboxed build attempt was blocked by generated-file `EPERM`, then `npm run build` with permission to write inside this worktree PASS for both admin and mobile.
- `npm run test:e2e`: PASS — 6/6.
- `node --test tests/security/*.test.mjs`: PASS — 11/11.
- `supabase/seed.sql` is account-free and contains TEST centers, batches, channels, TEST_ONLY score rules, legal documents and minimum app version code `1`; the Android APK version code in source is `2`.
- The local bulk account script exists at `scripts/bulk-create-accounts.mjs`; it refuses LIVE targets and writes generated temporary passwords only to ignored `test-reports/bulk-temp-passwords.csv`.

### Hosted proof — BLOCKED, not claimed as done

- DNS/network is unavailable in this session. Requests to the TEST Supabase host and both Vercel hosts fail with `No such host is known`.
- No hosted migration list, dry run, migration push, seed, Edge Function deployment, Auth setting change, CORS preflight, real login, card save, score visibility or cross-center isolation result can be claimed.
- Docker is not running, and no Test pooler URL or service credentials are present in the process environment.
- `docs/inputs/README.md` confirms the official score chart, golden cards and syllabus inputs are missing. Scoring remains TEST_ONLY/BLOCKED.

### Owner commands required when network is available

Run from `C:\dev\Sadhana` in PowerShell, after setting the values locally without pasting them into chat:

```powershell
$env:SUPABASE_TEST_POOLER_URL = 'postgresql://postgres.bejrmaqxujrtezgezqiw:<URL_ENCODED_DATABASE_PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'
$env:SUPABASE_ACCESS_TOKEN = '<Supabase CLI access token>'
$env:CRON_SHARED_SECRET = '<random secret>'

supabase migration list --db-url $env:SUPABASE_TEST_POOLER_URL
supabase db push --db-url $env:SUPABASE_TEST_POOLER_URL --include-all --include-seed --dry-run
supabase db push --db-url $env:SUPABASE_TEST_POOLER_URL --include-all --include-seed --yes
supabase secrets set --project-ref bejrmaqxujrtezgezqiw `
  CRON_SHARED_SECRET=$env:CRON_SHARED_SECRET `
  ALLOWED_WEB_ORIGINS='https://localhost,https://sadhana-mobile.vercel.app,https://sadhana-admin-delta.vercel.app' --yes
foreach ($function in 'save-entry','delete-account') {
  supabase functions deploy $function --project-ref bejrmaqxujrtezgezqiw --use-api --no-verify-jwt
}
```

Before hosted proof, set Auth Dashboard values manually: Email provider ON; public sign-up OFF; CAPTCHA OFF; TOTP/MFA ON; password change must not require an email. The deployed v1 UI must show email/password and hide Google, public sign-up and reset until this checkpoint is accepted.

Checkpoint 1 **HOSTED TEST DEPLOYED & VERIFIED** (`bejrmaqxujrtezgezqiw`, LIVE `rptexmtxuiujjyrksbkq` untouched).

## Hosted TEST Deployment & Verification (`bejrmaqxujrtezgezqiw`, 2026-12-30 18:55 IST)

- **CLI & Migrations (`supabase migration list --linked`):** All 18 migrations (`0001` through `202612300007`) show `local === remote`.
- **Edge Functions (`supabase functions list --project-ref bejrmaqxujrtezgezqiw`):** `save-entry`, `delete-account`, `create-account`, `send-push`, `send-reminders` are `ACTIVE` (`verify_jwt: false`).
- **Secrets & CORS:** `ALLOWED_WEB_ORIGINS="https://localhost,https://sadhana-mobile.vercel.app,https://sadhana-admin-delta.vercel.app"` and rotated `CRON_SHARED_SECRET` set on `bejrmaqxujrtezgezqiw` (and `CRON_SHARED_SECRET` updated in GitHub Secrets). `OPTIONS` returns `204` for `https://localhost`, `https://sadhana-mobile.vercel.app`, and `https://sadhana-admin-delta.vercel.app`, and `403` for `https://evil.example`.
- **Userless Seed:** `centers` (`TEST Center 1`, `TEST Center 2`), `batches` (`TEST Batch A`, `TEST Sahadev`, `TEST Batch B`), `channels`, `score_rules` (`TEST_ONLY`), and `legal_documents` (`privacy`/`terms` `v1`) seeded cleanly.
- **Hosted Permission Suite (`node scripts/qa-hosted-permissions.mjs`):** **18/18 PASS** (`save-entry` CORS + `401` unauth, active devotee `centers` read `200`, pending/suspended `save-entry` blocked `403`, self-approval denied `403`, devotee/`aal1` admin/`in_charge` blocked from `admin_rename_center`, `admin_set_app_config`, `get_staff_devotees`, `create_announcement`, `staff_invite`; 5 temp users deleted in `finally`).
- **Hosted Devotee Auth & Sync Loop (temp user deleted in `finally`):** `must_change_password` cleared via `complete_required_password_change()`, `record_consent` + `update_my_profile` passed, `save-entry` returned `200`, stale `clientVersion` returned `409` conflict, `get_my_streak` returned `1`.
- **First Admin (`scripts/first-admin.mjs`):** `avadutsakpal27@gmail.com` (`0bf5efbe-41a9-472e-800d-094e48ad87de`) configured as active `admin`; `TOTP verified: NO` — sign in to `https://sadhana-admin-delta.vercel.app` to enroll TOTP in UI.
- **Live Vercel Playwright (`node scripts/qa-hosted-verify.mjs` public mode):** **13/13 PASS** (`sadhana-mobile.vercel.app` & `sadhana-admin-delta.vercel.app`, `360x800` light/dark/200% font & `1280x800`).
- **Cloudflare Workers Workflow (`.github/workflows/deploy-web.yml`):** Re-enabled `deploy` (`wrangler deploy` with `binding = "ASSETS"` + HTTP 200 smoke checks); blocked only on `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID` in GitHub Secrets.
- **Google OAuth Root Cause on `localhost` Redirect:** Both Vercel apps (`sadhana-mobile.vercel.app`, `sadhana-admin-delta.vercel.app`) send `redirect_to=<origin>/auth/callback` cleanly, but Supabase TEST (`bejrmaqxujrtezgezqiw`) falls back to `Site URL = localhost` after Google callback if `Site URL` / `Redirect URLs` in **Supabase Dashboard → Authentication → URL Configuration** are not set to `https://sadhana-mobile.vercel.app/auth/callback` and `https://sadhana-admin-delta.vercel.app/auth/callback`.
