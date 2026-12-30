# Sadhana

Sadhana is an Android-first consumer application and staff dashboard for daily
sadhana cards. Devotees record sleep, wake, chanting, reading, hearing, morning
program, sloka, day rest, and seva. Server-side rules calculate the Soul, Body,
Seva, Reading, and Hearing dimensions. In-charges are limited to their center;
administrators can manage the organization.

This repository is the monorepo for the consumer app, admin dashboard, shared
TypeScript logic, Supabase database, Edge Functions, Android project, workers,
tests, and release documentation.

## Release status

The local engineering and security gates pass, but this is not a production-ready
release yet.

Verified locally:

- Strict TypeScript lint/typecheck, workspace tests, database contract tests,
  E2E contract tests, security attack tests, and production web builds pass.
- Every checked public database table has RLS enabled and explicit grants.
- Android SDK, Java, ADB, Capacitor sync, and the Test debug APK build pass.
- The repository contains no tracked secrets according to the project secret scan.

Still blocked:

- The official score chart, golden cards, and Camp/Vani syllabus are missing.
- Hosted Supabase Test migrations and Edge Function deployment require the
  owner-controlled Test credentials and a reviewed dry-run.
- Google OAuth, Firebase service credentials, SMTP, release signing, and legal
  content require owner configuration.
- Push notifications are not complete until delivery is confirmed on a real
  Android phone in foreground, background, and closed-app states.

See [docs/HANDOFF.md](docs/HANDOFF.md) for the chronological evidence ledger and
[release-pack/README.md](release-pack/README.md) for the release-candidate handover
pack. The authoritative scoring status is
[docs/inputs/README.md](docs/inputs/README.md).

## Repository layout

```text
apps/mobile/       Consumer React + TypeScript + Vite + Capacitor app
apps/admin/        React + TypeScript + Vite staff/admin dashboard
packages/shared/   Shared validation, India-time helpers, scoring, auth, and errors
supabase/          Ordered SQL migrations, seed, Edge Functions, and DB tests
workers/           Cloudflare Worker configurations and web worker source
scripts/           Android, database, hosted-settings, scan, and release tooling
tests/             End-to-end and security tests
docs/              Blueprint, handoff, permissions, inputs, and manual test docs
release-pack/      UAT checklist, guides, ownership, rollback, and release matrix
store/             Store listing and tester materials
```

## Architecture

The consumer and admin web applications share one Supabase Test project during
development. The mobile app is also packaged as a Capacitor Android application.

```text
Consumer web / Android app ──┐
                             ├── Supabase Auth + Postgres + Edge Functions
Admin dashboard ─────────────┘                 │
                                              ├── server-side scoring
                                              ├── RLS and staff AAL2 checks
                                              ├── offline-safe card writes
                                              └── Firebase FCM delivery
Cloudflare Workers host the web entry points; R2 is reserved for approved media.
```

The repository also contains Vercel configuration and release-candidate
verification artifacts. Those files do not replace the required hosted Test
approval or the Cloudflare deployment workflow defined by the project rules.

## Security invariants

These rules are part of the product contract and must remain true in local,
Test, and production environments:

1. RLS is enabled on every public table and grants are explicit and least
   privilege.
2. Clients cannot write scores, roles, status, center, batch, or `joined_on`.
3. The server decides the India date and calculates scores from dated batch
   rules; clients never submit a score directly.
4. Staff access requires a verified staff session with TOTP/AAL2 in the database.
5. Consumer device tokens are registered through protected server paths, removed
   on logout, and invalid tokens are removed by push workers.
6. Firebase service credentials, Supabase service credentials, signing keys, and
   Cloudflare tokens are backend/CI-only and never belong in client bundles.
7. Push payloads contain no personal names or scores and respect notification
   consent and deduplication.
8. Sentry/error reporting must scrub PII, credentials, JWTs, phone numbers, and
   UUIDs before transmission.
9. `TEST_ONLY` rules and fixtures are allowed only for local deterministic tests;
   production scoring must fail closed while official inputs are missing.

The complete role/table matrix is in [docs/PERMISSIONS.md](docs/PERMISSIONS.md).

## Database and server functions

Migrations are ordered under `supabase/migrations/`. The current chain includes
the foundation, hardening, staff actions, updates, reminder hardening, account
linking/activity, account deletion, operations, notifications, cron, consumer
writes, reconciliation, final audit fixes, and release hardening migrations.

Important Edge Functions:

- `save-entry` authenticates the devotee, validates the card, chooses the rule
  by batch/date, scores server-side, upserts idempotently, and preserves
  revision/conflict information.
- `delete-account` performs the protected account deletion workflow and audit.
- `send-push` sends authorized announcements with center/batch targeting,
  consent checks, deduplication, bounded concurrency, retries, and invalid-token
  cleanup.
- `send-reminders` handles the 7:00 PM, 9:00 PM, and 10:30 PM IST slots, skips
  completed daily cards, and requires the cron shared secret.

The hosted seed is intentionally free of known-password users and remains
`TEST_ONLY` until official inputs and owner values are supplied. Synthetic local
fixtures belong in `supabase/tests/local_seed.sql`.

Before touching hosted Test, inspect the plan without applying it:

```powershell
supabase db push --dry-run --include-all
```

Never reset hosted Test or Live. Never edit an applied migration; add a forward
migration instead.

## Prerequisites

- Node.js 20 or newer and npm.
- Android SDK, Java, ADB, and a compatible Gradle wrapper for Android builds.
- Supabase CLI for hosted Test operations.
- Docker only when running a local Supabase database reset.
- Cloudflare Wrangler only for an approved web deployment.
- A physical Android device for final FCM and release acceptance.

Install workspace dependencies:

```powershell
npm ci
```

Keep local values in ignored `.env` files or approved CI secrets. Start from the
examples in the repository and never paste a secret into source, documentation,
logs, or a commit.

## Development commands

Run the consumer or admin web app:

```powershell
npm run dev:mobile
npm run dev:admin
```

Run the required local verification gates:

```powershell
npm run lint
npm run typecheck
npm test
npm run db:static-check
npm run test:db
npm run test:e2e
node --test tests/security/*.test.mjs
npm run secret-scan
npm audit --audit-level=high
npm run build
```

The combined application/database gate is:

```powershell
npm run verify
```

`npm run verify` does not deploy anything and does not require Live access.

## Android Test build

The Android application ID is `org.sadhana.app`, with minimum SDK 26 and target
SDK 36. The Test build is deliberately pointed at the approved Test Supabase
host and refuses an incompatible environment.

Check the toolchain and build the web assets:

```powershell
npm run android:doctor
npm run android:build:test
```

Synchronize Capacitor and produce a debug APK:

```powershell
npm run android:apk
```

The APK is written to:

```text
apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

Install it only on an authorized Test device. A release APK/AAB requires the
owner-controlled release keystore, `google-services.json`, Google OAuth release
fingerprints, and CI signing secrets. Do not commit any of those files.

## Authentication and sessions

The consumer app supports email/password and Google Sign-In. Android uses the
Capacitor SocialLogin bridge with a nonce digest; web uses the Supabase OAuth
flow. Native sessions use Android Keystore-backed secure storage, are excluded
from Android backup, and distinguish local sign-out from all-device sign-out.

The dashboard is separate from the consumer app. It has no public sign-up,
requires staff role authorization and TOTP/AAL2, and enforces a 30-minute idle
timeout. The first-admin workflow is documented in
[scripts/first-admin.mjs](scripts/first-admin.mjs) and
[release-pack/ADMIN_TOTP_GUIDE.md](release-pack/ADMIN_TOTP_GUIDE.md).

## Offline behavior

Daily card writes are queued by user ID when offline. The queue:

- clearly says the card is saved on this phone and not yet sent;
- retries with bounded backoff when connectivity returns;
- retains failed/conflicting entries instead of silently deleting them;
- preserves both local and server versions on a conflict; and
- warns before a sign-out that would affect unsent local work.

Offline is never treated as signed out. Test the queue with two users on one
device before any owner acceptance run.

## Notifications

FCM infrastructure is present in the Android client and Supabase functions.
It requests Android notification permission, registers and refreshes device
tokens, unregisters on logout, supports foreground/background tap routing, and
uses backend-only Firebase credentials.

Admin announcements support organization-wide, center, and batch audiences;
in-charges are limited to their own center. Scheduled reminders use the three
IST slots above and skip completed daily cards. Actual delivery is still a
release gate: use a physical Android debug APK and record foreground,
background, closed-app, and tap behavior in
[release-pack/CLIENT_SIGNOFF_SHEET.md](release-pack/CLIENT_SIGNOFF_SHEET.md).

## CI and deployment

GitHub Actions workflows are under `.github/workflows/`:

- `ci.yml` runs the project verification suite on pushes and pull requests.
- `security.yml` runs secret/dependency checks.
- `android.yml` builds the Test Android artifact and requires signing secrets
  only for the release path.
- `deploy-test.yml` performs the guarded Supabase Test migration/function path.
- `deploy-web.yml` validates the Test host and deploys the mobile/admin workers
  through Wrangler when the required Cloudflare and Supabase secrets are present.
- `uptime.yml` performs non-destructive web/Test health checks when configured.

Required CI values are names only, never committed values. Examples include
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_ACCESS_TOKEN`, `SUPABASE_TEST_DB_PASSWORD`, `CRON_SHARED_SECRET`,
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
`FIREBASE_SERVICE_ACCOUNT_JSON`, `GOOGLE_SERVICES_JSON_BASE64`, and Android
signing values. Configure them in GitHub Environments/Secrets and keep Test and
Live completely separate.

## Release gates and owner actions

Do not call the project production-ready until all of these have evidence:

1. Official scoring chart, golden cards, and syllabus are added and all golden
   cards match exactly.
2. Hosted Test migration dry-run is reviewed, migrations/functions are applied
   to Test, and RLS/security advisor checks pass against hosted data.
3. Synthetic consumer/admin cross-center integration passes on the shared Test
   project.
4. Google Sign-In, email verification/reset, dashboard TOTP, deep links, and
   minimum-version behavior pass on their target devices.
5. FCM is actually received on a physical Android phone in all required app
   states, with no duplicate or unauthorized notification.
6. A signed APK/AAB is verified with `apksigner`, uses the release fingerprints,
   and has no Test/localhost endpoints.
7. The client signs off the 20-item physical-device checklist and explicitly
   authorizes production.

Current verdicts and owner values are tracked in
[release-pack/README.md](release-pack/README.md). Do not use the local debug APK
as a production release.

## Git history

The project is delivered from `main`. Merged release and dependency branch tips
were deleted after verification; their commits remain in `main` history. The
Dependabot source commits retain their truthful `dependabot[bot]` attribution,
while project merge, fix, documentation, and release commits are attributed to
the GitHub holder. This preserves an auditable history without rewriting
third-party authors.

## Further documentation

- [AGENTS.md](AGENTS.md) — non-negotiable project rules and session checklist
- [docs/BLUEPRINT.md](docs/BLUEPRINT.md) — product and technical blueprint
- [docs/CORRECTIONS.md](docs/CORRECTIONS.md) — corrections that override the blueprint
- [docs/HANDOFF.md](docs/HANDOFF.md) — ongoing evidence and owner handoff
- [docs/PERMISSIONS.md](docs/PERMISSIONS.md) — role/table operation matrix
- [docs/MANUAL_TESTS_FCM.md](docs/MANUAL_TESTS_FCM.md) — physical notification tests
- [release-pack/CLIENT_SIGNOFF_SHEET.md](release-pack/CLIENT_SIGNOFF_SHEET.md) — final device sign-off
