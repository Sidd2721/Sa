# Handoff — Scoring Finish & Lighter Warm UI Ship (`72903f1` / `v1.0.3-uat`)

## SCORING FINISH + LIGHTER WARM UI SHIP — 2026-12-31 (`BUILD_SHA = 72903f1`)

### DONE

- Landed Scoring Finish D1–D3 + data-driven Wake/Chanting bands (`5b4eb7e`), lighter warm light-theme palette `#FFFDF3`→`#F8EBB8` / `#FFFFFF` / `#FFF8DF` + clear mark display (`b15d929`), and Android `1.0.7` / `versionCode 8` (`72903f1`, tagged `v1.0.3-uat`) on `origin/main` and `origin/release/final` (`CI` `52980274190` & `Security` `52980274162` green).
- Rechecked hosted TEST (`bejrmaqxujrtezgezqiw`): `supabase migration list --linked` **`27/27`** (`0001`..`202612310002` `local === remote`), all 10 official batches active across both centers, `disable_signup: true`, `open_test_access` & `test_google_trial` absent, real-Postgres `scoring-finish-real-postgres.sql` & `release1-real-postgres.sql` PASS, temp devotee RLS probe `otherProfilesRead=0`, `otherCardsRead=0`, `directCardWriteStatus=403` (`auth.users` `26 -> 26`).
- Deployed both Vercel production apps from `72903f1` with Google auth UI enabled (`VITE_ENABLE_GOOGLE_AUTH=true`, `VITE_GOOGLE_AUTH_ENABLED=true`):
  - Mobile (`dpl_5DeHNcfe5EgyrWZ5UmUAqMjuMtN2`): `https://sadhana-mobile.vercel.app/version.json` -> `{"app":"sadhana-mobile","version":"1.0.7","androidCode":8,"commit":"72903f1"}`
  - Admin (`dpl_6bVNGGLvoja8G9frZEz1q6xEcDLH`): `https://sadhana-admin-delta.vercel.app/version.json` -> `{"app":"sadhana-admin","version":"0.1.0","commit":"72903f1"}`
- Built, signed, and verified `release-pack/sadhana-v1.0.7-code8.apk` (`6,086,562` bytes, gitignored; SHA-256 `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951`; `apksigner` v2 verified, `aapt2`: `org.sadhana.app`, `versionCode='8'`, `versionName='1.0.7'`, `targetSdkVersion='36'`, non-debuggable, TEST host only).
- Verified lighter UI visually (`9/9` `test-reports/qa/warmer-*.png`, `overflowX=false`, D2 `75/95` & D3 `25/95` Body `0%`, temp users `26 -> 26`).

### COMMANDS RUN

- `npm run verify` (`shared` `5+27`, `admin` `29/29`, `mobile` `46/46`, `db:static-check` `29` tables, `test:db` `46/46`, `build` zero `>500 kB` warnings) — PASS (`72903f1`).
- `npm run test:e2e` (`6/6`), `node --test tests/security/*.test.mjs` (`11/11`), `npm run secret-scan`, `npm audit --audit-level=high` (`0` vulns), `gitleaks git .` (`0` leaks across 73 commits) — PASS.
- `npx supabase migration list --linked` (`27/27`) & hosted TEST RLS/config/10-batch probe (`otherProfilesRead=0`, `otherCardsRead=0`, `directCardWriteStatus=403`, `26 -> 26`) — PASS.
- `apksigner verify --print-certs --verbose release-pack/sadhana-v1.0.7-code8.apk` & `aapt2 dump badging` & ZIP bundle check — PASS.

### NOT DONE

- Physical Android APK (`sadhana-v1.0.7-code8.apk`) and iPhone Safari PWA UAT (`release-pack/PHONE_UAT_CHECKLIST.md`, `release-pack/CLIENT_SIGNOFF_SHEET.md`).
- Owner confirmation of 6 open scoring policy questions (`release-pack/OPEN_SCORING_QUESTIONS.md`) and batch assignment for the `3` active `TEST Batch A` Gmail accounts (`avadutsakpal27@gmail.com`, `avadutairtel@gmail.com`, `avadutsakpal6428@gmail.com`) + `22` orphan `profile_status=null` rows + `1` legacy `2026-12-30` card + `external.google: true` on TEST Auth.

### BLOCKED

- Live `scripts/backup-db.mjs` + `scripts/restore-test-db.mjs` (`pg_dump`/`psql`/Docker & `BACKUP_ENCRYPTION_KEY` absent locally) & `scripts/check-hosted-settings.mjs` (`SUPABASE_ACCESS_TOKEN` absent locally).
- Production (`LIVE` `rptexmtxuiujjyrksbkq`): untouched and **NOT READY** until UAT sign-off, restore drill, policy answers, and `APPROVE LIVE`.

### CONTRACT CHANGES

- Official scoring updated with D1 (unfilled TODAY excluded), D2 plain descriptions, D3 (`rawEarned`/`raw_earned` vs floored Body `0%`), and configurable `wake_bands`/`chanting_bands` (blank by default) on `72903f1`.

### NEXT

1. Owner tests `release-pack/sadhana-v1.0.7-code8.apk` on Android and `https://sadhana-mobile.vercel.app` on iPhone Safari.
2. Owner confirms official batch placement for the `3` Gmail accounts in `TEST Batch A` and answers `release-pack/OPEN_SCORING_QUESTIONS.md`.

---

# Handoff — Release 1 & UAT Ship (`4295a44` / `v1.0.1-uat`)

## RELEASE 1 SHIP & HOTFIX — 2026-12-31 (`BUILD_SHA = 4295a44`)

### DONE

- Landed Release 1 across SQL migrations (`202612300011`–`202612300014`, all `24/24` migrations local=remote on TEST `bejrmaqxujrtezgezqiw`), `packages/shared`, `apps/mobile` (`1.0.6` / `versionCode 7`), `apps/admin`, `docs/`, and `release-pack/`.
- Executed live hosted Playwright verification (`release1_live_browser_e2e.mjs`) at `8449ff5` (`v1.0.0-uat`), which caught two real UI auth bugs: concurrent first-time Admin TOTP enrollment `/auth/v1/factors` race (`HTTP 422/404/500`) and missing post-login redirect on direct Mobile `/sign-in` visits.
- Fixed both hotfixes cleanly and bumped Mobile version to `1.0.6` (`versionCode 7`), tagged `v1.0.1-uat` at `4295a44` (`4295a44857dac5d03ae474a13f6dfcbf5c579d35`), pushed to `origin/release/final` and `origin/main` (`CI` `52916561160` & `Security` `52916561151` green).
- Stored Google UI env flags (`VITE_ENABLE_GOOGLE_AUTH=false`, `VITE_GOOGLE_AUTH_ENABLED=false`, `VITE_GIT_COMMIT=4295a44`) updated in Vercel Production/Preview and both Vercel production apps redeployed:
  - Mobile (`dpl_GVcgyJsCsXy8BmA1pu5TbcWm2XCi`): `https://sadhana-mobile.vercel.app/version.json` -> `{"app":"sadhana-mobile","version":"1.0.6","androidCode":7,"commit":"4295a44"}`
  - Admin (`dpl_CAsSCNEqocH2HVgQdZbVD3a91w6m`): `https://sadhana-admin-delta.vercel.app/version.json` -> `{"app":"sadhana-admin","version":"0.1.0","commit":"4295a44"}`
- Built, signed, and verified `release-pack/sadhana-v1.0.6-code7.apk` (`6,085,154` bytes, gitignored; SHA-256 `C95B18CA2B60E89CB20F514B257593905231D1CDFC05DF444E0E932D7AEB653A`; `apksigner` v2 verified, `aapt2`: `org.sadhana.app`, `versionCode='7'`, `versionName='1.0.6'`, non-debuggable, TEST host only).
- Re-ran live Playwright E2E against both `4295a44` Vercel apps: **`10/10` flows PASS** (single `POST /auth/v1/factors`, direct `/sign-in` -> change-password -> consent -> profile -> `Nakula` card `35/50` body & `30/45` morning -> Week -> Updates -> Settings `4295a44` -> Person 4-week view -> Row Suspend -> `screen-blocked`), `errors: []`, **`15/15` PNGs** (`360px`, `200%` font, dark mode, `1280px`) with `overflowX=false`, `auth.users` count clean (`26 -> 26`).

### COMMANDS RUN

- `npm run verify` (`lint`, `typecheck`, `test` [`shared` `5`, `admin` `29/29`, `mobile` `46/46`, `db:static-check` `29` tables, `test:db` `44/44`], `build` zero `>500 kB` warnings) — PASS (`4295a44`).
- `npm run test:e2e` (`6/6`), `node --test tests/security/*.test.mjs` (`11/11`), `npm run secret-scan` — PASS (`4295a44`).
- `npm audit --audit-level=high` (`0` vulnerabilities), `supabase migration list --linked` (`24/24` local=remote) — PASS.
- `npx tsx --test apps/mobile/src/auth/errorReporter.test.ts` — PASS (`1/1` PII scrubber check).
- `apksigner verify --print-certs --verbose release-pack/sadhana-v1.0.6-code7.apk` & `aapt2 dump badging` & ZIP asset inspection — PASS (`4295a44`, TEST host only).
- `py`/Playwright `release1_live_browser_e2e.mjs` against `4295a44` Vercel apps — PASS (`10/10` steps, `factors_post_count=1`, `errors=[]`, `15/15` screenshots, `auth.users 26 -> 26`).

### NOT DONE

- Physical Android APK (`sadhana-v1.0.6-code7.apk`) and iPhone Safari PWA UAT checklist (`release-pack/PHONE_UAT_CHECKLIST.md`, `release-pack/CLIENT_SIGNOFF_SHEET.md`).
- Live owner confirmation of 5 open scoring questions (`release-pack/OPEN_SCORING_QUESTIONS.md`) and cleanup decision on TEST's `22` orphan `profile_status=null` auth users + `1` legacy `2026-12-30` card (`provisional_v1`) + `external.google: true` setting on TEST Auth.

### BLOCKED

- Live `scripts/backup-db.mjs` + `scripts/restore-test-db.mjs` (`pg_dump`/`psql`/Docker & `BACKUP_ENCRYPTION_KEY` not available locally; unit-tested cleanly via `Security Attack 5`).
- Live `scripts/check-hosted-settings.mjs` (`SUPABASE_ACCESS_TOKEN` not set locally; unit-tested via `Security Attack 7`).
- Production (`LIVE` `rptexmtxuiujjyrksbkq`): untouched and **NOT READY** until UAT sign-off, restore drill, policy answers, and `APPROVE LIVE`.

### CONTRACT CHANGES

- Release 1 SQL/Edge/UI/Scoring contracts frozen at `4295a44` (`v1.0.1-uat`); final Phase 6 update modifies only `docs/` and `release-pack/*.md`.

### NEXT

1. Owner tests `release-pack/sadhana-v1.0.6-code7.apk` on Android and `https://sadhana-mobile.vercel.app` on iPhone Safari using `release-pack/PHONE_UAT_CHECKLIST.md`.
2. Execute live `pg_dump` + encrypted restore drill and `scripts/check-hosted-settings.mjs` from an environment with Postgres CLI tools, `BACKUP_ENCRYPTION_KEY`, and `SUPABASE_ACCESS_TOKEN`.
3. Owner confirms TEST orphan user cleanup and `release-pack/OPEN_SCORING_QUESTIONS.md` answers prior to any `APPROVE LIVE` deployment.

---

# Handoff — builder session b2 → b4 continuation

## CURRENT TEST FOLLOW-UP — 2026-12-30 20:06 IST

### DONE

- Scope remained `C:\dev\Sadhana` and Supabase Test ref
  `bejrmaqxujrtezgezqiw`; no Live database or Live dashboard setting was changed.
- Direct `supabase migration list --linked` reconciliation passed: all 20 local
  migration versions (`0001` through `202612300010`) match the remote Test history.
- `supabase db push --linked --include-all --include-seed --dry-run` reported no
  pending migrations; only the repeatable `supabase/seed.sql` hash update was
  pending.
- The first seed attempt exposed a real repeat-run defect (`score_rule_date_overlap`).
  Fixed `supabase/seed.sql` to update an existing TEST_ONLY rule before inserting,
  then reran the Test-only seed successfully. No users or passwords are in the seed.
- Hosted unauthenticated `save-entry` POST returned HTTP `401` (not `404`).
- `node scripts/qa-hosted-permissions.mjs` passed **18/18** against Test using
  five random temporary users; its `finally` cleanup deleted all five users.
- An isolated hosted Test loop passed with two additional random users: staff
  TOTP enrollment/verification reached `current_staff_context` at AAL2,
  `create-account` returned a one-time temporary password and
  `must_change_password=true`, first login saw the forced change, password
  change + privacy/terms consent + profile update completed, `save-entry`
  succeeded, and the AAL2 staff client read the saved card. Cleanup deleted both
  temporary users.
- Read-only HTTP checks for both deployed Vercel apps and `/privacy`/`/terms`
  returned HTTP 200 with CSP, HSTS and `X-Frame-Options: DENY`.
- Current Test APK `release-pack/sadhana-v1.0.4-code5.apk` was rebuilt from the
  password-only v1 source and verified: SHA-256
  `22EB007E1803578C9F42087F6F87EC8484C2FBDF071CAA476159874242F070F`,
  APK Signature Scheme v2, one signer, package `org.sadhana.app`,
  `versionCode=5`, `versionName=1.0.4`, `minSdk=26`, `targetSdk=36`.
- Test Auth URL Configuration was updated in the Test dashboard only: Site URL is
  `https://sadhana-mobile.vercel.app`; mobile and admin `/auth/callback` URLs were
  added and the dashboard reported both entries saved.
- Updated hosted verification scripts to send new `sb_publishable_*` and
  `sb_secret_*` values through the `apikey` header only; they no longer send a
  publishable/secret key as a fake Bearer token. Added a contract test for this
  boundary and for repeatable score-rule seeding.
- `node scripts/verify-test-project.mjs` now uses an optional server-only Test
  secret for the protected schema probe and passed with `Auth 200, REST 200`;
  without that key it reports `BLOCKED` instead of falsely reporting a REST
  deployment failure.
- Read-only Test Auth Admin API verification found `22` Auth users, `18` staff
  rows, and exactly `2` `admin`-role staff accounts with verified TOTP factors.
  No identities or credentials were printed.
- The Test deploy workflow now treats `CRON_SHARED_SECRET` as optional for the
  core deployment. When it is absent, only scheduled push/reminder delivery is
  disabled; the workflow still requires Test-scoped deployment access and a
  Test database connection, and keeps the cron functions fail-closed.
- Aligned the simplified v1 auth scope: mobile and admin Google sign-in are now
  opt-in (`VITE_GOOGLE_AUTH_ENABLED=true` / `VITE_ENABLE_GOOGLE_AUTH=true`),
  while the default build is password-only. FCM registration remains disabled
  and local reminders remain the v1 fallback.
- Vercel production deployments completed for both Test apps: mobile deployment
  `7tgEyfX31kFNtVwKqTU9GwncSuAn` and admin deployment
  `6VmiGkSXca6rJEe2TxveX1i5NiUo`; both are READY and aliased to the intended
  production URLs. The hosted v1 Google buttons are hidden.
- Test-only `supabase config push` is now explicit and verified: Vercel site and
  callback URLs, `enable_signup=false`, TOTP enrollment/verification enabled,
  original API schemas and vector storage disabled. Public Auth settings return
  HTTP 200 with `disable_signup=true`; the Google provider remains configured
  for a future opt-in release but is hidden in v1 clients.

### COMMANDS RUN

- `supabase migration list --linked` — PASS, 20/20 local = remote through
  `202612300010`.
- `supabase db push --linked --include-all --include-seed --dry-run` — PASS, no
  pending migrations; only the seed hash was listed.
- `supabase db push --linked --include-all --include-seed --yes` — PASS, updated
  the repeatable `supabase/seed.sql` hash on Test; no accounts or passwords were
  seeded.
- `npm run test:db` — PASS, 38/38; `node scripts/check-database.mjs` — PASS,
  28 public tables with RLS and explicit grants. `npm run verify` passed lint,
  typecheck, unit suites `5 + 25 + 34 + 18`, static checks and database
  contracts `38/38`; its first build phase hit the generated-cache EPERM noted
  below, and the two workspace builds passed in the elevated rerun.
- Hosted `save-entry` unauthenticated POST — PASS, HTTP 401.
- `node scripts/qa-hosted-permissions.mjs` — PASS, 18/18.
- `node scripts/verify-test-project.mjs` with Test server key — PASS (`Auth 200`,
  `REST 200`).
- Hosted temporary-account loop — PASS, all seven loop assertions and cleanup.
- `npm run test:e2e` — PASS, 6/6; `node --test tests/security/*.test.mjs` — PASS,
  11/11; `npm run secret-scan` — PASS; `npm audit --audit-level=high` — PASS,
  0 vulnerabilities.
- `node --test supabase/tests/admin-rename-org-contract.test.mjs` — PASS, 3/3
  after making the cron secret optional for core Test deployment. The first
  `npm run verify` build phase hit a Windows EPERM on generated
  `apps/*/tsconfig.tsbuildinfo`; after removing those generated cache files in
  an approved elevated rerun, `npm run build --workspace @sadhana/admin` and
  `npm run build --workspace @sadhana/mobile` both passed. A fresh `npm audit`
  retry was blocked by local DNS (`registry.npmjs.org`), while the prior audit
  result remains 0 vulnerabilities.
- Mobile/admin auth tests after the v1 scope change — PASS; Google is disabled
  unless explicitly enabled by a build environment flag.
- `npm run build:phone --workspace apps/mobile` + `:app:assembleRelease` — PASS;
  signed Test APK rebuilt, copied to `release-pack/sadhana-v1.0.4-code5.apk`,
  and verified with APK Signature Scheme v2 and `aapt2` (`org.sadhana.app`,
  `versionCode=5`, `versionName=1.0.4`, `minSdk=26`, `targetSdk=36`).
- `vercel deploy --prod --yes --project sadhana-mobile` — PASS, READY and
  aliased to `https://sadhana-mobile.vercel.app`; `vercel deploy --prod --yes
  --project sadhana-admin --archive=tgz` — PASS, READY and aliased to
  `https://sadhana-admin-delta.vercel.app`.
- `node scripts/qa-hosted-verify.mjs` — PASS, 13 public checks; mobile/admin
  Google buttons are hidden in v1. Read-only HTTP checks for `/`, `/privacy`
  and `/terms` — PASS, HTTP 200 with CSP, HSTS and `X-Frame-Options: DENY`.
- `supabase config push --project-ref bejrmaqxujrtezgezqiw --yes` — PASS,
  Test-only auth/API/storage settings applied; public `/auth/v1/settings` probe
  — PASS, HTTP 200, `disable_signup=true`, Google provider state reported
  separately without printing keys.

### NOT DONE

- Test currently has two persistent `admin`-role accounts with verified TOTP;
  exact owner identity matching is not asserted by the read-only count. Real
  device sign-in still needs owner verification.
- Physical-device checks, Vault cron equality, push delivery, and Google/native
  Android round-trip remain unverified as listed below.

### BLOCKED

- The supplied `sbp_...` access token lists only the Live project and returned
  HTTP 403 for Test Management API configuration. It was not used to change Live.
  Test database reconciliation used the owner-provided Test pooler password instead.
- Test public REST reads without a user are correctly protected (`42501` through
  the Supabase JS client); migration proof therefore uses the database migration
  list, not an anonymous `centers` read.

### CONTRACT CHANGES

- `supabase/seed.sql`: repeatable TEST_ONLY score-rule update/insert logic.
- Hosted verification scripts: new API keys are sent only in `apikey`; user JWTs
  remain separate `Authorization: Bearer` headers.
- `.github/workflows/deploy-test.yml`: `CRON_SHARED_SECRET` is optional for core
  Test deployment; when absent, scheduled push/reminder functions remain
  fail-closed while migrations, auth, card saving and admin flows can deploy.
- v1 auth boundary: Google is disabled by default in both client builds and is
  only enabled with an explicit build flag; FCM remains disabled in v1.
- `supabase/config.toml`: hosted Test-only site, callback, signup, MFA, API
  schema and storage-vector settings are explicit so a future config push cannot
  silently replace them with localhost/default values.

### NEXT

1. Confirm that the two verified Test admin accounts are the owner-selected
   accounts, then perform the real-device admin sign-in check.
2. Keep scheduled push/Vault, real-device, native Google/FCM and official scoring
   inputs as explicit blockers until their evidence exists. `CRON_SHARED_SECRET`
   is only required when enabling scheduled push/reminder delivery.

## BUILDER REFERENCE

- Read the complete owner setup reference at
  `C:\Users\avadu\.codex\attachments\140deab6-cf85-4495-93a4-8e1be471d147\Pasted text.txt`
  (1,136 lines) and the complete execution plan.
- The sanitized reusable summary is in `docs/BUILDER_REFERENCE.md`.
- Active role: **Builder agent**. Immediate milestone: Test-only Android debug
  app that starts independently after USB disconnect.
- R2 remains explicitly deferred and unchanged.

## DONE

- Read the complete supplied execution plan.
- Created the repository instruction file and carried forward its corrections.
- Recorded the missing newer blueprint and missing `docs/inputs/` fixtures without
  inventing score rules or syllabus items.
- Added the initial monorepo and plain route/auth contracts for the B2 work.
- Added a foundation migration with RLS, explicit grants, active/access checks,
  guardian confirmation auditing, and fail-closed cron function contracts.
- Consolidated the duplicate draft schema onto the existing `profiles.user_id` / `cards` foundation;
  added `devotee_assignments`, `unlocked_dates`, `profile_views`, server-only `save_sadhana_entry`,
  optimistic revision checks, and deleted-post content clearing.
- Added shared India-time/date helpers, validation, route-gate order tests, a
  user-keyed offline queue contract, mobile/admin Vite builds, and CI verify wiring.
- Added a secure-storage session boundary with local/all-device sign-out modes,
  approved deep-link parsing, dashboard `aal2`/30-minute idle guards, and tests.
- Added the B2 real-device manual test list; it remains **NOT RUN**.
- Reconciled the Test Supabase project reference in `supabase/config.toml` and expanded `.env.example` with client-safe, server-only, CI, push and release variable names without storing credential values.
- Recorded the T1 Round 2 amendments in `docs/CORRECTIONS.md`.
- Read-only verification reached the supplied Supabase Test project: Auth settings responded successfully and the REST route returned `404` for `centers`, confirming the supplied key path was accepted but the migrations are not deployed there yet.
- Added ignored `apps/mobile/.env.local` and `apps/admin/.env.local` files containing only the Test URL, publishable key and Turnstile site key; no secret values were stored in the repository.
- Updated the Edge Function key boundary to prefer `SUPABASE_PUBLISHABLE_KEY` and retain only a legacy `SUPABASE_ANON_KEY` fallback; the first-admin preflight now names `SUPABASE_SECRET_KEY`.
- Added `.github/workflows/deploy-test.yml`, a manually triggered, Test-only migration/seed/Edge Function deployment that fails closed when `SUPABASE_ACCESS_TOKEN`, `SUPABASE_TEST_DB_PASSWORD` or `CRON_SHARED_SECRET` is missing.
- Strengthened chart-driven scoring validation for band overlap/range errors;
  production still refuses `TEST_ONLY` rules.
- Added persistent, versioned offline queue storage with user isolation and retry
  tests.
- Updated `save-entry` to authenticate and call the server-only `save_sadhana_entry`
  RPC with client-version conflict handling; response remains marked scoring
  `BLOCKED` until official chart inputs exist.
- Added staff action RPCs and named wrappers for invite, approve, guardian
  confirmation, suspend, access-until, assignment move, and unlock-date, with
  `aal2`, center scope, self-suspend protection, guardian checks, and append-only
  audit enforcement.
- Added deterministic dashboard calculations for center averages, under-five
  privacy hiding, filled X/Y, inactive-over-seven-days, and formula-safe CSV
  export, with typed hooks and tests.
- Added B5 delta-sync helpers with a 60-second overlap, deleted-post redaction,
  reminder eligibility/payload rules, offline update-cache storage, and SQL
  functions for post acknowledgement, channel read position, and device tokens.
- Added reminder hardening for the required `13:30`, `15:30`, and `17:00` UTC slots,
  a null-safe `push_runs` idempotency index, and a secret-gated FCM reminder worker
  that filters inactive/complete users, sends generic payloads, removes invalid tokens,
  and records resumable run counts.
- Added verified-email invitation account linking, an auth-user trigger, app-open and
  consent write functions, and contract tests for the C5/C6/C9 safety rules.
- Added a caller-bound, re-authentication-gated `delete_my_account()` RPC; personal
  rows cascade from `auth.users` and the audit log retains no names.
- Added the re-authenticated account-deletion Edge Function and `docs/RUNBOOK.md`
  covering deploy, rollback, restore, key rotation, admin recovery, and current
  owner-only blockers.
- Added Cloudflare Turnstile to the mobile auth form with token forwarding for
  sign-in, invited sign-up, and password reset; the secret remains server-only.
- Added non-R2 release infrastructure: Cloudflare Workers SPA fallback with CSP,
  HSTS and security headers; manual Test/live web deployment workflow; dependency
  audit, Gitleaks and bundle secret-scan workflow; Dependabot; uptime checker;
  k6 card-save load-test script; and database pruning/center-stat operations SQL.
- Added embedded-browser “Open in Chrome”, profile/consent/guardian/settings
  screen states, and an executable auth-gate contract test covering all required
  gate paths.

## COMMANDS RUN

- `Get-Content -Raw C:\Users\avadu\Downloads\Sadhana app two-agent execution plan and prompts.md`
  — complete plan read successfully.
- `Get-ChildItem -Recurse docs/inputs` — confirmed the inputs directory was absent.
- `node --version` — `v26.5.0`.
- `npm --version` — `11.17.0`.
- `npm install` — installed 81 packages; npm audit reported 0 vulnerabilities.
- `npm run verify` — PASS: lint, typecheck, 23 unit tests across shared/mobile/admin,
  8 database-contract tests, static RLS/grant check, and both Vite production builds.
- `node scripts/check-database.mjs` — PASS: 25 public tables, all have RLS and
  explicit grants.
- `npm run test:db` — PASS: 8 database-contract tests, including reminders,
  account linking, staff controls, updates, and deletion.
- `npm run test:e2e` — PASS: 2 contract tests for auth-gate order and web security headers. These are not real browser/device runs.
- `supabase db reset --local` — BLOCKED after config validation: the installed CLI
  reached Docker and reported `dockerDesktopLinuxEngine` is not running.
- `supabase db push --linked --include-all --yes` — BLOCKED: the local CLI is not
  linked to the TEST project.
- `supabase link --project-ref bejrmaqxujrtezgezqiw` — BLOCKED: current CLI account
  lacks privileges to retrieve the project status. No Live project was accessed.
- Read-only Supabase Management API check with the supplied PAT — PASS for credential
  validity; it lists only Live project `rptexmtxuiujjyrksbkq` (`sadhana-live`, Mumbai).
  The configured TEST ref is not visible to that token, so no migration was pushed.
- Read-only Cloudflare account check — account authentication succeeded; Pages has no
  projects and Cloudflare reports R2 is not enabled. No deployment or bucket mutation was made.
- `npm --workspace apps/mobile test` — PASS on rerun: 5 tests passed. The first full verify attempt had one transient persistent-queue failure; rerun passed.
- Supabase Test HTTP probes — publishable and secret key checks reached the project; Auth settings returned `200`; `centers` returned `404` because the schema is not deployed yet. Live was not accessed.
- `npm run verify` (current session) — PASS: lint, typecheck, 31 total test cases including 8 database-contract tests, static database check, and both Vite production builds.
- Secret/bundle scan (current session) — PASS for the supplied private-value patterns; only intentional role names such as `service_role` remain in grants/tests.
- `npm run secret-scan` — PASS: no private-value patterns found.
- `docker info` — BLOCKED: `dockerDesktopLinuxEngine` named pipe is unavailable.
- `npm test` and `npm run build` after Turnstile wiring — PASS; the mobile bundle
  built successfully.
- `supabase db reset --local --yes` — BLOCKED/stopped after no output because the Docker engine is unavailable.
- `supabase db push --db-url ... --dry-run --include-all --yes` — BLOCKED: the direct Test database host is IPv6-only in this environment.
- Mumbai pooler dry-run — BLOCKED: the candidate pooler responded `tenant/user ... not found`; the exact Connect-string host must come from the Test project's Connect dialog. No migration was applied.
- `npm run verify` (final current-session pass) — PASS: lint, typecheck, 31 test cases including 8 database-contract tests, static database check, and both Vite production builds.
- `npm run test:e2e` (current session) — PASS: 2 contract tests for gate ordering and web security headers.
- `npm run secret-scan` (current session) — PASS.
- Added real mobile Supabase session/profile/consent loading with offline session preservation,
  production service-worker registration, manifest metadata, and an authenticated plain admin
  dashboard shell. Typecheck/build/tests pass after these changes.
- Added `docs/VERIFY.md` with explicit PASS/NOT VERIFIED evidence and TEST-only owner commands.
- Docker start was requested under the granted permission but the approval service rejected the
  action because of its usage limit; no bypass was attempted.
- `supabase db reset --local --yes` retried — BLOCKED before Docker inspection because the
  Supabase CLI could not write its user telemetry file; Docker Linux engine is also unavailable.
- `npm run verify:test` — BLOCKED in the sandbox network: DNS lookup for the configured TEST
  host failed (`ENOTFOUND bejrmaqxujrtezgezqiw.supabase.co`). No remote write occurred.
- No real-device, email, push, Play Console or deployed-database test was claimed.

## NOT DONE

- Official scoring engine and golden-card verification.
- Live Supabase migration/RLS execution, OAuth clients, email delivery, Capacitor Android
  build, push, Cloudflare deployment and real-device checks.
- Dashboard data screens beyond the plain overview shell, media, backups, measured load testing and
  final audit.

## BLOCKED

- **Official score chart and golden cards:** owner must add one chart and 5–10
  hand-worked cards per batch under `docs/inputs/`; release scoring remains BLOCKED.
- **Camp/Vani syllabus:** owner must add the authoritative lists under
  `docs/inputs/`.
- **Newer blueprint:** owner must replace `docs/BLUEPRINT.md` with the complete
  document.
- **Agent pack:** `Sadhana_Agent_Pack.zip` was not present in Downloads; the available workspace, execution plan and production-blueprint files were used instead.
- **Supabase Test schema deployment:** the Test URL, ref and publishable key are configured locally, and the REST/Auth probes accept the supplied key path. Migrations have not been pushed. The owner must provide the exact Test Connect connection string or a properly scoped Supabase Management/CLI token, then run the Test-only migration gate. Live remains isolated.
- **Supabase CLI access:** the value labelled `sadhana token` is `sbp_...` but was supplied under Firebase; it was not used as a Supabase Management token. Provide a clearly identified Test Supabase CLI/PAT token through GitHub Secrets or the exact Test Connect string. Then run `supabase db push --project-ref bejrmaqxujrtezgezqiw --include-all --yes` and `supabase test db`.
- **Credential safety:** the Cloudflare token, R2 access key/secret, and Supabase PAT were pasted into chat; rotate all of them after verification and replace them in the owner secret manager.
- **Local database gate:** start Docker Desktop's Linux engine, then rerun
  `supabase db reset --local` and `supabase test db`; no live database claim is made here.
- **Google OAuth/email:** provide Android and web OAuth clients, redirect allow-list,
  SMTP provider/domain and SPF/DKIM credentials.
- **Android release:** provide Play Console, Firebase server service-account credentials, Android OAuth client, signing key and `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` as GitHub secrets. `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are client-safe Test build variables. Never paste secrets in chat.
- **Cloudflare/R2:** R2 is intentionally unchanged and deferred. Owner must enable R2, create/name the TEST bucket, and provide the R2 keys before media/backup deployment. The non-R2 Workers deployment workflow is ready.
- **Push:** Firebase web config and VAPID public key were supplied, but no Firebase service-account private key was supplied; the `sbp_...` value cannot be treated as an FCM credential without owner confirmation.

### B5 notification implementation update

- Added `202612290009_notifications.sql`: staff/MFA-gated announcement creation, organization/center/batch audiences, token unregister/re-registration, invalid-token metadata, delivery evidence, stats RPC, and RLS/grants.
- Added `202612290010_notification_cron.sql`: optional Supabase `pg_cron`/`pg_net` jobs for due announcements every minute and reminders at 19:00, 21:00 and 22:30 IST. It reads `sadhana_functions_base_url` and `sadhana_cron_shared_secret` from Vault at run time.
- Implemented `send-push` and `send-reminders` with FCM HTTP v1, `FIREBASE_SERVICE_ACCOUNT_JSON` backend-only, `CRON_SHARED_SECRET`, consent filtering, completed-card skipping, idempotent `push_runs`, failed-attempt tracking and invalid-token removal.
- Added Capacitor Push Notifications integration, Android `POST_NOTIFICATIONS`, notification channel, hashed device registration, token refresh handling through repeated registration events, logout unregister, and announcement tap navigation.
- Added an admin composer with preview, all/center/batch targeting and evidence stats. Added [`docs/MANUAL_TESTS_FCM.md`](MANUAL_TESTS_FCM.md); it remains **NOT RUN** until actual delivery on a physical Android phone.
- Local SDK/emulator setup is being attempted per the owner’s updated instruction. Physical phone tests stay **NOT RUN**; no production or Live database changes were made.
- **Google OAuth:** one web OAuth client was supplied; Android client/fingerprint and final redirect allow-list are still missing. The client secret was exposed in chat and must be rotated before production use.
- **Turnstile:** client wiring is complete. Owner must enable Cloudflare Turnstile
  in TEST Supabase Auth and configure the server-only `TURNSTILE_SECRET_KEY`;
  rotate the secret pasted in chat.
- **Legal/release:** provide organization name, grievance email, lawyer-reviewed
  privacy/terms, and 12 opted-in testers for the Play closed test.
- **Branch b1/b2:** the Git root is the user's Desktop and contains unrelated dirty
  changes; I did not switch or reset that parent repository. The Sadhana changes
  are present in this workspace, but an owner should create/checkout the requested
  branch from a
  clean Sadhana repository before committing.

## CONTRACT CHANGES

- Added write state contract: `idle | saving | saved | queued | conflict | failed`.
- Added explicit `offline` read state and `lockedReason` field.
- No scoring or syllabus contract was invented.

## NEXT

1. Add the newer blueprint and official inputs.
2. Install dependencies and run the local unit/typecheck suite.
3. Configure a Supabase TEST project, then complete B2 authentication against it.
4. Run B3 golden-card verification only after official inputs exist; keep the
   score gate BLOCKED until then.

## CURRENT SESSION UPDATE

### DONE

- Kept `C:\Users\avadu\Downloads\Sadhana app two-agent execution plan and prompts.md` as the standing project reference; its instructions are subordinate to the owner's direct request.
- Confirmed `Sadhana_API_Setup.md` and repository `README.md` are absent; no missing API setup or business rules were invented.
- Added `@supabase/supabase-js` to mobile/admin and wired publishable-key-only client configuration with persistent sessions.
- Replaced mobile email/password, invited-account, reset-email and web Google OAuth placeholders with Supabase Auth calls. Android-native Google remains explicitly blocked until the Android OAuth client and native adapter are supplied.
- Added admin Supabase password sign-in followed by Supabase MFA/TOTP challenge and verification; staff access is not treated as authorized before `aal2`.
- Added `scripts/verify-test-project.mjs` and `docs/SMTP_SETUP.md` for Test reachability and Resend domain-verification gates.
- Generated `apps/mobile/android` with the official Capacitor `npx cap add android` flow. Generated variables set compile/target SDK 37.
- Corrected the Android workflow to run from `apps/mobile`, require Test client/signing secrets, decode the keystore only in CI, and upload signed APK/AAB artifacts. Keystores are ignored.

### COMMANDS RUN

- `npm install @supabase/supabase-js --workspace apps/mobile --workspace apps/admin` — PASS; 9 packages added, 0 vulnerabilities.
- `npm install @capacitor/core @capacitor/cli @capacitor/android --workspace apps/mobile` — PASS; 88 packages added, 0 vulnerabilities.
- `npm run verify` after client/auth and Android workflow changes — PASS: lint, typecheck, 31 unit/contract tests, static RLS/grant check and both Vite production builds.
- `npm run secret-scan` — PASS.
- `npm run verify` — PASS after the consumer write-path changes: lint, typecheck, unit
  suites, 18 database-contract tests, static RLS/grant check and both production Vite
  builds. Vite reports a non-failing bundle-size warning above 500 KB.
- `npm run test:e2e` — PASS: 2 contract tests; no real browser/device run.
- `node scripts/verify-test-project.mjs` against supplied Test URL/key — BLOCKED as designed: Auth was reachable, but `centers` returned HTTP 404 because Test migrations are not deployed.
- `npx cap add android` from `apps/mobile` — PASS; native Android project generated.
- `npx cap sync android` from `apps/mobile` — PASS; web assets and Capacitor config copied successfully.
- `cmd /c gradlew.bat :app:assembleDebug --no-daemon` — BLOCKED: Android SDK location is not configured (`ANDROID_HOME`/`ANDROID_SDK_ROOT` absent and no `local.properties`). Gradle wrapper ran successfully.

### NOT DONE

- Real Android build/device check, email delivery, push, deployed database, Live deployment, scoring/golden-card verification, and final audit.

### BLOCKED

- Android local build needs Android SDK/platform 37 and `ANDROID_HOME`/`ANDROID_SDK_ROOT`, or an untracked `apps/mobile/android/local.properties`. GitHub Actions installs Android tooling through `setup-android`.
- Test migrations still need a Test-scoped Supabase Management token or exact Test Connect string; Live remains untouched.
- Official score chart, golden cards, syllabus lists, newer blueprint, Firebase server credential, Android OAuth client/fingerprint, verified SMTP domain and legal inputs remain owner-provided.

### CONTRACT CHANGES

- Client apps now consume only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; no private key is accepted in a `VITE_` variable.
- Android CI is Test-only and manual; production deployment remains outside this workflow.

### NEXT

1. Owner supplies the exact Test database Connect string or Test-scoped CLI token and runs the Test-only deployment workflow.
2. Install/configure Android SDK locally or run the Android workflow with required Test/signing secrets.
3. Add official scoring/syllabus inputs, then continue the approved B3/B4 phase gates.

## WINDOWS BUILDER SESSION — APK AND LOCAL RUNTIME

### DONE

- Read the attached continuation brief. `C:\Users\avadu\Downloads\Sadhana_Windows_Builder_Task.txt` is missing; work continued from the attached brief, the standing execution plan and this handoff.
- Reused the existing machine installations instead of copying another app's source or credentials: Temurin Java 21, Android SDK at `C:\Users\avadu\AppData\Local\Android\Sdk`, platform 37, build-tools 37.0.0, platform-tools/ADB 37.0.3, Node 26.5.1 and npm 11.17.0.
- Persisted user-level `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_SDK_ROOT` and required Android PATH entries. Added ignored `apps/mobile/android/local.properties` with the verified SDK path.
- Built the Test debug APK successfully with Gradle.
- APK package: `org.sadhana.app`; version code 1; compile SDK 37; target SDK 37; min SDK 26.
- APK signature: verified with APK Signature Scheme v2; one signer.
- Debug certificate SHA-1: `57:3A:3A:3F:A9:E1:14:49:0E:90:BA:28:AB:6F:70:B6:B0:D6:95:A2`.
- Debug certificate SHA-256: `AE:5A:D0:E2:1D:37:9A:72:26:D9:23:74:BF:B0:5F:A9:4B:52:65:21:07:59:66:12:4F:1C:8C:45:9C:8C:3F:B9`.
- Copied verified APK to `C:\Users\avadu\Downloads\Sadhana-test-debug-20261229-235327.apk`; SHA-256 `77BA77BCCBB34CEE3828883401F537ADB44B775D818C3867BDDEB16E99BC5AB9`.
- Started both local Vite apps against the same Test environment: admin `http://127.0.0.1:5173/` and mobile `http://127.0.0.1:5174/`. Both returned HTTP 200.
- Confirmed both ignored app environment files use the same Test Supabase URL and publishable-key configuration; no private keys are in client bundles.

### COMMANDS RUN

- Android SDK inventory — PASS: platform 37, build-tools 37.0.0, ADB 37.0.3 and command-line tools already installed; no unnecessary emulator/system image installed.
- `cmd /c gradlew.bat :app:assembleDebug --no-daemon` — PASS: `BUILD SUCCESSFUL`, 51 actionable tasks.
- `apksigner verify --verbose app-debug.apk` — PASS: one signer; v2 signature verified.
- `keytool -list -v` on the actual debug keystore — PASS; fingerprints recorded above.
- `aapt dump badging app-debug.apk` — PASS; package/SDK metadata recorded above.
- `adb devices -l` — NOT RUN/CONNECTED: ADB daemon started, but no Android device was listed.
- `npx cap sync android` — PASS.
- `npm run verify` — PASS: lint, typecheck, 31 unit/contract tests, static RLS/grant check and both Vite builds.
- `npm run secret-scan` — PASS.
- `npm run test:e2e` — PASS: 2 contract tests.
- Concrete bundle scan — PASS: no concrete Supabase secret, Google OAuth secret, Cloudflare token or `service_role` value found. Supabase's library prefix validator contains the literal `sb_secret_` prefix only; it is not a credential.
- `node scripts/verify-test-project.mjs` — BLOCKED as designed: Test Auth is reachable, but `centers` returns HTTP 404 because Test migrations are not deployed.
- GitHub CLI status — BLOCKED: local GitHub credentials are invalid and the Sadhana folder is inside a broader Desktop Git root with no Sadhana remote; existing GitHub Secrets could not be inspected.

### NOT DONE

- Real device install/launch, native Android Google sign-in, Firebase/FCM, real email delivery, Test database migration deployment, region verification, Live deployment and final audit.

### BLOCKED

- **ADB device:** connect and authorize the intended Android phone, then install `Sadhana-test-debug-20261229-235327.apk` and run the real-device manual checks.
- **Google Android OAuth:** register package `org.sadhana.app` with the SHA-1/SHA-256 fingerprints above in the Google Cloud project, then configure the Android client and verified app links. The web OAuth client alone is insufficient.
- **Supabase Test migrations:** provide a Test-scoped Supabase CLI/Management token or exact Test Connect string. The current Test endpoint accepts the publishable key but has no deployed `centers` table. No Live database was accessed or reset.
- **Firebase:** no Android `google-services.json` or server service-account credential was available; push remains deferred to B5.
- **Region:** Test Mumbai region could not be independently verified because the available management credentials do not authorize the Test project.
- **GitHub:** re-authenticate `gh` and connect/clone the Sadhana repository before inspecting or running existing repository secrets. Do not use the broader Desktop Git root for a commit.

### CONTRACT CHANGES

- Windows user environment now points to the existing Java 21 and Android SDK installations.
- The generated Android project remains Test-only; no Live credentials or deployment path was added.

### NEXT

1. Owner connects/authorizes an Android phone and completes the Google Cloud Android OAuth setup using the recorded package/fingerprints.
2. Owner supplies Test-scoped Supabase deployment access; run the Test-only migrations and database/RLS verification.
3. Add Firebase Android configuration and continue B5 push work only after the approved credentials are available.

## BUILDER REFERENCE / ANDROID-FIRST CONTINUATION

- Read the complete owner setup reference at
  `C:\Users\avadu\.codex\attachments\140deab6-cf85-4495-93a4-8e1be471d147\Pasted text.txt`
  (1,136 lines). The safe reusable summary is `docs/BUILDER_REFERENCE.md`.
- Active role: **Builder agent**. R2 remains explicitly deferred and unchanged.
- Confirmed existing Android project: application ID `org.sadhana.app`,
  compile/target SDK 37, Capacitor 9, and `dist` web directory.
- Added fail-closed `phone` build mode and root scripts:
  `android:doctor`, `android:build:test`, `android:sync`, `android:open`,
  `android:apk`, and `android:install`.
- `npm run android:doctor` — PASS: Android project files, application ID and
  target SDK 37; Java found; `adb` NOT FOUND.
- `npm run android:build:test` — PASS: Vite phone build completed.
- Test bundle host check — PASS: only `bejrmaqxujrtezgezqiw.supabase.co` found.
- `npm run android:sync` — PASS: Test assets copied into Android and plugins
  updated.
- Gradle `:app:assembleDebug` — BLOCKED: the isolated wrapper cache was used,
  but downloading `gradle-9.8.2-all.zip` from `services.gradle.org` timed out.
  No APK path is claimed.
- Full local verification after these changes — PASS: typecheck, unit/contract
  tests, database static/contract tests, secret scan, and web builds.

### Immediate next owner action

Install/configure Android SDK/ADB and make the Gradle distribution available,
then run from the repository root:

```cmd
npm run android:doctor
npm run android:apk
```

Report the generated APK path from actual output, connect the owner’s physical
phone with USB debugging, run `npm run android:install`, then personally verify
launcher startup after USB disconnect. Those physical checks remain NOT RUN.

## BUILDER ANDROID MILESTONE — 2026-12-30

- Reused the installed official Android SDK at
  `C:\Users\avadu\AppData\Local\Android\Sdk` and JDK 21.0.12 from the laptop.
- The cached official Gradle 9.8.2 distribution starts successfully when isolated
  from the stale user-cache native lock. `scripts/android-build.mjs` now accepts
  `SADHANA_GRADLE_BIN` for this case without changing the project wrapper.
- `npm run android:doctor` — PASS: SDK found, Java found, ADB found, package
  `org.sadhana.app`, target SDK 37.
- `npm run android:sync` — PASS; Test-only phone build and Capacitor sync complete.
- `npm run android:apk` with `SADHANA_GRADLE_BIN` — PASS; debug APK assembled.
- APK verification — PASS: package `org.sadhana.app`, target SDK 37, 9,161,688
  bytes, v2 signature valid, SHA-256
  `41C62E4756CF0BC0D302E896E7B41FC8696B4269C8C8E14A4EC86C3AC36B407C`.
- APK copied to
  `C:\Users\avadu\Downloads\Sadhana-Test-Debug-20261230-000420.apk`.
- Bundle scan — PASS: no concrete private/service-role credential; the only
  `sb_secret_` text is the Supabase SDK's prefix-validator code.
- ADB — PASS as a tool, but no device attached. Emulator binary exists, but no
  complete system image/AVD is installed; official system-image installation did
  not complete. No UI/device result is claimed.
- Full details and owner manual list are in `test-reports/android/TEST_REPORT.md`.

R2 and Live remain untouched. Real-device Google/reset/push checks remain
`NOT RUN` until the owner supplies and operates a real phone/approved credentials.

## PROJECT STATUS AUDIT — 2026-12-30

- Created `docs/PROJECT_STATUS_20261230_003533.md` after independently inspecting the
  repository, migrations, functions, apps, workflows, dependencies and build artifacts.
- Audit verdict is **NO-GO**: source contracts and a debug APK exist, but the Test
  schema is not proven deployed, official scoring inputs are missing, native Google,
  real email/push/device flows are untested, and the consumer/admin screens are not
  feature-complete.
- The requested `C:\Users\avadu\Downloads\Sadhana_Builder_Audit_Prompt.txt` was
  missing from the user profile, so the audit records that discrepancy and used the
  complete pasted request plus the complete execution plan instead.
- Latest independent checks: `npm run verify`, `npm run db:static-check`,
  `npm run test:db`, `npm run test:e2e`, and `npm run secret-scan` passed. Test-project
  verification remains blocked by DNS; `npm audit` remains unverified because the npm
  advisory endpoint was not resolvable.

## IMPLEMENTATION SESSION — CONSUMER WRITE PATHS — 2026-12-30

### DONE

- Added additive migration `supabase/migrations/202612300001_consumer_writes.sql`.
- Added caller-bound `update_my_profile()` and `submit_guardian_request()` RPCs;
  guardian confirmation remains staff-only.
- Added real mobile hooks for profile, legal/reminder consent, guardian request and
  daily-card save through the existing `save-entry` Edge Function.
- Added `record_app_open()` after a valid session loads.
- Replaced profile, consent, guardian and reminder placeholder messages with actual
  write calls and retry/error states.
- Added two consumer-write database contract tests.

### COMMANDS RUN

- `npm run typecheck` — PASS.
- `npm test` — PASS.
- `npm run test:db` — PASS: 13 tests.
- `npm run db:static-check` — PASS: 26 public tables with RLS and explicit grants.
- `npm run build` — PASS for admin and mobile; non-failing bundle-size warning remains.
- `npm run test:e2e` — PASS: 2 tests.
- `npm run secret-scan` — PASS.

### NOT DONE / BLOCKED

- Migration has not been applied to hosted Test because Test DNS/schema access is
  unavailable. No Live access was attempted.
- Native Android Google, official scoring, real email/push, emulator/device checks,
  R2 and release deployment remain blocked as previously recorded.

### CONTRACT CHANGES

- New authenticated functions: `update_my_profile(text,date,text,boolean)` and
  `submit_guardian_request(text,text)`. Both revoke public/anon execution and grant
  only to authenticated users.
- Consumer forms now depend on these RPCs and expose saved/failed/queued states.

### NEXT

1. Deploy this additive migration to Test through the existing approved CI path when
   Test-scoped credentials/connectivity are available.
2. Add live Test permission tests for the new RPCs.
3. Continue the admin live-data hook replacement and native Android OAuth work.

- `npm run android:apk` — PASS after this session's changes. Rebuilt Test-only debug
  APK: `C:\Users\avadu\Downloads\Sadhana-Test-Debug-20261230-010254.apk`.
  Package `org.sadhana.app`, target SDK 37, v2 signature valid, SHA-256
  `AB7CBFBA55CD3D918A14BBA06BA30D00357957A63FC5B6B9A5E5B6DBC03A3C13`.

## B5 NOTIFICATION / EMULATOR UPDATE — 2026-12-30

- Implemented and contract-tested the admin-to-consumer notification path: `create_announcement`, `send-push`, `send-reminders`, delivery evidence, token refresh/unregister and stats.
- `npm run verify` — PASS after the notification changes: lint, typecheck, all workspace tests, 26-table RLS/grant static check, 11 DB contract tests and web builds.
- `npm run test:e2e` — PASS (2 contract tests); `npm run secret-scan` — PASS.
- Android toolchain — PASS: JDK 21.0.12, SDK command-line tools, platform-tools/ADB 37.0.3, emulator and build-tools installed; host WHPX usable, 15.2 GB RAM and 126 GB free disk.
- `npm run android:apk` — PASS. Final APK: `C:\Users\avadu\Downloads\Sadhana-Test-debug.apk`, package `org.sadhana.app`, 9,161,688 bytes, target SDK 37, SHA-256 `683B4DAE3F12AA4429683722BAD1B60DB84A3B9DBBE03D03FDBD876C1B0C50C0`, debug v2 signature.
- Created and ran `Sadhana_Test_Device` (API 35 Google APIs x86_64, headless, WHPX). APK install, launch, restart and sanitized logcat checks — PASS. The first run exposed native WebView being misclassified as embedded browser; `apps/mobile/src/App.tsx` was corrected and the regression passed. Emulator was shut down after testing.
- Physical Android phone testing — **NOT RUN** by owner instruction. Admin-to-consumer FCM delivery — **NOT RUN** because no Firebase Android `google-services.json`, backend service-account JSON, or authorized Test staff/consumer sessions were available. The system must not be marked complete until an actual Test notification is received on a real Android phone.
- Evidence: [`test-reports/android/TEST_REPORT.md`](../test-reports/android/TEST_REPORT.md), [`test-reports/android/01-app-launch.png`](../test-reports/android/01-app-launch.png), [`docs/MANUAL_TESTS_FCM.md`](MANUAL_TESTS_FCM.md).

## ROUND 2 RECONCILIATION — 2026-12-30

### DONE

- **Docs (`docs/CORRECTIONS.md`):** Appended the full `## Round 2 (overrides earlier text)` specification (`T1–T18`, `h1`/`h2`/`h3` hardening & release requirements, `Finisher / d* Check`, and `Release Checklist Rows 21–30`), keeping earlier content intact and noting the earlier T1 reconciliation summary is superseded.
- **Database (`supabase/migrations/202612300002_round2_reconciliation.sql`):** Added a new additive migration (leaving `0001_extensions_and_private.sql`, `202612290001`..`202612290010`, and `202612300001_consumer_writes.sql` unmodified):
  - **T4:** Hardened `refresh_center_stats`, added `get_center_scores(date default null)` (`< 5` privacy hiding), hardened `staff_actions('invite')`, and added `staff_bulk_invite(jsonb, boolean default true)` dry-run/apply RPC.
  - **T5:** Altered `unlocked_dates.unlocked_by` and `syllabus_progress.marked_by` to nullable `ON DELETE SET NULL`; updated `delete_my_account()` to accept recent password or OAuth/Google `amr` and write an anonymized `account_deleted` `audit_log` entry after `delete from auth.users`.
  - **T8 / T15 / T17:** Updated `private.required_fields_present` and `save_sadhana_entry` (16KB JSON cap, `coalesce(p_mark_complete, false)`, `required_fields_missing`, idempotent retry before version check, non-throwing conflict payload returning `server_version`); added `get_card_lock_status(date default null)` and `get_my_streak()`.
  - **T10 / T12 / T13 / T14 / T16:** Hardened `link_verified_account`, `profiles_status_joined_on_check`, normalization/monotonic-`last_entry_date`/birth-date-recheck triggers, `update_my_profile`, `submit_guardian_request`, `confirm_guardian`, `staff_actions('approve'/'move')`, and `score_rules_active_read`.
  - **T11:** Restricted `create_announcement` for `in_charge` to own center with `p_batch_id IS NULL`; scoped `channels_scoped_read`, `posts_scoped_read`, `acknowledge_post`, `mark_channel_read`, `active_syllabus_select`, and `staff_audit_select`; added `admin_upsert_syllabus_item`, `admin_delete_syllabus_item`, and `mark_syllabus_progress`.
- **Edge Functions & DB Tests:** Updated `supabase/functions/save-entry/index.ts`, `supabase/functions/delete-account/index.ts`, and `supabase/functions/send-push/index.ts` (CORS/OPTIONS, input validation, HTTP 409 conflict & `lockedReason` mapping, `reauthAccessToken` recency/non-reuse, `in_charge` batch guard); updated `supabase/tests/001_security.sql` (22 assertions) and added `supabase/tests/round2-reconciliation-contract.test.mjs`.
- **CI, Worker & Docs:** Added `delete-account` to `.github/workflows/deploy-test.yml`; switched `.github/workflows/android.yml` to `npm run build:phone --workspace apps/mobile`; updated `.github/workflows/deploy-web.yml` (`pull_request` preview URLs via `wrangler versions upload`, `VITE_TURNSTILE_SITE_KEY`, TEST/LIVE host checks); updated `workers/sadhana-web-worker.ts` CSP for `https://challenges.cloudflare.com`; added `d*` path guard in `.github/workflows/ci.yml`; documented SPF/DKIM/DMARC, provider limits, bounce/429 handling, and 2,000-devotee invite waves in `docs/SMTP_SETUP.md`.
- **Frontend Hooks, SW & Audit Fixes:** Removed unconditional `self.skipWaiting()` from `apps/mobile/public/sw.js` and added SW update registration/banner (`apps/mobile/src/ui/swUpdate.ts`, `apps/mobile/src/main.tsx`, `apps/mobile/src/ui/AppShell.tsx`); preserved `'offline'` status in `useSession`; filtered `ProgressScreen.tsx` `localStreak` to `markComplete === true`; wired `useCenterScores`, `useDeleteAccount`, `get_card_lock_status`, and 409 `server_version` conflict extraction (`apps/mobile/src/data/hooks.ts`); aligned `lockedReason` and `WriteHook<TInput, TResult>` across shared/mobile/admin contracts; fixed `accessUntilInput` clearing and quoted CSV / active-suspended-assigned checks in `apps/admin/src/screens/DevoteesScreens.tsx`; fixed `computedAge` in `useSession`, removed `'offline-user'` queue fallback, added `try/catch` in `updatesCache.ts`, deduplicated push listener setup in `pushRegistration.ts`, forced `isTestOnlyPreviewAllowed()` false in `PROD`/`live`, and enabled `dist/` bundle scanning in `scripts/secret-scan.mjs`.

### COMMANDS RUN

Post-final-edit independent verification (all exited 0):
- `npm run verify` — PASS: lint (`@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared`), typecheck (`@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared`), `npm test` 27/27 (`shared-mjs` 5/5, `admin` 2/2, `mobile` 8/8, `shared` 12/12), `db:static-check` (26 public tables all RLS + grants), `test:db` 18/18, and Vite production builds (`@sadhana/admin` + `@sadhana/mobile`).
- `npm run db:static-check` — PASS (26 public tables).
- `npm run test:db` — PASS (18/18 contract tests).
- `npm run test:e2e` — PASS (2/2 contract tests).
- `npm run secret-scan` — PASS (including built `dist/` bundles).

### NOT DONE

- Live Postgres execution (`supabase db reset` / running `supabase/tests/001_security.sql` pgTAP assertions against Postgres) — Docker Desktop daemon is not running locally.
- Remaining `h1` (`docs/SECURITY.md`, attack suite, CORS Capacitor allow-list, Verified App Links), `h2` (golden-card/scoring tests, minimum-version gate, nightly recompute alert), `h3` (measured results in `docs/RUNBOOK.md`, 4,000-token fake-FCM resume test, 2,000-devotee/730k-card query plans, alerts, maintenance switches), `Finisher / d*` full visual/network checks, and Release Checklist rows 21–30.
- Remaining pre-existing items not yet wired/verified: native Android Google sign-in, Capacitor deep-link/secure-storage wiring, full `apps/admin` live Supabase fetch hooks beyond overview/dry-run/audit, real-device phone/iPhone PWA checks, and live CI runs on GitHub.

### BLOCKED

- **Local Postgres / pgTAP run:** Docker Desktop is unavailable locally (`supabase db reset` / live `001_security.sql` run blocked).
- **External inputs & credentials:** Official score chart, golden cards, syllabus lists (`docs/inputs/`), complete `docs/BLUEPRINT.md`, Test Supabase CLI/Connect deployment access, Android OAuth client + `google-services.json`, FCM server service account, verified SMTP domain, Cloudflare R2 keys, and legal/Play Console inputs remain owner-supplied blockers.

### CONTRACT CHANGES

- Added `lockedReason?: string | null` to read hook state (`packages/shared/src/auth.ts`, `apps/mobile/src/data/contract.ts`, `apps/admin/src/ui/adminData.ts`, `apps/admin/src/data/dashboardHooks.ts`) and typed `WriteHook<TInput, TResult>` across shared/mobile/admin.
- `save_sadhana_entry` and `save-entry` now return HTTP `409` with `{ error: 'conflict', conflict: { server_version, ... } }` on stale/null `client_version` and `required_fields_missing` when completing an incomplete card; `apps/mobile/src/data/hooks.ts` reads `body.conflict?.server_version ?? body.conflict?.current_version`.
- Added backend RPCs `get_center_scores`, `staff_bulk_invite`, `get_card_lock_status`, `get_my_streak`, `admin_upsert_syllabus_item`, `admin_delete_syllabus_item`, and `mark_syllabus_progress`.
- `apps/admin` `isTestOnlyPreviewAllowed()` is forced `false` in `import.meta.env.PROD` and `live` environments.

### NEXT

1. Commit Round 2 reconciliation changes on a clean Sadhana repository branch and protect `main` with CI required (`T18`).
2. Start Docker locally (or deploy to Supabase TEST via CI once Test-scoped credentials are configured) to execute `supabase db reset` and `supabase/tests/001_security.sql` against real Postgres.
3. Proceed in Round 2 order: complete `h1` (`docs/SECURITY.md` + attack tests), `h2` (`docs/DATA_RULES.md` + integrity/golden-card tests once `docs/inputs/` are supplied), `h3` (scale/push/backup/alerts in `docs/RUNBOOK.md`), and `Finisher / d*` + Release Checklist rows 21–30.


## D1 / D2 / D3 DESIGN, PWA & VERIFICATION HANDOFF — 2026-12-30

### DONE

- **D1 (`@mobile-ui`)**: Implemented light/dark design tokens (`apps/mobile/src/styles/tokens.css`), responsive 360px/200%-font styles (`apps/mobile/src/styles/mobile.css`), theme & navigation helpers (`apps/mobile/src/ui/theme.ts`, `navigation.ts`, `swUpdate.ts`), `AppShell`, `StatePanel`, `InstallGuideCard`, `cardModel.ts`, and complete consumer/public UI screens (`SignInScreen.tsx`, `GateScreens.tsx`, `TodayScreen.tsx`, `ProgressScreen.tsx`, `CalendarScreen.tsx`, `CenterScoresScreen.tsx`, `SettingsAndDeletionScreens.tsx`, `App.tsx`). Preserved exact `firstGate` order and all stable `data-testid` hooks; removed direct Supabase calls from `AnnouncementScreen`; removed `[Organization name]`/`[grievance email]` bracket placeholders from `/privacy` and `/terms`; kept scoring visibly `BLOCKED / TEST_ONLY` with `—` (never `0%`), missed days neutral grey, and native Android Google sign-in visibly `BLOCKED`.
- **D2 (`@admin-ui`)**: Implemented light/dark design tokens (`apps/admin/src/styles/tokens.css`), desktop-first/360px-safe styles (`apps/admin/src/styles/admin.css`), `ThemeToggle`, `StatePanel`, `ConfirmDialog`, `BlockedBanner`, `ScoreChart`, `adminData.ts` (+ `adminData.test.ts`), and all 11 staff dashboard views (`OverviewAndScoresScreens.tsx`, `DevoteesScreens.tsx`, `GovernanceScreens.tsx`, `UpdatesAndSyllabusScreens.tsx`, `DashboardScreen.tsx`, `AdminSignIn.tsx`, `App.tsx`, `screens/App.tsx`). Preserved staff routing (`Sign-in -> TOTP -> Role & access_until -> 30-minute idle timeout -> Dashboard`), removed direct Supabase calls from `DashboardScreen.tsx`, added `"Filled X of Y"` next to every average, and added in-page `ConfirmDialog` confirmations (with Escape/Cancel support) for dangerous actions (suspend, re-score, delete post).
- **D3 (`@release-pwa`)**: Updated `apps/mobile/index.html`, `apps/admin/index.html`, `apps/mobile/public/manifest.webmanifest`, `apps/admin/public/manifest.webmanifest`, `apps/mobile/public/sw.js` (app-shell caching + `SKIP_WAITING`), SVG/PNG/maskable/apple-touch icons for both apps, and non-secret Android launcher/splash drawables under `apps/mobile/android/app/src/main/res/`. Created `store/PLAY_LISTING.md`, `store/DATA_SAFETY.md`, `store/PRIVACY_TERMS_ALIGNMENT.md`, `store/TESTER_INSTRUCTIONS.md`, `docs/GUIDE_DEVOTEE.md`, and `docs/GUIDE_INCHARGE.md`.
- **Independent Verification (`@verifier`)**:
  - Audited edit boundaries, `data-testid` preservation (all original IDs preserved directly or via `AppShell`/`NAV_ITEMS`), zero direct Supabase calls in `apps/*/src/{screens,ui}`, and allowed `VITE_*` env vars (`VITE_SADHANA_ENV`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY`).
  - Noted parallel external Builder session additions recorded in `docs/IMPLEMENTATION_STATUS.md` (`202612300001_consumer_writes.sql`, `202612300002_round2_reconciliation.sql`, `apps/mobile/src/data/hooks.ts`, `apps/mobile/src/data/contract.ts`, `apps/mobile/src/data/updatesCache.ts`, `apps/admin/src/data/dashboardHooks.ts`, `packages/shared/src/auth.ts`, `supabase/functions/{save-entry,delete-account,send-push}/index.ts`, and contract tests).
  - Executed all 8 repository verification commands sequentially after final edits (all exited `0`).
  - Executed headless Chromium Playwright verification against built `vite preview` servers:
    - Admin (`1440px` light/dark + `360px` + `200%` font): all 11 screens + Sign-In, all 5 read states (`loading`, `empty`, `error`, `offline`, `ready`), `ConfirmDialog` Escape/Cancel, zero horizontal overflow, zero touch targets `< 48px` at 360px, zero console/page errors.
    - Mobile (`360px` light + dark + `200%` font, with mocked Supabase Auth/REST/Functions network routes in Playwright): all 19 views/gates (`sign-in` Android BLOCKED, `embedded-browser`, `privacy`, `terms`, `announcements`, `consent` re-consent, `profile`, `guardian`, `pending`, `blocked`, `reminders`, `today` including failed/offline-queued states, `progress`, `calendar`, `center-scores`, `settings`, `settings/history`, `settings/permissions`, `delete-account`), zero horizontal overflow, zero touch targets `< 48px`, zero bracket placeholders in `/privacy`/`/terms`.
  - Captured 52 screenshots in `docs/screens/` (`14` admin + `38` mobile light/dark at `360px`).

### COMMANDS RUN

- `npm run lint` — **PASS** (`EXIT:0`; `@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared` `tsc -p tsconfig.json --noEmit`).
- `npm run typecheck` — **PASS** (`EXIT:0`; `@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared` `tsc -p tsconfig.json --noEmit`).
- `npm test` — **PASS** (`EXIT:0`; `packages/shared/test/*.test.mjs`: `5/5`, `@sadhana/admin`: `2/2`, `@sadhana/mobile`: `8/8`, `@sadhana/shared`: `12/12`; `27` total passed, `0` failed).
- `npm run db:static-check` — **PASS** (`EXIT:0`; `database static check passed: 26 public tables, all have RLS and explicit grants`).
- `npm run test:db` — **PASS** (`EXIT:0`; `18/18` contract tests passed).
- `npm run test:e2e` — **PASS** (`EXIT:0`; `2/2` contract tests passed: auth-gate ordering and web worker security headers).
- `npm run secret-scan` — **PASS** (`EXIT:0`; `secret scan passed`).
- `npm run build` — **PASS** (`EXIT:0`; `@sadhana/admin` 97 modules / `547.82 kB` JS, `@sadhana/mobile` 103 modules / `559.84 kB` JS; non-failing Vite `>500 kB` chunk warning).
- Playwright Chromium Admin verification (`vite preview` port `4173`) — **PASS** (`ADMIN PLAYWRIGHT VERIFICATION PASSED: {'360_small_targets': []}`; `0` console/page errors; `14` screenshots saved in `docs/screens/admin-*.png`).
- Playwright Chromium Mobile verification (`vite preview` port `4174` + `TodayScreen` post-fix re-check on port `4175`, Supabase network mocked via `page.route`) — **PASS** across all 19 screens light/dark layout, `200%` font scaling, `>=48px` touch targets, live `online`/`offline` queueing without reload, and single-line stepper labels (`-5`/`+5`/`-15`/`+15` `48x52` `singleLine: True`, `0` page errors; `38` screenshots saved in `docs/screens/mobile-*.png`).

### DEFECTS FOUND (FIXED & UNFIXED)

- **Fixed during swarm:**
  - `apps/mobile/src/screens/GateScreens.tsx`: removed direct Supabase client call from `AnnouncementScreen`, wired `Profile`/`Consent`/`Guardian`/`Reminders` forms to data hooks, and replaced `[Organization name]`/`[grievance email]` bracket placeholders on `/privacy` and `/terms`.
  - `apps/mobile/src/screens/TodayScreen.tsx`: fixed `if (result)` bug treating error/conflict objects as `'saved'` and deleting from `cardOfflineQueue` (now checks `if (result && !result.conflict && !result.error)`); added `online`/`offline` window listeners and live `!navigator.onLine` check inside `handleSave()` so toggling offline queues immediately without page reload.
  - `apps/mobile/src/styles/mobile.css`: updated `.stepper` and `.stepper button` sizing (`min-width: max(var(--tap-min), 3.25rem)`, `white-space: nowrap`) so `-5`/`+5` and `-15`/`+15` stay on a single line at `360px` and `200%` font size.
  - `apps/admin/src/screens/DashboardScreen.tsx` & `apps/admin/src/screens/App.tsx`: removed direct Supabase calls and hardcoded `rows = []`; wired `App.tsx` role/aal2/access-until/30-min idle guards.
  - `apps/mobile/public/manifest.webmanifest` & `sw.js` & Android `res/`: replaced empty `icons: []`, no-cache SW, and template bugdroid/Capacitor splash assets.
- **Unfixed (open in data/hooks/UI):**
  1. `apps/mobile/src/data/hooks.ts` (`useSaveDailyCard`, lines 447–452): checks `message.toLowerCase().includes('409') || message.toLowerCase().includes('stale')` on `result.error.message`, whereas `@supabase/supabase-js` `FunctionsHttpError` sets `.message` to `"Edge Function returned a non-2xx status code"` and puts HTTP status on `error.context.status`. As a result, a real HTTP `409` from `save-entry` currently surfaces as `'failed'` instead of `'conflict'`.
  2. Non-preview admin mode and several consumer read screens (`MyProgress`, `Calendar`, `LoginHistory`, `Announcements`) still display explicit pending-hook states where Supabase-backed read hooks are not yet implemented.

### NOT DONE

- Real hosted Supabase Test schema deployment, live RLS/permission matrix execution, and pgTAP reset (`Docker` unavailable; Test host unresolvable in sandbox).
- Real Google Sign-In (Android native & web OAuth redirect), real SMTP/reset/invite email delivery, and real FCM push notification delivery.
- Official score chart verification & golden-card test table (`docs/inputs/` missing).
- Real physical Android phone check (`docs/MANUAL_TESTS_B2.md`, `docs/MANUAL_TESTS_FCM.md`), physical iPhone Safari `"Add to Home Screen"` + offline check, Play Console closed test (12 testers / 14 days), release keystore/AAB signing, `1024x500` feature graphic, Cloudflare Workers live preview deploy, R2 backup/restore, Sentry, and k6 load test.

### BLOCKED

- **Official score chart, golden cards, and Camp/Vani syllabus (`docs/inputs/`):** missing owner inputs; scoring and syllabus remain visibly `BLOCKED / TEST_ONLY`.
- **Native Android Google Sign-In:** `NATIVE_GOOGLE_NOT_CONFIGURED` until Android OAuth client + native adapter are supplied.
- **FCM Push Notifications:** `google-services.json`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and physical Android test device missing.
- **Supabase Test Deployment & Local DB Reset:** Test-scoped CLI/Connect credentials & DNS access missing in sandbox; Docker Linux engine unavailable locally.
- **Legal & Play Release Inputs:** organization legal name, grievance email, lawyer-reviewed Privacy/Terms text, `1024x500` feature graphic, Android release keystore secrets, and 12 Play testers.
- **Cloudflare R2 & `sign-media`:** R2 deferred/disabled on account; media upload remains `BLOCKED`.

### CONTRACT CHANGES

- Added `apps/mobile/src/data/contract.ts` (`ReadHook<T>`, `WriteHook<TInput, TResult>`), `apps/mobile/src/data/hooks.ts` (`useToday(selectedDate)`, `useCenterScores(weekStartDate)`, `useSaveProfile`, `useSaveConsent`, `useSubmitGuardian`, `useSaveDailyCard`, `useDeleteAccount`), and additive SQL migrations `202612300001_consumer_writes.sql` and `202612300002_round2_reconciliation.sql`.
- `apps/admin/src/ui/adminData.ts` isolates preview data behind explicit `?test_only_preview=1` (disallowed when `VITE_SADHANA_ENV === 'live'`).

### REQUESTS

1. **`apps/mobile/src/data/hooks.ts`:** Update `useSaveDailyCard` to detect HTTP `409` via `(result.error as { context?: Response }).context?.status === 409` (and parse server conflict payload `{ server_version, server_entry, server_is_complete }`) so conflict UI renders reliably on real `save-entry` 409 responses.
2. **`apps/mobile/src/data/hooks.ts`:** Add Supabase-backed hooks for `useMyProgress`, `useCalendar`, `useAnnouncements` / `useAnnouncement` / `useAcknowledgePost` (using `sync_posts` + `updatesCache`), and `useLoginHistory` (`login_events`).
3. **`apps/admin/src/auth/client.ts` & `apps/admin/src/data/*`:** Add `getStaffSessionContext()`, `enrollStaffTotp()`, `signOutStaff()`, and live Supabase-backed hooks for `useDashboardSummary`, paginated devotees (`50/page`), devotee profile tabs + `log_profile_view`, `staff_actions`, `staff_bulk_invite`, `audit_log`, announcement CRUD/stats, and syllabus progress/items.
4. **`supabase/functions/sign-media`:** Implement `aal2` upload-link and 10-minute reader-scoped view-link function once Cloudflare R2 is enabled.
5. **Owner inputs:** Supply `docs/inputs/` official score chart, golden cards, and syllabus; legal entity name/grievance email/reviewed Privacy & Terms; Test Supabase deploy credentials; Android OAuth + Firebase `google-services.json` + service account; release keystore and Play Console testers.

### NEXT

1. Fix `useSaveDailyCard` HTTP 409 conflict parsing in `apps/mobile/src/data/hooks.ts`.
2. Wire remaining mobile read hooks (`useMyProgress`, `useCalendar`, `useAnnouncements`, `useLoginHistory`) and admin live Supabase hooks (`apps/admin/src/data/`).
3. Supply `docs/inputs/` and owner credentials, deploy Test migrations/functions, and run `docs/MANUAL_TESTS_B2.md`, `docs/MANUAL_TESTS_FCM.md`, physical iPhone A2HS check, and fresh-clone final audit `F`.

## IMPLEMENTATION SESSION — 2026-12-30

### DONE

- Verified the existing TypeScript contract repairs for `ReadStatus`, week-start handling, and `lockedReason`; no compiler errors remain.
- Updated `scripts/android-doctor.mjs` to discover the SDK from `apps/mobile/android/local.properties` and the standard Windows SDK location, and to detect `adb` from the discovered SDK even when it is not on `PATH`.
- Rebuilt the Test-only Android debug APK using the installed Gradle distribution with a workspace-local Gradle cache. The artifact is `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`, package `org.sadhana.app`, target SDK 37, APK v2 signature valid, SHA-256 `B1B0F312B8DEEA471934447D5397299A7CE0D088B1DD8B05D17F363A8A03BD35`.

### COMMANDS RUN

- `npm run verify` — PASS: lint, typecheck, `npm test` (27/27), database static check (26 public tables with RLS and explicit grants), database contracts (18/18), and both Vite builds. Vite still reports non-failing JavaScript chunks over 500 KB.
- `npm run test:e2e` — PASS (2/2).
- `npm run secret-scan` — PASS.
- `npm run android:doctor` — PASS: project files, SDK, Java and ADB detected from local configuration.
- `npm run android:apk` — PASS after setting `GRADLE_USER_HOME` to the workspace-local `.gradle-builder` cache; the initial run was blocked by access to the global Gradle cache.
- `npm audit --audit-level=high` — BLOCKED: npm registry DNS returned `ENOTFOUND registry.npmjs.org`; no vulnerability result is claimed.

### NOT DONE

- ADB daemon could not start (`could not read ok from ADB Server`), so the available `Sadhana_Test_Device` AVD was not used for installation or screen testing in this session.
- No hosted Test migration/function deployment or live database test was attempted. The Test host remains unavailable in this environment, and Live remains untouched.

### BLOCKED

- The Supabase password and access token pasted into chat are treated as compromised. They were not used. Rotate them and provide replacements through the approved secret manager/GitHub Secrets; do not paste replacements into chat.
- Official score chart, golden cards, Camp/Vani syllabus, Android OAuth/Firebase service credentials, verified SMTP domain, release keystore, Play Console inputs, and Test deployment access remain owner-supplied blockers.

### CONTRACT CHANGES

- `scripts/android-doctor.mjs` now honors `local.properties` and the standard Windows SDK path when `ANDROID_SDK_ROOT`/`ANDROID_HOME` are absent. It remains diagnostic-only and does not modify global environment settings.

### NEXT

1. Rotate the exposed Supabase credentials and configure replacement Test-only secrets outside chat.
2. Start/fix the host ADB daemon or provide a usable emulator/phone, then install and exercise the rebuilt APK.
3. Deploy the additive migrations to Supabase Test through the approved CI path and run real Postgres/RLS tests; never touch Live.
4. Supply official scoring/syllabus inputs and continue the remaining live mobile/admin hook work before the final audit.

## BUILDER DOCKER VERIFICATION — 2026-12-30

### RESULT

The local TEST_ONLY Supabase environment was verified end to end without touching Live
or R2. The default Supabase ports were already occupied by unrelated local projects, so
the Sadhana stack was isolated on ports 55331–55335. Existing unrelated containers were
left running and unchanged.

### DATABASE EVIDENCE

- `supabase db reset --local --yes` — PASS.
- Applied through `202612300003_fix_jsonb_object_count.sql`:
  `0001_extensions_and_private.sql`, `202612290001_foundation.sql` through
  `202612290010_notification_cron.sql`, `202612300001_consumer_writes.sql`,
  `202612300002_round2_reconciliation.sql`, and `202612300003_fix_jsonb_object_count.sql`.
- The initial authenticated integration check exposed two real local defects: the seed
  rows were being created by the Auth trigger before the seed insert, and PostgreSQL in
  the local image does not provide `jsonb_object_length(jsonb)`. The seed now uses an
  explicit conflict update, and migration `202612300003` uses `jsonb_object_keys`.
- After reset, active profile `TEST_ONLY Devotee` was active and assigned; pending,
  suspended, expired, under-18, in-charge and admin fixtures matched their intended
  states.
- Authenticated write path: `record_app_open`, `update_my_profile`, `record_consent`,
  and `save_sadhana_entry` passed. The save response was `state=saved`, `version=1`,
  `is_complete=true`, with score `{blocked:true, reason:official_score_chart_missing}`.

### VERIFICATION EVIDENCE

- `supabase test db` — PASS, 22/22 pgtap security tests.
- `npm run verify` — PASS: lint, typecheck, 27 unit/helper tests, 18/18 database
  contracts, static RLS check for 26 public tables, and both Vite builds.
- `npm run test:e2e` — PASS, 2/2.
- `npm run secret-scan` — PASS. Supabase CLI’s generated `supabase/.temp` runtime
  environment is ignored and is not application source or a deployable bundle.

### REMAINING BLOCKERS

- Official score chart, golden cards, and Camp/Vani syllabus are still absent; scoring
  must remain BLOCKED/TEST_ONLY and no golden-card completion may be claimed.
- Hosted Supabase Test deployment, OAuth/Firebase/SMTP/FCM credentials, Cloudflare/R2,
  release keystore, and real device/emulator verification still require owner access.
- The final APK remains the debug/Test artifact documented above; it is not a signed
  production release AAB.
- APK evidence: `C:\Users\avadu\Downloads\Sadhana-Test-Debug-20261230-010254.apk`,
  SHA-256 `AB7CBFBA55CD3D918A14BBA06BA30D00357957A63FC5B6B9A5E5B6DBC03A3C13`.
- Final local catalog: 14 migrations applied, 26 public tables, 0 public tables without
  RLS, and 9 TEST_ONLY profile fixtures.

## FINAL AUDIT / FIX / RETEST UPDATE — 2026-12-30 02:23 IST

The writable audit-and-fix stage was completed against the existing local Sadhana Docker
stack. The attached final audit prompt was fully read. Gravitas was consulted only as a
workflow reference for fresh evidence and explicit uncertainty; no unrelated code was
copied into Sadhana.

- Fixed GoTrue TEST_ONLY seed compatibility (`instance_id`, token strings and timestamps).
- Fixed recursive `staff_members` RLS with `private.is_staff_admin()` and added a contract test.
- Fixed the admin role callback so MFA staff context determines `admin` versus `in_charge`.
- Added live mobile `useMyProgress` and `useMyCalendar` RLS-backed reads.
- Added live admin summary/reference loading and Supabase-backed announcement creation/stats.
- Hardened push/reminder paging, transient retry, resumable runs and evidence counts.
- Wired Android `targetSdkVersion` to 36 and generated the final audit APK.

Fresh checks: `npm run verify` PASS (28 application/shared tests, 19 database contracts,
26-table RLS/grant check and both builds); `npm run test:e2e` PASS 2/2; secret scan PASS;
`npm audit --audit-level=high` PASS with 0 vulnerabilities. Local runtime login/save/
idempotency/conflict/RLS and account-state journeys passed. Emulator cold-start passed.

Final audit artifacts are under
`test-reports/full-review/2026-12-30-022317/` (`REPORT.md`, `BUGS.md`, `EVIDENCE.md`,
`RELEASE_MATRIX.md`). Final debug APK:
`C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk`, SHA-256
`82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56`, target SDK 36.

Release remains NO-GO: official score/golden/syllabus inputs, hosted Test reset/deploy,
native Google configuration, Firebase service credentials, physical-device FCM receipt,
release signing and owner policy/provider inputs remain blocked. Do not mark notifications
complete until an actual admin-sent notification is received on a physical Android phone.


---

## Peacock Dawn v4 — Alabaster White-Gold & Frosted Glassmorphism UI/UX Upgrade (Swarm Verification)

Verified across `@release-pwa`, `@mobile-ui`, and `@admin-ui` after the final refinements for alabaster white-gold surfaces, clean frosted glassmorphism, responsive layout fidelity, and mobile `/card` sticky-bar clearance.

### DONE

- **Release, Branding, Self-Hosted Typography & Icons (`@release-pwa`):**
  - Added `lucide-react@^1.96.0` (`ISC` license) to `apps/mobile/package.json` and `apps/admin/package.json`. Measured JS impact remains within budget (`168.85 kB` gzipped mobile, `161.57 kB` gzipped admin; `< 200 kB` target).
  - Self-hosted 5 `.woff2` subsets inside `apps/mobile/src/styles/fonts/` and `apps/admin/src/styles/fonts/` (`120,160 B` / `117.34 KB` per app, under `150 KB` budget): `noto-serif-devanagari-devanagari-400-normal.woff2` (`48.38 kB`), `source-serif-4-latin-600-normal.woff2` (`23.43 kB`), `source-sans-3-latin-600-normal.woff2` (`16.18 kB`), `source-sans-3-latin-400-normal.woff2` (`16.12 kB`), `source-sans-3-latin-700-normal.woff2` (`16.05 kB`).
  - Updated `apps/mobile/index.html`, `apps/admin/index.html`, `apps/mobile/public/manifest.webmanifest`, `apps/admin/public/manifest.webmanifest` (`#115E67` theme / `#FFFDF8` background), PWA SVG/PNG icons, Android splash/adaptive icons under `apps/mobile/android/app/src/main/res/`, and `apps/mobile/public/sw.js` (`sadhana-shell-v2`, conditional `skipWaiting()` only on `SKIP_WAITING`).
  - Updated `store/PLAY_LISTING.md`, `store/TESTER_INSTRUCTIONS.md`, `docs/GUIDE_DEVOTEE.md`, and `docs/GUIDE_INCHARGE.md`.

- **Mobile Devotee App (`@mobile-ui`, `apps/mobile/src/`):**
  - Applied Peacock Dawn v4 light-only Alabaster White-Gold & frosted glassmorphism across `styles/tokens.css`, `styles/mobile.css`, `ui/{theme.ts,StatePanel.tsx,AppShell.tsx,ConfirmDialog.tsx,BentoVisuals.tsx,InstallGuideCard.tsx}`, `screens/{HomeScreen.tsx,TodayScreen.tsx,ProgressScreen.tsx,CalendarScreen.tsx,CenterScoresScreen.tsx,SyllabusScreen.tsx,SettingsAndDeletionScreens.tsx,SignInScreen.tsx,GateScreens.tsx}`, and `App.tsx`.
  - Tokens: `#FFFFFF` -> `#FFFEFA` canvas, `--bg-surface-glass: rgba(255, 255, 255, 0.78)`, `--bg-surface-glass-strong: rgba(255, 255, 255, 0.90)`, `--glass-border: rgba(255, 255, 255, 0.92)`, `--glass-hairline-gold: rgba(212, 179, 98, 0.35)`, hero `#FFFDF6` -> `#FBF4DF`, gold buttons `#FDF9EC` -> `#F1DFAA` with `#2B2006` ink, `#115E67` peacock teal primary actions, `backdrop-filter: blur(18px) saturate(135%)` with `prefers-reduced-transparency: reduce` fallback.
  - Preserved all baseline `data-testid`s (dark-mode-only `theme-option-*` intentionally removed; `app-update-prompt`, `app-update-apply`, and `reminders-choice` preserved/verified), 5 read states, Today `saving | saved | queued | conflict | failed | locked-date` flows, explicit `BLOCKED / TEST_ONLY` scoring and native Android Google sign-in disclosures, `"filled X of Y"` labels, `>= 48px` touch targets, and zero direct Supabase calls in `screens/` or `ui/`.

- **Admin & In-Charge Console (`@admin-ui`, `apps/admin/src/`):**
  - Applied matching Alabaster White-Gold & frosted glassmorphism across `styles/tokens.css`, `styles/admin.css`, `ui/{ThemeToggle.tsx,StatePanel.tsx,ConfirmDialog.tsx,BlockedBanner.tsx,ScoreChart.tsx,CommandSearchModal.tsx,adminData.ts}`, `screens/{DashboardScreen.tsx,OverviewAndScoresScreens.tsx,DevoteesScreens.tsx,GovernanceScreens.tsx,UpdatesAndSyllabusScreens.tsx,AdminSignIn.tsx}`, and `App.tsx`.
  - Responsive `232px` sidebar / `72px` tablet rail / `< 900px` drawer, `< 640px` mobile card view for tables, `Ctrl+K` command search modal (`CommandSearchModal.tsx`), `ConfirmDialog` for destructive actions (delete post, suspend devotee, re-score), 0 direct Supabase calls in `screens/` (moved `publishAnnouncementRpc` to `ui/adminData.ts`), and 0 horizontal overflow across `360, 412, 768, 1024, 1440 px` and `200%` font size.

- **Protected Paths & Scope Check:**
  - Verified `@release-pwa`, `@mobile-ui`, and `@admin-ui` did not edit `supabase/`, `packages/shared/`, `routes/`, or `tests/`. Zero `prefers-color-scheme: dark`, zero `data-theme="dark"`, and zero `text-transform: uppercase` remain in app CSS/HTML.
  - Replaced stale pre-v4 captures in `docs/screens/` with `39` fresh v4 screenshots (`16` admin + `23` mobile).

### COMMANDS RUN

All 8 workspace verification commands ran sequentially after all final UI edits (`EXIT:0`):
- `npm run lint` — PASS (`EXIT:0`; `@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared`).
- `npm run typecheck` — PASS (`EXIT:0`; `@sadhana/admin`, `@sadhana/mobile`, `@sadhana/shared`).
- `npm test` — PASS (`EXIT:0`; `28` total tests: `packages/shared/test/*.test.mjs` `5/5`, `@sadhana/admin` `3/3` across 2 suites, `@sadhana/mobile` `8/8` across 6 suites, `@sadhana/shared` `12/12` across 5 suites).
- `npm run db:static-check` — PASS (`EXIT:0`; `database static check passed: 26 public tables, all have RLS and explicit grants`).
- `npm run test:db` — PASS (`EXIT:0`; `19/19` contract tests).
- `npm run test:e2e` — PASS (`EXIT:0`; `2/2` contract tests: auth gate order + web worker security headers).
- `npm run secret-scan` — PASS (`EXIT:0`; `secret scan passed`).
- `npm run build` — PASS (`EXIT:0`):
  - `@sadhana/admin`: `2324` modules, `dist/index.html` `1.08 kB │ gzip: 0.50 kB`, CSS `20.57 kB │ gzip: 4.63 kB`, JS `580.22 kB │ gzip: 161.57 kB` (Vite emits non-failing `>500 kB` raw chunk warning).
  - `@sadhana/mobile`: `2333` modules, `dist/index.html` `1.10 kB │ gzip: 0.49 kB`, CSS `21.42 kB │ gzip: 4.73 kB`, JS `601.44 kB │ gzip: 168.85 kB` (Vite emits non-failing `>500 kB` raw chunk warning).

Headless Chromium Playwright verification (against built/dev Vite servers after final UI edits):
- Admin (`verify_v4_admin.py`) — PASS: verified `vite preview` blocks `?test_only_preview=1` (`screen-admin-sign-in`), and `vite dev` `?test_only_preview=1` passes across `360, 412, 768, 1024, 1440 px` + `200%` font size, all 11 screens + Sign-In, all 5 read states (`loading`, `empty`, `error`, `offline`, `ready`), `Ctrl+K` modal + Escape, `ConfirmDialog` Escape/Cancel (delete post, suspend, re-score), Devotee Profile 6 tabs, `>= 48px` mobile targets, 0 horizontal overflow, 0 console/page errors. Captured `16` `v4-admin-*.png` screenshots in `docs/screens/`.
- Mobile (`verify_v4_mobile.py`, Supabase HTTP endpoints mocked via `page.route`) — PASS: verified all routes/gates (`sign-in`, `embedded-browser`, `privacy`, `terms`, `announcements`, `consent`, `profile`, `guardian`, `pending`, `blocked`, `reminders`, `home` across `360, 412, 768, 1024, 1440 px` + `200%` font size, `card` including `640x360` landscape and `saved` / live offline `queued` states, `progress`, `calendar` + day bottom sheet, `center-scores`, `syllabus`, `settings`, `settings/history`, `settings/permissions`, `delete-account`), `.sticky-save-bar` clearing `.floating-tab-bar` at `scrollY=0`, `>= 48px` touch targets, 0 horizontal overflow, 0 page errors. Captured `23` `v4-mobile-*.png` screenshots in `docs/screens/`.

### DEFECTS FOUND (FIXED & UNFIXED)

**Fixed during verification:**
1. Restored baseline `data-testid` attributes (`app-update-prompt`, `app-update-apply` in `apps/mobile/src/ui/AppShell.tsx`; `reminders-choice` in `apps/mobile/src/screens/GateScreens.tsx`).
2. Fixed 360px 2-column `.stepper` horizontal clipping/squishing in `apps/mobile/src/styles/mobile.css` via `@container (max-width: 240px)`.
3. Fixed `.admin-topbar` mobile sticky overlap below `900px` in `apps/admin/src/styles/admin.css` (`position: static` on `< 900px`).
4. Removed direct `getSupabaseClient` import from `apps/admin/src/screens/UpdatesAndSyllabusScreens.tsx` by moving `publishAnnouncementRpc` to `apps/admin/src/ui/adminData.ts`.
5. Fixed `/card` `.sticky-save-bar` initial-scroll overlap with `.floating-tab-bar` at `scrollY=0` on `360x800` in `apps/mobile/src/screens/TodayScreen.tsx` by keeping compact `scoring-blocked-banner` above `<form>` and placing the 5-tile `Score dimensions` preview below `<form>`.

**Unfixed / Open code notes:**
1. `apps/admin/src/ui/adminData.ts` contains live Supabase data/RPC helpers (`publishAnnouncementRpc`, live queries) that should be consolidated into `apps/admin/src/data/hooks.ts` / `dashboardHooks.ts`.
2. `apps/mobile/src/data/hooks.ts` (`useSaveDailyCard`) checks `error.message` for `'409'`/`'stale'` rather than `FunctionsHttpError` `context.status === 409`; `apps/admin/src/auth/client.ts` does not yet wrap `enrollStaffTotp()`.
3. `npm run build` still emits Vite's non-failing `>500 kB` raw chunk size warning on both bundles (gzipped totals `161.57 kB` admin / `168.85 kB` mobile are `< 200 KB`).

### NOT DONE

- Real-browser Playwright E2E against live Supabase (mobile Playwright run used mocked HTTP routes; admin multi-viewport Playwright run used `vite dev` `?test_only_preview=1` because `PROD` builds intentionally block `?test_only_preview=1`).
- Physical Android release APK/AAB & physical iPhone Safari PWA installation checks after the v4 UI refresh.
- Figma design-system sync / external UI audit skills (Figma plugin/MCP and optional external UI skills were not installed or available in this workspace environment).

### BLOCKED

- Official score chart, golden cards, and syllabus inputs (`docs/inputs/` remain `TEST_ONLY`).
- Hosted Test/Live Supabase credentials, Cloud/Admin TOTP enrollment & live staff preview credentials, native Android Google Sign-In client config, Firebase service credentials / physical-device FCM delivery (`docs/MANUAL_TESTS_FCM.md`), Cloudflare Worker live deployment + R2 media bucket, release keystore/signing, and owner legal/contact placeholders in `store/` / privacy & terms templates.

### CONTRACT CHANGES

- Light-only Peacock Dawn v4 Alabaster White-Gold UI (`data-theme` dark switcher and `theme-option-*` test IDs removed; app CSS targets light glassmorphism only).
- Added `lucide-react@^1.96.0` (`ISC`) to `apps/mobile/package.json` and `apps/admin/package.json`, and self-hosted `.woff2` font files in `apps/*/src/styles/fonts/`.
- Added `"filled X of Y"` summary disclosures next to averages, `ConfirmDialog` confirmations before destructive admin actions, `Ctrl+K` admin command search (`CommandSearchModal.tsx`), and calendar day bottom sheet on `/calendar`.

### REQUESTS

- Owner/Maintainer: supply official score chart, golden cards, syllabus inputs, hosted Supabase/Cloudflare/Firebase credentials, and Android signing config; review open `adminData.ts` -> `data/hooks.ts` consolidation and `useSaveDailyCard` HTTP 409 check.

### NEXT

1. Consolidate `apps/admin/src/ui/adminData.ts` helpers into `apps/admin/src/data/hooks.ts` / `dashboardHooks.ts`, and refine `useSaveDailyCard` 409 detection + `enrollStaffTotp()`.
2. Optionally add Rollup `manualChunks` splitting in `apps/*/vite.config.ts` to clear the non-failing Vite `>500 kB` raw chunk warning.
3. Re-run `docs/MANUAL_TESTS_B2.md` and `docs/MANUAL_TESTS_FCM.md` on physical Android and iOS Safari devices once hosted Test credentials and Firebase/Google configs are supplied.


---

## FINAL RELEASE CANDIDATE PREP — 2026-12-30 (`C:\dev\Sadhana`)

### DONE

- **Backend, Migrations & Security (`supabase/`, `scripts/`, `load/`, `tests/security/`):**
  - Left `0001`..`202612300004` untouched and added `supabase/migrations/202612300005_release_hardening.sql` (`app_config`, `get_app_runtime_config`, `admin_set_app_config`, `private.is_staff_aal2` + `complete_staff_totp_enrollment`, F-10 `announcements_enabled` + `update_my_notification_prefs`, F-06 `get_post_by_id` + `https://`-only `create_announcement`, F-08 `record_login_event` / `get_my_login_history`, F-09 live staff/admin RPCs, `cards.rule_version`, `score_rules_no_overlap`, rate limits, `pg_net` 5000ms cron timeout).
  - Split hosted idempotent `supabase/seed.sql` (zero users/passwords, zero bracket placeholders) from `supabase/tests/local_seed.sql`.
  - Updated Edge Functions (`_shared/cors.ts`, `_shared/pushRunner.ts`, `_shared/fcm.ts`, `_shared/errorReport.ts`, `save-entry`, `delete-account`, `send-push`, `send-reminders`) with strict `https://localhost` + `ALLOWED_WEB_ORIGINS` CORS, `app_config` switches, bounded concurrency (10), checkpointing/resume, `429`/`5xx` backoff, dead-token removal, and PII-scrubbing error reports.
  - Added `scripts/backup-db.mjs`, `scripts/restore-test-db.mjs`, `scripts/check-hosted-settings.mjs`, `supabase/tests/push-resume-4000.test.mjs`, `supabase/tests/release-hardening-contract.test.mjs`, and `tests/security/attack-suite.test.mjs`.
- **Mobile & Shared (`packages/shared/`, `apps/mobile/`):**
  - Replaced legacy native Google stub with `@capgo/capacitor-social-login@^9.0.3` (SHA-256 hex nonce), added `mapAuthError`, PKCE OAuth, Turnstile token passthrough, and button-gated `verifyTokenHash` (`/auth/confirm`, `/reset-password`).
  - Added `SadhanaSecureStoragePlugin.java` (`AndroidKeyStore` AES-256-GCM), `backup_rules.xml` / `data_extraction_rules.xml`, corruption recovery preserving the offline queue, `drainOfflineQueue` auto-drain with backoff/conflicts/`lockedReason`, startup cold-start push listeners, `sadhana_updates` channel + `ic_stat_sadhana.xml`, `proguard-rules.pro`, `android:usesCleartextTraffic="false"`, and release build guard (`RELEASE_BUILD_BLOCKED` when `google-services.json`/signing missing).
  - Added `apps/mobile/vercel.json`, bundle splitting (zero `>500 kB` warnings), `VITE_SADHANA_ENV=live` `TEST_ONLY` build guard, strict F-07 route guard, Light/Dark/System theme, `APP_VERSION` (`1.0.0`) + non-PII `supportCode`, PII-free `reportClientError`, and Phase 4 scope enforcement (Syllabus and media uploads hidden; `"Provisional scores: official chart pending"`).
- **Admin (`apps/admin/`):**
  - Implemented TOTP QR/secret enrollment UI (`AdminSignIn.tsx`), stripped `?test_only_preview=1` from production builds (`strip-test-only-preview`), wired all F-09 live RPCs (single/CSV bulk invite, approve/guardian/suspend/move/detail/inactive/scores/announcements/audit/re-score/runtime switches), added `apps/admin/vercel.json` + `<meta name="robots" content="noindex, nofollow" />`, bundle splitting, `VITE_SADHANA_ENV=live` guard, support-code lookup, and PII-free error listener.
- **QA, Workflows & Release Pack (`.github/workflows/`, `tests/e2e/`, `docs/FINAL_STATUS.md`, `release-pack/`):**
  - Updated `tests/e2e/web-security.test.mjs` for `apps/mobile/vercel.json`, `apps/admin/vercel.json`, and `apps/admin/index.html`.
  - Updated `.github/workflows/deploy-web.yml` (disabled Cloudflare deploy via `if: false`, restricted `workflow_dispatch` to `test`, added Vercel build verification) and added `.github/workflows/uptime.yml` (`0 */6 * * *`).
  - Updated `docs/FINAL_STATUS.md` and generated `release-pack/` (9 files; **CLIENT UAT: NOT READY**, **PRODUCTION: NOT READY**).

### COMMANDS RUN

All commands ran in `C:\dev\Sadhana`:
- `npm run verify`: EXIT 0 (`lint`, `typecheck`, `packages/shared` `.mjs` 5/5 + `.ts` 17/17, `apps/admin` 10/10, `apps/mobile` 20/20, `node scripts/check-database.mjs` 28 public tables, `npm run test:db` 24/24 incl. 4,000-token resume test, `apps/admin` max JS chunk `269.51 kB`, `apps/mobile` max JS chunk `232.83 kB` — zero `>500 kB` warnings).
- `npm run test:e2e`: EXIT 0 (`3/3` PASS).
- `node --test tests/security/*.test.mjs`: EXIT 0 (`7/7` PASS).
- `npm run secret-scan`: EXIT 0 (`secret scan passed`).
- `npm audit --audit-level=high`: EXIT 0 (`found 0 vulnerabilities`).
- `gitleaks git .`: EXIT 0 (`3 commits scanned`, `no leaks found`).
- `gitleaks detect --source . --no-git --redact -v`: exited 1 with 6 matches, confirmed via `git check-ignore` to be `VITE_SUPABASE_PUBLISHABLE_KEY` exclusively inside gitignored `.env.local`, `dist/`, and Android build/asset directories (zero tracked leaks).
- `npx cap sync android` (`apps/mobile`) & `.\gradlew.bat :app:assembleDebug --no-daemon`: PASS (`app-debug.apk` SHA-256 `BBBAC1DB9C57E7D3D869590CA210E86F0609F914AEDDE8FB4DF4C58D10BE025F`); `.\gradlew.bat :app:assembleRelease --no-daemon` failed closed as expected (`RELEASE_BUILD_BLOCKED`).
- GitHub Actions CI on `release/final` (`ad854e2`): `CI` PASS ([run 52701765622](https://github.com/Sidd2721/Sa/actions/runs/52701765622)) and `Security and dependency checks` PASS ([run 52701765656](https://github.com/Sidd2721/Sa/actions/runs/52701765656)).
- Live Vercel production deployments (`https://sadhana-mobile.vercel.app` and `https://sadhana-admin-delta.vercel.app`): deployed with SSO protection disabled; `/`, `/privacy`, `/terms`, `/delete-account-request`, `/auth/confirm`, `/sw.js`, and `/overview` all returned HTTP `200` with verified security/cache headers (`X-Frame-Options: DENY`, CSP, HSTS, `no-cache` on `/sw.js`, `X-Robots-Tag: noindex, nofollow` on admin).

### NOT DONE

- Hosted TEST migration push, Edge Function deployment, Vault cron verification, `scripts/first-admin.mjs` live run, and `scripts/check-hosted-settings.mjs` live check.
- Live Google sign-in, admin TOTP sign-in, and iPhone Safari PWA checks on the deployed Vercel URLs (`https://sadhana-mobile.vercel.app` and `https://sadhana-admin-delta.vercel.app`).
- Local Docker `supabase db reset --local` and live restore drill (`dockerDesktopLinuxEngine` not running).
- Signed release APK/AAB build and real-device acceptance checklist (`1–20` in `release-pack/CLIENT_SIGNOFF_SHEET.md`).

### BLOCKED

- **Phase 1 / 1B:** Rotated DB password + IPv4 Session pooler `--db-url`, rotated `SUPABASE_ACCESS_TOKEN`, and `MY VALUES` client inputs.
- **Phase 2 / 5 / 8:** Google Cloud Android/Web OAuth client config, verified sending domain for Resend SMTP (or keeping public sign-up disabled), `google-services.json`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and offline backup of `C:\dev\Sadhana-keys\sadhana-release.jks`.
- **Production:** Official score chart + golden cards + Camp/Vani syllabus in `docs/inputs/`, lawyer-reviewed Privacy/Terms, `APPROVE LIVE`, LIVE Supabase Pro project, higher `versionCode` APK.

### CONTRACT CHANGES

- Added `202612300005_release_hardening.sql` RPCs (`get_app_runtime_config`, `admin_set_app_config`, `complete_staff_totp_enrollment`, `get_post_by_id`, `record_login_event`, `get_my_login_history`, `update_my_notification_prefs`, `get_staff_devotees`, `get_staff_devotee_detail`, `get_staff_audit_log`, `get_staff_inactive_devotees`, `get_staff_announcements`, `staff_delete_announcement`, `staff_reactivate`, `admin_create_center_or_batch`, `preview_rescore`, `apply_rescore`, `rollback_rescore`) and `cards.rule_version`.
- `@sadhana/shared`: added `ConsentKind` `'announcements'`, `PUBLIC_MOBILE_ROUTES`, `isPublicMobileRoute`, `isSignedInEscapeRoute`, `compareAppVersions`, `isVersionUpdateRequired`, `formatSupportCode`, and PII-free `reportClientError` / `scrubErrorPayload`.
- Mobile & Admin web deploys migrated from Cloudflare Workers (`deploy-web.yml` disabled) to Vercel (`apps/mobile/vercel.json`, `apps/admin/vercel.json`).

### NEXT

1. Complete Owner Actions in `release-pack/README.md` (rotate Supabase DB password/PAT, supply IPv4 Session pooler string, `MY VALUES`, `google-services.json`, FCM SA JSON, Google OAuth clients, Resend domain).
2. Run Phase 1 hosted TEST dry-run & push, deploy Edge Functions, run `scripts/check-hosted-settings.mjs`, and deploy both apps to Vercel.
3. Build signed release APK/AAB (`1.0.0` / `1`), register release SHA-1, and execute `release-pack/CLIENT_SIGNOFF_SHEET.md` tests `1–20`.

---

## MAIN BRANCH FINAL RECONCILIATION — 2026-12-30 13:00 IST

### DONE

- Detected and reconciled the newly advanced remote `release/final` tip through `6b1d638` into the local `main` merge in progress, including workflow hardening, error redaction, hosted-settings preflight, release-pack documents, offline/Android regressions, and the latest contract tests.
- Retained the AGENTS.md-required Cloudflare deployment workflow in `main`; the Vercel files and historical release ledger remain available as provenance, but no new hosted deployment is claimed by this session.
- Post-merge verification passed on this exact tree: core verify, E2E, all seven security tests, secret scan, and high-severity npm audit. The previous verified code/APK evidence remains above; this section is the authoritative continuation record.

### COMMANDS RUN

- `git fetch origin`, `git ls-remote --heads origin`, and ancestry checks — detected the new `release/final` tip; merge is being reconciled before the next push.
- Targeted conflict resolution kept the holder-owned Cloudflare deployment path, added safe `SUPABASE_TEST_URL` / `SUPABASE_TEST_PUBLISHABLE_KEY` fallbacks, and retained the newer release-candidate handoff ledger.
- `npm run verify` — PASS: lint/typecheck, 5 root, 10 admin, 20 mobile, 17 shared tests, 28-table RLS/grant check, 24 database tests, and both builds.
- `npm run test:e2e` — PASS, 3 tests; `node --test tests/security/*.test.mjs` — PASS, 7 tests; `npm run secret-scan` — PASS; `npm audit --audit-level=high` — PASS, 0 vulnerabilities.

### NOT DONE

- Push the resulting merge commit and re-check that every remote branch tip is contained in GitHub `main`.

### BLOCKED

- Hosted Test deployment, physical-device FCM receipt, official scoring inputs, production signing, and owner-only provider/legal values remain blocked exactly as listed above.

### CONTRACT CHANGES

- Added release-candidate error reporting/scrubbing, hosted-settings checks, release-pack sign-off and ownership documents, Android/workflow hardening, and additional security/offline regression coverage from the newly advanced release branch.

### NEXT

1. Finish the post-merge verification gates.
2. Commit and push the reconciled merge under the GitHub holder identity.
3. Verify the final remote SHA, GitHub author/committer mapping, and all branch-tip ancestry twice.

---

## FINAL PUSH VERIFICATION — 2026-12-30 13:04 IST

### DONE

- Final pushed `main` head before this documentation closeout: `a82f94db6bf5fdc7545915e76eb56df07b9b5229`, authored and committed as `Av27 (Avadut)` and linked by GitHub to `Sidd2721`.
- Direct remote check: local and `refs/heads/main` matched exactly; worktree was clean.
- Remote branch containment check: `release/final`, all four published Dependabot branches, and `main` were each reachable from `main` at verification time.
- Independent GitHub API check: head/tree complete and untruncated; required monorepo, Android, Supabase, handoff, release-pack, and audit paths present. Recent API history shows holder-authored merge/fix commits and correctly attributed Dependabot bot commits.

### NOT DONE / BLOCKED

- Hosted Test deployment, real Supabase synthetic-account integration, physical Android FCM delivery, official scoring inputs, signed release artifact, and production approval remain owner-only blockers. No completion claim is made for those items.

## INDEPENDENT GITHUB / VERCEL VERIFICATION — 2026-12-30

This verification supersedes any earlier handoff claim that was not reproducible from
the current workspace.

### GITHUB

- `C:\Users\avadu\OneDrive\Desktop\Sadhana` is not a standalone Git repository;
  `git rev-parse --show-toplevel` resolves to `C:\Users\avadu\OneDrive\Desktop`.
- The parent Desktop repository has no configured remote in this workspace.
- The current parent HEAD is `babefdfa` on `main`, but it is an unrelated Desktop
  repository and must not be treated as a Sadhana commit.
- Sadhana appears as one untracked directory entry in the parent worktree alongside
  unrelated Desktop changes. No Sadhana commit or GitHub push can be verified from this
  checkout.
- No commit or push was attempted because doing so would mix Sadhana with unrelated
  Desktop files and no GitHub repository URL/remote was provided.

### VERCEL

- Vercel project `sadhana-mobile`: production deployment `Ready`, public URL
  `https://sadhana-mobile.vercel.app`, root `apps/mobile`, build command `npm run build`.
- Vercel project `sadhana-admin`: production deployment `Ready`, public URL
  `https://sadhana-admin-delta.vercel.app`, root `apps/admin`, build command `npm run build`.
- Both projects report no configured repository link. Therefore the deployed artifacts
  cannot be proven to originate from a GitHub commit.
- Public route checks passed for mobile `/`, `/privacy`, `/terms`,
  `/delete-account-request`, `/auth/confirm`, `/sw.js`, and admin `/` and `/overview`.
  Each returned HTTP 200 with CSP, HSTS and `X-Frame-Options: DENY`; admin also returned
  `X-Robots-Tag: noindex, nofollow`.
- Public bundles reference the Mumbai Test Supabase project and no longer contain the
  old `NATIVE_GOOGLE_NOT_CONFIGURED` marker.
- Public static deployment is working; authenticated application behavior remains
  blocked because the hosted Test schema/functions still return HTTP 404.

### BLOCKED OWNER ACTIONS

1. Provide the intended GitHub repository URL and authorize the Sadhana repository
   push, or initialize a standalone Git repository for this directory.
2. Link both Vercel projects to that GitHub repository/branch and configure the protected
   Test environment variables.
3. Trigger a GitHub/Vercel deployment from the committed Sadhana SHA, then verify the
   deployment metadata contains that SHA.

## HOSTED ADMIN LOGIN CHECK — 2026-12-30

- The exact hosted Vercel login `radha_govinda@test.invalid` with the TEST_ONLY password
  returned Supabase Auth `invalid_credentials` (HTTP 400).
- The Vercel admin project contains only `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SADHANA_ENV`; no service/admin credential is
  configured.
- This confirms the TEST_ONLY local seed account is not a hosted Auth account. Changing
  the client login form cannot fix it, and a preview/demo bypass is forbidden.
- Required hosted fix: deploy the Test migrations/functions, create a confirmed Test
  Auth user through the protected first-admin flow, assign the admin role, enroll that
  user’s TOTP factor, then test the credentials on the Vercel admin URL.

## CLOUDFLARE CUSTOMER-EXPERIENCE FIX — 2026-12-30

### DONE

- Fixed the Cloudflare Worker cache policy so `/`, `/index.html`, and `/sw.js` are
  never cached, hashed `/assets/*` remain immutable, and error responses are not
  cached. This prevents customers from being stuck on an old broken SPA shell.
- Expanded the Worker CSP to match the web authentication contract: Supabase HTTPS and
  WSS, Google OAuth, Google-hosted images/fonts, and Turnstile are allowed without
  weakening frame, base, or form restrictions.
- Added an explicit `APP_KIND` Worker variable. The admin Worker now sends
  `X-Robots-Tag: noindex, nofollow`, matching the Vercel admin deployment.
- Restricted SPA fallback to GET/HEAD requests so API-like non-GET requests are not
  accidentally rewritten to `index.html`.
- Reworked `.github/workflows/deploy-web.yml`: pull requests verify source/build
  contracts only; manual Test/Live deploys require Cloudflare credentials and the
  correct Supabase host; preview deploys use a real isolated Worker deployment and
  fail if Cloudflare does not return a reachable workers.dev URL. The previous
  `versions upload` step, which did not publish a reachable preview, is gone.
- Added `tests/e2e/cloudflare-worker.test.mjs` regression coverage.

### COMMANDS RUN

- `npm run build` — PASS for mobile and admin web bundles.
- `npm test` — PASS: root/shared/admin/mobile suites, 52 tests total in this run.
- `npm run typecheck` — PASS for all workspaces.
- `npm run test:e2e` — PASS: 6 tests, including 3 Cloudflare regression tests.
- `npm exec tsc -- --noEmit workers/sadhana-web-worker.ts --lib ES2022,DOM --target ES2022 --module ESNext --skipLibCheck` — PASS.
- `npx wrangler deploy --dry-run --config workers/wrangler.mobile.toml` — BLOCKED
  locally because this environment could not resolve `registry.npmjs.org`; no
  Cloudflare deployment or R2 mutation was attempted.

### NOT DONE

- A real Cloudflare Test Worker deployment and public smoke test have not been run in
  this session. The repository workflow is ready for the owner’s authorized GitHub
  environment, but deployment cannot be claimed from local source tests.

### BLOCKED

- The Cloudflare workflow needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
  in the protected GitHub `test` environment. It also needs the client-safe Test
  Supabase URL/publishable key. These values must not be committed or printed.
- R2 remains unchanged and deferred as requested.

### CONTRACT CHANGES

- `workers/sadhana-web-worker.ts` now owns Cloudflare cache headers and the shared
  web CSP; `workers/wrangler.*.toml` supplies `APP_KIND` and enables workers.dev for
  explicitly requested previews.
- Pull requests no longer publish Cloudflare workers or claim preview URLs. Only a
  manual workflow dispatch deploys Test/Live; Live still requires the explicit
  `confirm_live` input and protected environment approval.

### NEXT

1. Commit these changes on the standalone Sadhana Git repository and push only after
   the correct GitHub remote/authorization is confirmed.
2. Run `Verify and deploy web apps` with `target=test` and `preview=true`.
3. Open both returned preview URLs and check `/`, a deep route, `/sw.js`, Google
   redirect start, and Supabase realtime connection before any Live approval.

## GOOGLE OAUTH CALLBACK VERIFICATION — 2026-12-30

### DONE

- Read-only HTTP probe of
  `https://bejrmaqxujrtezgezqiw.supabase.co/auth/v1/callback` returned HTTP `303`.
  This is the expected callback redirect response for a direct request without an
  OAuth authorization code and state; it proves the endpoint is reachable, not that
  a real user has completed Google sign-in.
- Owner-provided Supabase Google provider screenshot shows the exact callback URL,
  a Web client ID, a configured but masked OAuth client secret, nonce checks enabled,
  and “Allow users without an email” disabled.
- Admin web Google sign-in is implemented through Supabase browser OAuth and does not
  require a Google client secret or a browser `VITE_GOOGLE_WEB_CLIENT_ID`. Native
  Android Google sign-in still uses the public Web client ID in the Android build.

### NOT RUN / BLOCKED

- A real Google account round trip remains NOT RUN because hosted Test migrations,
  staff role data, and a confirmed test account are not available in this workspace.
  The callback probe must not be described as a successful account login.
- The owner must add the deployed app callback URLs to Supabase Auth URL Configuration:
  `https://sadhana-mobile.vercel.app/auth/callback` and
  `https://sadhana-admin-delta.vercel.app/auth/callback`. Add any Cloudflare preview
  callback URL only after the workflow returns its real workers.dev hostname.

## DEPLOYMENT VERIFICATION — 2026-12-30

### DONE

- GitHub `origin/main` matches pushed SHA `19ee18419ebfbe5e623bbfbca6c933e546d4fc78`.
- GitHub CI and Security/dependency checks passed for that SHA.
- Vercel mobile production deployment is Ready and aliased to
  `https://sadhana-mobile.vercel.app`. The served bundle contains the public Google
  Web client ID and Turnstile site key; no OAuth or Turnstile secret is in the bundle.
- Vercel admin production is Ready at `https://sadhana-admin-delta.vercel.app`; public
  smoke checks returned HTTP 200 for `/` and `/overview`, with CSP, HSTS, DENY frame
  protection, and `noindex, nofollow`. The served bundle contains the admin Google
  sign-in button.
- The Cloudflare workflow's verify job passed on SHA `19ee184`. The deploy job reached
  Cloudflare but failed at `workers/scripts/*/assets-upload-session` with `No access
  to the specified resource`.
- The screenshot showing Google APIs traffic/errors as “No data” is informational and
  is not a sign-in failure. Supabase Google OAuth does not require enabling unrelated
  APIs; OAuth consent, a Web OAuth client, the Supabase callback, and test users are
  the relevant setup.

### BLOCKED OWNER ACTIONS

- Replace the GitHub Test `CLOUDFLARE_API_TOKEN` with an account-scoped token that has
  `Workers Scripts: Write`/`Workers Scripts: Edit` or `Workers Admin`. The current
  token authenticates but lacks permission to upload Worker static assets. Then rerun
  workflow run `52714031371` or dispatch `Verify and deploy web apps` with `target=test`
  and `preview=true`.
- A Google login started from `http://localhost:5173` returns to localhost by design.
  Keep the local Vite server running for local testing, or start from the Vercel URL
  to return to Vercel. The Vercel bundle uses `window.location.origin`; it does not
  hard-code localhost for browser redirects.
- Rotate the Google OAuth client secret, Cloudflare API token, and Turnstile secret
  because they were pasted into chat. Do not put any of these secrets in Vercel,
  GitHub client variables, the APK, or the repository.

### FINISHER HANDOFF

1. Rotate the exposed provider secrets and replace only the new Cloudflare deployment
   token in GitHub Test secrets.
2. Rerun the Cloudflare Test workflow and verify both returned Worker URLs, `/`, a
   deep route, `/sw.js`, and security headers.
3. In Google Auth Platform, finish the Get started flow, add the real tester email,
   and register the Supabase callback URI. Verify a real Google account on the Vercel
   mobile and admin URLs; admin still requires TOTP and active staff role.
4. Keep R2 unchanged until the owner separately approves R2 setup and supplies rotated
   R2 credentials.


---

## WAVE 3 AUTH, CARD-RELOAD, CLOUDFLARE & WORKFLOW VERIFICATION — 2026-12-30

### DONE

- **Mobile Auth, PKCE Callback, Embedded Browser & Card Reload (`packages/shared/`, `apps/mobile/`):**
  - Updated `startWebGoogleOAuth` (`apps/mobile/src/auth/client.ts`) to send `scopes: 'openid email profile'` and `queryParams: { prompt: 'select_account' }` while keeping native `@capgo/capacitor-social-login` SHA-256 hex digest nonce unchanged.
  - Exported `completeWebOAuthCallback(urlSearch, urlHash)` (`resolveOAuthCallback` alias) handling `?error` / `?error_description` / `#error_description`, existing sessions, and `?code=` exchange without duplicate calls.
  - Fixed `isEmbeddedBrowser` (`packages/shared/src/auth.ts`) to allow iPhone Safari / iOS Chrome while blocking Android WebView and iOS WKWebView/in-app browsers.
  - Fixed `useSaveProfile` / `useSaveConsent` offline state (`'failed'`, not `'queued'`), added `TodayData` server-card hydration (`saved`, `entry`, `isComplete`, `clientVersion`), hydrated `TodayScreen` on reload when no local queued draft exists, enforced `firstGate` offline when `sessionWasPreviouslyEstablished`, added password Show/Hide toggles (`SignInScreen`, `ResetPasswordScreen`), and added 1-click **"Sign out & try another account"** on uninvited `PendingScreen`.
- **Admin Google PKCE Auth, Staff Guard & 50-Row Pagination (`apps/admin/`):**
  - Enabled `flowType: 'pkce'`, `scopes: 'openid email profile'`, `prompt: 'select_account'` (without raw `nonce`) in `beginStaffGoogleSignIn()`.
  - Enforced `checkStaffEligibility()` (`staff_members` + active `profiles.status` + `access_until`) BEFORE `totp_required` so non-staff / uninvited / inactive Google users immediately hit `forbidden` with **"Sign out & switch Google account"**.
  - Handled `/auth/callback` and `onAuthStateChange` in `apps/admin/src/App.tsx`, added password Show/Hide toggle in `AdminSignIn.tsx`, and updated initial `get_staff_devotees` load in `adminData.ts` from `p_limit: 200` to `p_limit: 50`.
- **Cloudflare Runtime 1101 Fix & GitHub Workflows (`workers/`, `tests/e2e/`, `.github/workflows/`):**
  - Added failing `binding = "ASSETS"` assertion in `tests/e2e/cloudflare-worker.test.mjs` first, confirmed failure, then added `binding = "ASSETS"` under `[assets]` in both `workers/wrangler.mobile.toml` and `workers/wrangler.admin.toml`.
  - Removed `environment: ${{ inputs.target }}` from `.github/workflows/deploy-web.yml` (confirmed `deploy-test.yml` and `android.yml` already had no `environment:` keys) so GitHub Free private repo runs use repo-level secrets without 0s environment errors.

### COMMANDS RUN

All commands ran in `C:\dev\Sadhana`:
- `npm run verify`: EXIT 0 (`lint`, `typecheck`, `packages/shared/test/*.test.mjs` 5/5, `@sadhana/admin` 17/17, `@sadhana/mobile` 23/23, `@sadhana/shared` 17/17, `node scripts/check-database.mjs` 28 public tables, `npm run test:db` 24/24, `@sadhana/admin` max JS chunk `232.82 kB`, `@sadhana/mobile` max JS chunk `232.83 kB` — zero `>500 kB` warnings).
- `npm run test:e2e`: EXIT 0 (`6/6` PASS).
- `node --test tests/security/*.test.mjs`: EXIT 0 (`7/7` PASS).
- `npm run secret-scan`: EXIT 0 (`secret scan passed`).
- `npm audit --audit-level=high`: EXIT 0 (`found 0 vulnerabilities`).

### NOT RUN / BLOCKED

- Hosted Supabase TEST migration push, real Google OAuth login round trip, live admin TOTP sign-in, live Cloudflare Worker deploy/smoke test, physical-device FCM receipt, `docs/inputs/` official score chart/syllabus, and signed release APK/AAB (`google-services.json` pending).

### CONTRACT CHANGES

- `apps/mobile/src/data/hooks.ts`: `TodayData` now exposes `saved`, `entry`, `isComplete`, and `clientVersion`; `useSaveProfile` and `useSaveConsent` return `state: 'failed'` when offline.
- `workers/wrangler.mobile.toml` & `workers/wrangler.admin.toml`: `[assets]` explicitly sets `binding = "ASSETS"`.
- `.github/workflows/deploy-web.yml`: removed `environment: ${{ inputs.target }}` on `deploy` job.

### NEXT

1. Run GitHub Actions `Deploy Supabase Test` and `Verify and deploy web apps` (`target=test`, `preview=true`) with rotated repo-level secrets.
2. Verify live Google OAuth round trip on both web URLs, admin TOTP enrollment, and mobile card reload against hosted TEST.
3. Supply `google-services.json` + official `docs/inputs/` before Phase 8 release APK and Production sign-off.


---

## UAT CUTS, STEP 1/2 HARDENING & QA REGISTER — 2026-12-30

### DONE

- **UAT Scope Cuts (`DEFERRED TO PRODUCTION`):**
  - Cloudflare Workers web deployment disabled in `.github/workflows/deploy-web.yml` (`if: false` on `deploy`); Vercel is the sole UAT web host.
  - Mobile `SignInScreen` defaults to Google-first UAT mode (`Continue with Google` hero CTA; email sign-in/sign-up/reset & Turnstile hidden unless `VITE_EMAIL_AUTH_ENABLED === 'true'`).
  - Android `buildTypes.release` sets `minifyEnabled false` (R8/ProGuard deferred to Production; Play AAB, k6 load test, live backup/restore drill, `localhost` OAuth, Syllabus, and media upload remain `DEFERRED TO PRODUCTION`).
- **Backend & Org Management (`supabase/`, `.github/workflows/`):**
  - Added `supabase/migrations/202612300006_admin_rename_org.sql` (`admin_rename_center`, `admin_rename_batch`, `admin` + `aal2` gated, audited) and updated `supabase/seed.sql` center/batch names to `TEST*`.
  - Updated `.github/workflows/deploy-test.yml` to pass `--db-url "$SUPABASE_TEST_POOLER_URL"` (IPv4 Session pooler), set `ALLOWED_WEB_ORIGINS`, and align all 4 Edge Functions with ES256 `--no-verify-jwt` + in-function `auth.getUser()` / `x-cron-secret`.
  - Fixed `supabase/functions/delete-account/index.ts` via `_shared/reauth.ts` (`evaluateGoogleReauthToken`) so fresh Google OAuth reauth works cleanly when `reauthToken === currentBearerToken`.
- **Admin, Mobile & QA Hardening:**
  - Wired `adminRenameCenterRpc` / `adminRenameBatchRpc` + admin-only rename panel in `GovernanceScreens.tsx`, expanded `formatStaffError` to all backend error codes, fixed `AccessScreen` / `SettingsSupportScreen` server queries past 50 rows, and fixed `360px`/`200%` CSS wrapping.
  - Fixed `useSession` `SIGNED_IN` profile/consent refresh (`handleSessionAuthEvent`), `TodayScreen` `?date=` sync, `PublicDeleteInfoScreen` signed-in link, `DeleteAccountScreen` UAT Google default + callback handling, `gateSubmitting` double-tap locks, `mobile.css` `.badge--warning` & `.password-row` wrap, and `SignInScreen` plain-English error mapping.
  - Added `test-reports/` to `.gitignore` and compiled full inventory in `docs/QA_REGISTER.md`.

### COMMANDS RUN

All commands ran in `C:\dev\Sadhana`:
- `npm run verify`: EXIT 0 (`lint`, `typecheck`, `packages/shared/test/*.test.mjs` 5/5, `@sadhana/admin` 23/23, `@sadhana/mobile` 29/29, `@sadhana/shared` 17/17, `node scripts/check-database.mjs` 28 public tables, `npm run test:db` 29/29, `@sadhana/admin` max JS chunk `232.82 kB`, `@sadhana/mobile` max JS chunk `232.83 kB` — zero `>500 kB` warnings).
- `npm run test:e2e`: EXIT 0 (`6/6` PASS).
- `node --test tests/security/*.test.mjs`: EXIT 0 (`8/8` PASS).
- `npm run secret-scan`: EXIT 0 (`secret scan passed`).
- `npm audit --audit-level=high`: EXIT 0 (`found 0 vulnerabilities`).

### BLOCKED / MISSING OWNER SECRETS

- `SUPABASE_TEST_POOLER_URL` and `CRON_SHARED_SECRET` missing in GitHub Secrets (`gh secret list -R Sidd2721/Sa`).
- `apps/mobile/android/app/google-services.json` and `FIREBASE_SERVICE_ACCOUNT_JSON` missing (plus `VITE_GOOGLE_WEB_CLIENT_ID` missing from local `apps/mobile/.env.local`).
- Official `docs/inputs/` score chart, golden cards, and syllabus deferred for Production.
- Live Vercel redeploys (`C:\dev\Sadhana`): `sadhana-mobile` -> `https://sadhana-mobile.vercel.app` (`dpl_Brpy3TRzBjsXtBJSavKSKAbjP6nF`, `READY`), `sadhana-admin` -> `https://sadhana-admin-delta.vercel.app` (`dpl_3RFKkEuJmHq2PQrUpPNF1amh2JQy`, `READY`). Confirmed `VITE_SUPABASE_URL` targets `bejrmaqxujrtezgezqiw.supabase.co` and `VITE_GOOGLE_WEB_CLIENT_ID` is populated in mobile Vercel env.
- Live HTTP + Playwright (`13` checks across `360x800` light/dark/200% & `1280x800`, screenshots saved to `test-reports/qa/`): HTTP `200`, strict CSP/HSTS/`DENY` (`X-Robots-Tag: noindex, nofollow` on admin, `no-cache` on `/sw.js`), 0 console/page errors, 0 horizontal overflow, and mobile `/sign-in` renders Google-first CTA with email sign-up/reset hidden.
- Hosted TEST `save-entry` `OPTIONS`/`POST` probe returned HTTP `404` (`Requested function was not found`); `adb devices` showed 0 physical devices (`Sadhana_Test_Device` AVD available).
- GitHub Actions on `615e551`: `CI` (`https://github.com/Sidd2721/Sa/actions/runs/52739730406`) & `Security` (`https://github.com/Sidd2721/Sa/actions/runs/52739730361`) both `success`.
- Added `scripts/qa-hosted-verify.mjs` (Playwright harness with optional env-driven TEST session injection and `finally` user cleanup; ran 13 public checks cleanly to `test-reports/qa/`), `scripts/qa-hosted-permissions.mjs` (hosted TEST permission harness; `Security Attack 9` PASS -> `9/9` security tests), and `release-pack/PHONE_UAT_CHECKLIST.md` (Android 1–22 + iOS 1–3).
- Normalized `docs/QA_REGISTER.md` to strictly single-value statuses: `98` rows total (`71` PASS, `0` FAIL, `13` NOT TESTED, `14` DEFERRED TO PRODUCTION); `Sadhana_Test_Device` AVD uses `google_apis` android-35 with `PlayStore.enabled=no` and `adb devices` = 0.
- Signed UAT release APK built (`release-pack/sadhana-uat-v1.0.0.apk`, `6,043,729` bytes, gitignored, SHA-256 `A8F2CF9CD0A9809FD132B904546C086C5093D569326B9894D6FD775DBC0FF68D`, `apksigner` v2 verified, `debuggable=false`, targets `bejrmaqxujrtezgezqiw.supabase.co`) and `scripts/secret-scan.mjs` updated (`Security Attack 10` PASS -> `10/10` security tests).
- `docs/QA_REGISTER.md` updated to `100` rows (`73` PASS, `0` FAIL, `13` NOT TESTED, `14` DEFERRED TO PRODUCTION). Remaining hosted blockers: `SUPABASE_TEST_POOLER_URL`, `CRON_SHARED_SECRET`, and `FIREBASE_SERVICE_ACCOUNT_JSON`.


---

## VERSION 1 SIMPLIFIED BUILD (`1.0.1` / `versionCode 2`) — 2026-12-30

### DONE

- **Backend (`supabase/migrations/202612300007_v1_must_change_password.sql`, `supabase/functions/create-account/`, `scripts/bulk-create-accounts.mjs`, `.github/workflows/deploy-test.yml`):**
  - Added `profiles.must_change_password boolean not null default false` and `public.complete_required_password_change()` (`SECURITY DEFINER`, `SET search_path = ''`, caller-only update + audit log).
  - Added staff-only `create-account` Edge Function (`verify_jwt = false` in `config.toml`, verified inside via `auth.getUser()` + `current_staff_context()` `aal2`, strict CORS, 16-char CSPRNG temp password returned once for `create` and `reset_password`, `in_charge` scoped to `devotee` in own center) and `scripts/bulk-create-accounts.mjs` (TEST-only guard, writes temp passwords only to gitignored `test-reports/bulk-temp-passwords.csv`).
- **Mobile (`apps/mobile/`, `packages/shared/`):**
  - Simplified `SignInScreen.tsx` to Email + Password only in v1 (`resolveSignInScreenState`), added forced `'change-password'` gate in `firstGate` (`packages/shared/src/auth.ts`) + `ChangePasswordScreen` (`GateScreens.tsx`) + `useCompletePasswordChange` (`hooks.ts`), hid Google/signup/reset/Turnstile/syllabus routes in `App.tsx`, and set `DeleteAccountScreen` to password reauth only.
  - Installed `@capacitor/local-notifications@^9.0.1`, implemented `localReminders.ts` (19:00, 21:00, 22:30 IST x 30 days on Android, cancelled on today's card completion), disabled active FCM registration in `pushRegistration.ts`, and bumped to `APP_VERSION = '1.0.1'` / `APP_ANDROID_CODE = 2` (`versionCode 2`, `versionName "1.0.1"`).
- **Admin (`apps/admin/src/`):**
  - Simplified `AdminSignIn.tsx` to Password + TOTP in v1, hid `scoring`, `audit`, CSV bulk invite, and scheduled/ack UI, wired `Create devotee account` (`temp-password-once`), `Reset temporary password` (`profile-temp-password-once`), and `Who filled today` (`who-filled-today-section`).
- **APK, Vercel, Release Pack & Docs:**
  - Built and verified signed v1 release APK `release-pack/sadhana-v1.0.1-code2.apk` (`6,069,258` bytes, gitignored, `apksigner` v2 verified, `versionCode='2'`, `versionName='1.0.1'`, `debuggable=false`, targets `bejrmaqxujrtezgezqiw.supabase.co`, SHA-256 `F87D9EDF40E9CF01AAF0538F90BEBEE413ED2C3A06214D52AD63E5C317D4439C`).
  - Redeployed `sadhana-mobile` (`dpl_GsxrQqNTrG1vwaKn8AxuzQ34AuLF`) and `sadhana-admin` (`dpl_FiFgR8M3SFyzCRCQUj5UoSGMDWoQ`) and verified live HTTP `200` + v1 auth UI via Playwright (`360x800`, 0 errors, 0 overflow).
  - Updated `release-pack/{GUIDE_DEVOTEE.md,GUIDE_INCHARGE.md,KNOWN_LIMITS.md,PHONE_UAT_CHECKLIST.md,README.md}` and `docs/FINAL_STATUS.md`.

### COMMANDS RUN

All commands ran in `C:\dev\Sadhana`:
- `npm run verify`: EXIT 0 (`lint`, `typecheck`, `packages/shared` `.mjs` 5/5 + `.ts` 18/18, `apps/admin` 25/25, `apps/mobile` 33/33, `db:static-check` 28 public tables, `npm run test:db` 33/33, `@sadhana/admin` max JS chunk `218.68 kB`, `@sadhana/mobile` max JS chunk `218.68 kB` — zero `>500 kB` warnings).
- `npm run test:e2e`: EXIT 0 (`6/6` PASS).
- `node --test tests/security/*.test.mjs`: EXIT 0 (`11/11` PASS).
- `npm run secret-scan`: EXIT 0 (`secret scan passed`).
- `npm audit --audit-level=high`: EXIT 0 (`found 0 vulnerabilities`).
- `npm run build:phone --workspace apps/mobile`, `npx cap sync android`, `.\gradlew.bat :app:assembleRelease --no-daemon`, `apksigner verify --print-certs --verbose`, `aapt2 dump badging`: EXIT 0 (`sadhana-v1.0.1-code2.apk`, SHA-256 `F87D9EDF40E9CF01AAF0538F90BEBEE413ED2C3A06214D52AD63E5C317D4439C`).
- Live Vercel v1 Playwright & HTTP check: `https://sadhana-mobile.vercel.app` & `https://sadhana-admin-delta.vercel.app` HTTP `200`, 0 errors, 0 horizontal overflow.

### BLOCKED (HOSTED TEST DEPLOY)

1. `.env.supabase.local` is missing (`SUPABASE_TEST_POOLER_URL` not set locally or in GitHub Secrets).
2. `supabase login` (`supabase projects list`) is currently authenticated to `Axis-Prod` (`bgkxfrbbbdxoedsfqcyz`) and `Axis` (`siutlouqtpzppavyvqoj`), not `bejrmaqxujrtezgezqiw`.


---

## CURRENT TEST RECONCILIATION — 2026-12-30 19:01 IST

### DONE

- Work remained in `C:\dev\Sadhana` on `release/final`; Supabase Live was not changed.
- The Test deployment workflow accepts either `SUPABASE_TEST_POOLER_URL` or the
  Test database password. When the pooler URL is absent it links the fixed Test
  ref with `supabase link --project-ref ... --password ...` and uses `--linked`.
  The pooler URL is optional and is never a frontend key.
- Hosted migration reconciliation passed: SQL Editor showed all 18 local migration
  versions and names.
- Hosted seed verification passed: `centers=2`, `batches=3`, `channels=6`,
  `TEST_ONLY score rules=3`, `legal v1 rows=2`, and `app_config keys=7`.
  `supabase/seed.sql` contains no users or passwords.
- Current non-secret HTTP smoke passed: both Vercel apps returned HTTP 200 for `/`,
  `/sign-in`, `/privacy`, and `/terms`, with CSP, HSTS and `X-Frame-Options: DENY`.
  Test `save-entry` returned `OPTIONS=204` for the mobile origin and unauthenticated
  `POST=401`.
- Current recursive public-bundle scan found no actual private credential value
  patterns (`sb_secret_...`, service-role JWT, PEM private key, or cron-secret value)
  in either Vercel bundle. Configuration-name strings alone were not treated as
  credentials.
- `apps/mobile/android/app/google-services.json` matches Firebase project
  `sadhana-test-42c57` and package `org.sadhana.app`; it has one Firebase API-key
  entry and no Android OAuth client/certificate hash. That is acceptable for v1
  because Google login and FCM registration are hidden/disabled, but it is not
  evidence for a future native Google/FCM release.

### COMMANDS RUN

- `npm run verify` — PASS with workspace write permission: lint, typecheck, unit
  suites (`5 + 25 + 33 + 18`), database static check (`28` public tables), database
  contracts (`33/33`) and admin/mobile Vite builds.
- `npm run test:e2e` — PASS (`6/6`).
- `node --test tests/security/*.test.mjs` — PASS (`11/11`).
- `npm run secret-scan` — PASS.
- `npm audit --audit-level=high` — PASS (`found 0 vulnerabilities`).
- `node scripts/qa-hosted-verify.mjs` — NOT RUN successfully in the current shell:
  the script's optional Python Playwright runner reported `No installed Python`.
  The direct Node HTTP smoke above passed; the earlier recorded hosted Playwright
  run remains `13/13` in this handoff.

### NOT DONE

- Two owner-selected admin accounts with verified TOTP are not both proven. One
  prepared admin still reported `TOTP verified: NO`; no second admin identity was
  invented.
- The real manual create-devotee/login/password-change/consent/profile/save-card/
  admin-card loop and physical-phone checks remain owner actions.
- The named `Sadhana_Test_Device` AVD exists, but the current shell could not start
  the ADB daemon (`could not read ok from ADB Server`); APK installation/launch is
  therefore NOT VERIFIED here.
- The existing `release-pack/sadhana-v1.0.1-code2.apk` is validly signed under the
  APK Signature Scheme v2 (one signer), with package `org.sadhana.app`,
  `versionCode=2`, `versionName=1.0.1`, and `targetSdkVersion=36`. A fresh
  reproducible release-signing build still needs `ANDROID_KEYSTORE_PATH`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.

### BLOCKED

- The Vault query returned no rows for `sadhana_functions_base_url` or
  `sadhana_cron_shared_secret`. Scheduled server push/reminders therefore remain
  unverified. `CRON_SHARED_SECRET` protects those server-to-server calls and must
  not be bypassed; it is not needed by the v1 frontend or email/password card loop,
  which uses local Android reminders and has FCM registration disabled.
- The Edge Function secret value is intentionally unretrievable, so equality with
  a Vault secret cannot be claimed without the owner entering the same value in both
  places. No secret value was printed or committed.
- Official score chart, golden cards and syllabus inputs remain missing; production
  scoring cannot be claimed from TEST_ONLY rules.

### CONTRACT CHANGES

- No application contract changed in this verification entry. The linked-password
  Test deployment fallback remains the approved key-minimizing method.

### NEXT

1. Run `scripts/first-admin.mjs` twice with two owner-selected emails/passwords
   supplied only through local environment variables. For each account, open
   `https://sadhana-admin-delta.vercel.app`, sign in, choose **Set up MFA/TOTP**,
   scan the QR in an authenticator, enter the six-digit code and submit.
2. If scheduled notifications are required, enter one newly generated random value
   into Test Edge Function secret `CRON_SHARED_SECRET` and Vault
   `sadhana_cron_shared_secret`, and set the non-secret Vault URL
   `sadhana_functions_base_url` to the Test project URL. Otherwise leave this
   production-deferred for v1.
3. Use the admin UI to create one Test devotee and complete the manual v1 loop;
   keep the temporary password out of chat.
4. Provide the four Android signing inputs outside the repository for a fresh
   signed release APK/AAB.


---

## CURRENT AUTH SCOPE & CONCURRENT VERSION BUMP — 2026-12-30 19:45 IST

- Commit `5a6b685` now contains the other agent's Google-auth change: Google sign-in
  is enabled by default and mobile `/auth/callback` is public. The modified mobile
  suite (`33/33`) and admin suite (`25/25`) pass, but those tests now expect Google
  enabled by default.
- This differs from the earlier approved v1 scope in this handoff, which kept
  Google sign-in and FCM registration hidden/disabled until release prerequisites
  were complete. The owner/other agent must resolve that scope before a new UAT
  deployment; this session did not alter or redeploy it.
- Read-only Vercel environment listings show no `VITE_GOOGLE_AUTH_ENABLED` or
  `VITE_ENABLE_GOOGLE_AUTH` override on either production UAT project. Deploying
  commit `5a6b685` as-is would enable Google by default.
- The current worktree additionally has uncommitted edits in
  `apps/mobile/android/app/build.gradle`, `apps/mobile/android/app/capacitor.build.gradle`,
  `apps/mobile/android/capacitor.settings.gradle`, and `apps/mobile/src/config.ts`.
  The substantive version bump is `APP_VERSION=1.0.2` / `APP_ANDROID_CODE=3` and
  Android `versionCode=3` / `versionName=1.0.2`; these edits were not created or
  committed by this session.
- Against the current worktree, `npm run verify` passed: lint/typecheck, unit
  suites (`5 + 25 + 33 + 18`), database static check (`28` public tables), DB
  contracts (`33/33`) and both builds. This is evidence of build integrity, not
  evidence that the v1 auth-scope decision is correct.


---

## CURRENT AUTHORITATIVE STATE AFTER `6f14ca6` — 2026-12-30 19:44 IST

- The branch is clean and matches `origin/release/final` at commit `6f14ca6`:
  `feat(auth,apk): enable Google OAuth on mobile/admin web & release APK v1.0.2
  (code 3)`. This is now the current repository state; earlier handoff paragraphs
  describing Google as hidden are historical and must not be used as current UAT
  evidence.
- The signed artifact is now `release-pack/sadhana-v1.0.2-code3.apk`, SHA-256
  `3D3F90428020BADBE7AFC45AB20505DBEBB7FA846C9418D061C07498EAA4038B`.
  Direct verification passed: APK Signature Scheme v2, one signer, package
  `org.sadhana.app`, `versionCode=3`, `versionName=1.0.2`, `minSdk=26`, and
  `targetSdkVersion=36`.
- Current public Vercel bundle scan (recursive JS assets) found Google UI and the
  mobile OAuth callback in both `https://sadhana-mobile.vercel.app` and
  `https://sadhana-admin-delta.vercel.app`; both roots returned HTTP `200`. This
  proves the Google-enabled code is deployed, not that a real Google account round
  trip has succeeded.
- Test `save-entry` remained healthy after the deployment: allowed preflight
  returned `204` and unauthenticated POST returned `401`.
- Remaining proof gaps are unchanged: TOTP enrollment for the prepared admin,
  second-admin creation, real devotee/admin card loop, Android/iPhone physical
  acceptance, and scheduled push/reminders. Production remains NO-GO pending
  official score inputs and explicit Live approval.
- Commit `b0ea90a` now contains the guarded Test-only Cloudflare deployment change
  in `.github/workflows/deploy-web.yml` and the matching worker HTTP smoke-test
  contract. The current E2E suite passes `6/6`; this session did not dispatch or
  deploy that workflow.
