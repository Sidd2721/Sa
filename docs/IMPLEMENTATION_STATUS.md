# Implementation Status Ledger

Last updated: 2026-12-30

## Current session

Session: consumer write-path implementation  
Owner: Builder agent  
Environment: Test-only; Live and R2 untouched

### Completed in this session

- Added additive migration `supabase/migrations/202612300001_consumer_writes.sql`.
- Added caller-bound `update_my_profile()` RPC with name/date/phone-consent validation.
- Added caller-bound `submit_guardian_request()` RPC for under-18 users. Guardian
  confirmation remains staff-only through the existing staff function.
- Added real mobile hooks for profile, consent, guardian request and daily-card save.
- Added `record_app_open()` invocation after a valid Supabase session is loaded.
- Connected the consent/profile/guardian/reminder screens to the new hooks.
- Connected Today’s online save path to the `save-entry` Edge Function. Offline drafts
  remain user-keyed and are removed only after a confirmed server response.
- Added two database contract tests for the new consumer write RPCs.

### Verification

- `npm run typecheck` — PASS.
- `npm test` — PASS: shared, mobile, admin and shared helper suites.
- `npm run test:db` — PASS: 18 database contract tests.
- `npm run db:static-check` — PASS: 26 public tables have RLS and explicit grants.
- `npm run build` — PASS: admin and mobile Vite builds. Vite reports a non-failing
  bundle-size warning (>500 KB) that remains a performance follow-up.
- `npm run test:e2e` — PASS: 2 contract tests.
- `npm run secret-scan` — PASS.
- `npm run verify` — PASS: complete lint, typecheck, unit, database, static-check and
  production-build pipeline. Current database-contract count is 18; Vite reports only
  a non-failing bundle-size warning.
- `npm run android:apk` — PASS after the final reminder-gate change; package
  `org.sadhana.app`, target SDK 37, v2 signature valid, SHA-256
  `AB7CBFBA55CD3D918A14BBA06BA30D00357957A63FC5B6B9A5E5B6DBC03A3C13`.
- Final APK copied to `C:\Users\avadu\Downloads\Sadhana-Test-Debug-20261230-010254.apk`.
- `supabase db reset --local --yes` — PASS against the isolated Docker Supabase stack;
  migrations through `202612300003_fix_jsonb_object_count.sql` applied and TEST_ONLY
  seed loaded.
- Authenticated local write-path check — PASS for `record_app_open`, profile update,
  reminders consent, and `save_sadhana_entry` returning `state=saved`, `version=1`,
  `is_complete=true`. Score output remains explicitly `blocked` because the official
  score chart is not present.
- Local seed verification — PASS for active, pending, suspended, expired, under-18,
  in-charge and admin fixtures. The seed now updates rows created by the Auth trigger;
  it no longer leaves every fixture at the default pending state.
- Docker scope — Sadhana’s local stack uses ports 55331–55335 and was not allowed to
  stop or modify the unrelated Supabase stacks already running on the default ports.
- Final local catalog — 14 migrations applied, 26 public tables, 0 public tables
  without RLS, and 9 TEST_ONLY profile fixtures.
- Hosted Test deployment — NOT RUN; Auth is reachable, but hosted schema/functions return
  404 and protected deployment credentials are absent.

### Still blocked

- Official scoring chart, golden cards and syllabus inputs.
- Supabase Test migration deployment and live RLS/permission tests.
- Native Android Google OAuth client registration and provider callback verification.
- SMTP, Firebase/FCM, hosted cron/Vault, Cloudflare deployment and R2.
- Real Google account/device/iPhone UI verification. Emulator install and cold launch now
  pass, but provider identity exchange remains NOT RUN.
- Full admin live data hooks and all 30 final acceptance rows.

### Local Docker evidence

- Docker Engine — reachable with elevated local permission; Sadhana Postgres, Auth,
  REST, Storage, Realtime, Edge Runtime, Studio, Kong and Inbucket containers were
  running during verification.
- `supabase test db` — PASS, 22/22 pgtap tests.
- `npm run verify` — PASS, including 18/18 database contract tests and both web builds.
- `npm run test:e2e` — PASS, 2/2.
- `npm run secret-scan` — PASS after excluding only Supabase CLI’s generated
  `supabase/.temp` runtime credentials; source and built assets remain scanned.

### Google and hosted Test execution

- Android Google sign-in is no longer a source placeholder: it uses
  `@capgo/capacitor-social-login` Credential Manager, passes a per-attempt nonce to
  Supabase `signInWithIdToken`, and stores the Supabase Auth session through the Android
  Keystore-backed `SadhanaSecureStoragePlugin`.
- Regression coverage: `apps/mobile/src/auth/client.test.ts`, 10/10 mobile tests pass.
- Hosted Test Auth is reachable and reports Google enabled, but hosted REST `centers`,
  migration metadata, and `save-entry` all return 404. This is a deployment blocker,
  not a client-code success claim.
- Final APK currently at
  `C:\Users\avadu\OneDrive\Desktop\Sadhana\apps\mobile\android\app\build\outputs\apk\debug\app-debug.apk`,
  SHA-256 `18314E5AF07FED2163971231C52895DA1B52B9BB944F2A4AF910D44EB986B723`.
- Emulator install/cold launch passed; real Google account, Chrome redirect callback,
  and iPhone PWA checks remain NOT RUN.

## Final audit / fix / retest — 2026-12-30 02:23 IST

- Local stack evidence: 26 public tables, 2 centers, 3 batches, 9 TEST_ONLY profiles,
  4 staff fixtures, 3 TEST_ONLY score rules and no public table with RLS disabled.
- Fixed the GoTrue seed fields and `staff_members` RLS recursion found during runtime
  testing. Added regression coverage in `supabase/tests/final-audit-contract.test.mjs`.
- Mobile progress/calendar now read server card history through user-scoped RLS.
- Admin staff context now preserves the database role after MFA; live summary/reference
  and announcement publish/stats paths are connected, while unsupported admin paths stay
  visibly blocked.
- Push/reminder workers now page recipients, retry transient failures, resume incomplete
  runs and deduplicate successful delivery evidence.
- Final local checks: `npm run verify` PASS (28 application/shared tests, 19 database
  contracts), E2E 2/2 PASS, secret scan PASS, npm audit 0 vulnerabilities.
- Final APK: `C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk`, target SDK 36,
  SHA-256 `82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56`.

### Remaining blockers

Official score chart, golden cards, syllabus, hosted Test deployment/reset, native Google
OAuth client registration/provider callback verification, Firebase service-account configuration, physical FCM delivery, SMTP, release signing,
and the full 30-row release acceptance remain owner or environment gated. Scoring remains
BLOCKED/TEST_ONLY. Notifications remain NOT COMPLETE until physical-device receipt is
confirmed.
