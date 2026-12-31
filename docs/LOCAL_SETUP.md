# Local Setup & Developer Runbook

This guide explains how to clone, configure, run, test, and build **Sadhana** locally on Windows, macOS, or Linux.

---

## 1. Prerequisites

| Tool | Required For | Version |
|---|---|---|
| **Node.js & npm** | All workspaces (`mobile`, `admin`, `shared`), tests, scripts | Node `20+` (tested on `20`–`26`), npm `10+` |
| **Git** | Source checkout and `/version.json` commit metadata | Any modern version |
| **Supabase CLI** *(optional for web dev)* | Local Postgres stack, migrations, Edge Functions | Latest (`npx supabase --version`) |
| **Docker Desktop** *(optional)* | Running a full local Supabase Postgres instance (`supabase start`) | Latest |
| **Java 17/21 + Android SDK (API 36)** *(Android only)* | Building debug or signed release APKs (`org.sadhana.app`) | JDK 17/21, Android `targetSdk 36` |

---

## 2. Clone & Install Dependencies

```powershell
git clone https://github.com/Sidd2721/Sa.git
cd Sa
npm ci
```

---

## 3. Choose Your Backend Mode

You can run the web apps locally against either:
- **Mode A (Fastest):** the shared **Hosted TEST** backend (`https://bejrmaqxujrtezgezqiw.supabase.co`), or
- **Mode B (Offline / Isolated):** a **Local Supabase Docker** instance (`http://127.0.0.1:55331`, ports configured in [`supabase/config.toml`](../supabase/config.toml)).

### Mode A: Connect Local Web Apps to Hosted TEST

Create `apps/mobile/.env.local` and `apps/admin/.env.local` (both are gitignored):

```ini
# apps/mobile/.env.local
VITE_SADHANA_ENV=test
VITE_SUPABASE_URL=https://bejrmaqxujrtezgezqiw.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<hosted-test-publishable-key>
VITE_GOOGLE_AUTH_ENABLED=false
```

```ini
# apps/admin/.env.local
VITE_SADHANA_ENV=test
VITE_SUPABASE_URL=https://bejrmaqxujrtezgezqiw.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<hosted-test-publishable-key>
VITE_ENABLE_GOOGLE_AUTH=false
```

> [!IMPORTANT]
> Never put `SUPABASE_SECRET_KEY`, `service_role` keys, or database passwords in `apps/*/.env.local` or any `VITE_*` variable.

### Mode B: Full Local Supabase Stack (Docker)

1. Start Docker Desktop, then start Supabase:
   ```powershell
   npx supabase start
   ```
   Ports from `supabase/config.toml`:
   - API: `http://127.0.0.1:55331`
   - Postgres: `127.0.0.1:55332`
   - Studio: `http://127.0.0.1:55333`
   - Local Mailpit/Inbucket: `http://127.0.0.1:55334`
2. Apply all `27` migrations and the idempotent seed (`centers`, `10` official batches per center, `official_v1` scoring rules from `2026-12-28`, legal docs, `app_config`):
   ```powershell
   npx supabase db reset --local --yes
   ```
3. Serve Edge Functions locally:
   ```powershell
   npx supabase functions serve --no-verify-jwt
   ```
4. Point `apps/mobile/.env.local` and `apps/admin/.env.local` at `VITE_SUPABASE_URL=http://127.0.0.1:55331` and the local `anon`/publishable key printed by `npx supabase status`.
5. Create your first local admin (with TOTP) using [`scripts/first-admin.mjs`](../scripts/first-admin.mjs), then create devotee accounts from **Admin Dashboard -> Accounts -> Create account**.

---

## 4. Run the Web Apps Locally

Open two terminals from the repository root:

```powershell
# Terminal 1: Devotee App (Vite default port 5173)
npm run dev:mobile

# Terminal 2: Admin Dashboard (Vite port 5174)
npm run dev:admin
```

- **Devotee App:** `http://localhost:5173`
  - Sign in with an account created by staff.
  - On first sign-in with a temporary password, set a new password -> accept Privacy & Terms -> fill Profile (name + birth date) -> start filling Today's card.
- **Admin Dashboard:** `http://localhost:5174`
  - Sign in with a staff/admin email + password.
  - Complete TOTP (`aal2`) authenticator setup (Google Authenticator / Authy / 1Password) to unlock Today, Devotees, Updates, Accounts, and Settings.

---

## 5. Run Verification & Security Suites

```powershell
# Full verification (lint, typecheck, unit tests, static DB check, DB contract tests, production Vite builds)
npm run verify

# End-to-end auth gate & security header tests
npm run test:e2e

# Security attack suite (CORS, SECURITY DEFINER, RBAC, PII scrubber, backup encryption)
node --test tests/security/*.test.mjs

# Secret & dependency scans
npm run secret-scan
npm audit --audit-level=high
```

If you have `gitleaks` installed locally, also run:

```powershell
gitleaks git .
```

---

## 6. Build & Run Android APK Locally

1. Verify your Android SDK, Java JDK, and connected device/emulator:
   ```powershell
   npm run android:doctor
   ```
2. Build a **debug APK** (`apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`):
   ```powershell
   npm run android:apk
   ```
   Or build and install straight onto a connected Android device/emulator:
   ```powershell
   npm run android:install
   ```
3. Build a **signed release APK** (`org.sadhana.app`, using a keystore stored outside the repo):
   ```powershell
   $env:VITE_GIT_COMMIT = (git rev-parse --short=7 HEAD)
   $env:SADHANA_KEYSTORE_PATH = "C:\dev\Sadhana-keys\sadhana-release.jks"
   $env:SADHANA_KEYSTORE_PASSWORD = "<keystore-password>"
   $env:SADHANA_KEY_ALIAS = "sadhana-release"
   $env:SADHANA_KEY_PASSWORD = "<key-password>"

   npm run build --workspace apps/mobile
   cd apps/mobile
   npx cap sync android
   cd android
   .\gradlew.bat :app:assembleRelease --no-daemon
   ```
   The release APK is written to `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

---

## 7. Troubleshooting

| Issue | Fix |
|---|---|
| `AUTH_NOT_CONFIGURED` on screen | Ensure `apps/mobile/.env.local` and `apps/admin/.env.local` exist with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then restart `npm run dev:mobile` / `dev:admin`. |
| `Please update the app to save your card` (`HTTP 426`) | Clear stale local drafts or ensure `schema_version: 2` is sent (`apps/mobile` `1.0.7` / `versionCode 8`). |
| `min_android_code` update blocker on Android | Uninstall any older debug build (`versionCode < 6`) and install `1.0.7` (`versionCode 8`). |
| Vercel CLI deploy fails with `Root Directory "apps/admin" does not exist` | Deploy from the **repo root** with `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` set (do not pass `--cwd apps/admin`). |
| `supabase db push` IPv6 error on some networks | Use the IPv4 Session pooler connection string (`--db-url "$env:SUPABASE_TEST_POOLER_URL"`). |
