# Sadhana Operations Runbook

This runbook applies to **TEST** (`bejrmaqxujrtezgezqiw`, Mumbai) first. **Never** run migrations, seeds, or restore scripts against **LIVE** without explicit owner `APPROVE LIVE`.

---

## 1. Deploy

### A. Database Migrations, Seed & Edge Functions (Supabase TEST)

1. Set credentials locally in PowerShell (never commit or paste secrets into chat):
   ```powershell
   $env:SUPABASE_ACCESS_TOKEN = '<Test-scoped Supabase PAT>'
   $env:SUPABASE_TEST_POOLER_URL = 'postgresql://postgres.bejrmaqxujrtezgezqiw:<URL_ENCODED_DB_PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'
   $env:CRON_SHARED_SECRET = '<random shared secret>'
   ```
2. Inspect remote migration history and run a dry-run **before** pushing:
   ```powershell
   supabase migration list --db-url $env:SUPABASE_TEST_POOLER_URL
   supabase db push --db-url $env:SUPABASE_TEST_POOLER_URL --include-all --include-seed --dry-run
   ```
3. Apply migrations and idempotent seed to TEST:
   ```powershell
   supabase db push --db-url $env:SUPABASE_TEST_POOLER_URL --include-all --include-seed --yes
   ```
4. Set Edge Function secrets and deploy active functions (`--no-verify-jwt` so Supabase ES256 JWTs are verified inside each function via `auth.getUser()` / `current_staff_context()`):
   ```powershell
   supabase secrets set --project-ref bejrmaqxujrtezgezqiw `
     ALLOWED_WEB_ORIGINS="https://localhost,https://sadhana-mobile.vercel.app,https://sadhana-admin-delta.vercel.app" `
     CRON_SHARED_SECRET="$env:CRON_SHARED_SECRET" --yes

   foreach ($fn in 'save-entry','delete-account','create-account') {
     supabase functions deploy $fn --project-ref bejrmaqxujrtezgezqiw --use-api --no-verify-jwt
   }
   ```
5. Verify Auth settings (Dashboard -> Authentication):
   - Public sign-up **OFF** (`enable_signup = false`), Email provider **ON**, Google provider **hidden/OFF** for Release 1, TOTP MFA **ON**, Site URL = `https://sadhana-mobile.vercel.app`, Redirect URLs include `https://sadhana-mobile.vercel.app/**` and `https://sadhana-admin-delta.vercel.app/**`.

### B. Web Apps (Vercel)

- Root monorepo deploys (`sadhana-mobile` -> `https://sadhana-mobile.vercel.app`, `sadhana-admin` -> `https://sadhana-admin-delta.vercel.app`):
  ```powershell
  vercel deploy --prod --yes --project sadhana-mobile
  vercel deploy --prod --yes --project sadhana-admin --archive=tgz
  ```
- Confirm `/version.json` reflects the deployed commit SHA and `npm run test:e2e` security headers match (`no-cache` on `index.html`/`sw.js`, `X-Robots-Tag: noindex, nofollow` on admin).

### C. Signed Android Release APK

1. Confirm `apps/mobile/.env.local` targets TEST (`bejrmaqxujrtezgezqiw.supabase.co`, `VITE_SADHANA_ENV=test`) and `apps/mobile/android/app/google-services.json` is present locally.
2. Load signing credentials from `C:\dev\Sadhana-keys\keystore-secrets.env` into process env, build & verify:
   ```powershell
   npm run build:phone --workspace apps/mobile
   Push-Location apps\mobile; npx cap sync android; Push-Location android
   .\gradlew.bat :app:assembleRelease --no-daemon
   Pop-Location; Pop-Location
   apksigner verify --print-certs --verbose apps\mobile\android\app\build\outputs\apk\release\app-release.apk
   aapt2 dump badging apps\mobile\android\app\build\outputs\apk\release\app-release.apk | Select-String "package:|targetSdkVersion:|application-debuggable"
   ```

---

## 2. Roll Back

- **Web Apps (Vercel):** In Vercel Dashboard -> **Deployments**, trigger **Instant Rollback** to the previous known-good production deployment (`index.html` and `sw.js` use `no-cache, no-store, must-revalidate` so clients refresh cleanly).
- **Database Migrations:** **Never** edit or delete an already-applied migration. Create a new forward corrective migration (`YYYYMMDDNNNN_revert_<reason>.sql`), verify with `npm run db:static-check` and `npm run test:db`, dry-run, and push.
- **Scoring Rules:** Use the admin re-score rollback (`rollback_rescore(p_run_id)`) rather than ad-hoc SQL edits.
- **Runtime Emergency Switches:** An `admin` (`aal2`) can immediately set `maintenance_message`, `pause_reminders`, `pause_announcements`, `pause_signup`, or raise `min_android_code` via `admin_set_app_config` / Admin Settings without redeploying.
- **Android APK:** Android refuses `versionCode` downgrades. Publish fixes as `versionCode + 1` signed with the **same** release keystore (`C:\dev\Sadhana-keys\sadhana-release.jks`).

---

## 3. Encrypted Nightly Backup & Restore Drill (Including `auth` Accounts)

> [!CAUTION]
> Keep `BACKUP_ENCRYPTION_KEY` (>= 16 chars) **outside GitHub** (password manager / external secret store). Never restore into LIVE.

### Nightly Encrypted Backup (`scripts/backup-db.mjs`)

`scripts/backup-db.mjs` dumps both `--schema=public` and `--schema=auth` via `pg_dump` (`--clean --if-exists --no-owner --no-privileges`) and encrypts with **AES-256-GCM** (`scryptSync` key derivation + 16-byte salt + 12-byte IV + 16-byte auth tag):

```powershell
$env:SUPABASE_DB_URL = '<Session pooler connection string>'
$env:BACKUP_ENCRYPTION_KEY = '<32+ char key from password manager>'
node scripts/backup-db.mjs
```

- Default output: `.temp/backups/sadhana-backup-<timestamp>.sql.enc` (gitignored; upload to encrypted off-site storage).
- Media note: Release 1 has no user media/file uploads; R2 media backup remains out of scope until uploads are enabled.

### Restore Drill (`scripts/restore-test-db.mjs`)

Prove restore **only into a local Postgres or isolated TEST database** (`ALLOW_RESTORE_INTO_TEST=1`, refuses `SUPABASE_PROJECT_REF_LIVE`):

```powershell
$env:SUPABASE_TEST_DB_URL = '<local or isolated TEST postgres URL>'
$env:BACKUP_ENCRYPTION_KEY = '<same decryption key>'
$env:BACKUP_FILE_PATH = '.temp\backups\sadhana-backup-<timestamp>.sql.enc'
$env:ALLOW_RESTORE_INTO_TEST = '1'
$env:VERIFY_RESTORED_EMAIL = '<known active user email>'
$env:VERIFY_DELETED_EMAIL = '<user deleted before backup>'
node scripts/restore-test-db.mjs
```

Verification criteria for every drill:
1. `auth.users` and `public.profiles` row counts are restored cleanly.
2. `VERIFY_RESTORED_EMAIL` exists and **can sign in** via Supabase Auth.
3. `VERIFY_DELETED_EMAIL` (deleted before the backup) **stays deleted** (`count = 0`).

---

## 4. Add an Admin (`scripts/first-admin.mjs`)

Never seed passwords in `supabase/seed.sql` and never share admin passwords. Create each admin individually:

```powershell
$env:SUPABASE_URL = 'https://bejrmaqxujrtezgezqiw.supabase.co'
$env:SUPABASE_SECRET_KEY = '<Test secret/service_role key>'
$env:FIRST_ADMIN_EMAIL = '<admin email>'
$env:FIRST_ADMIN_NAME = '<admin full name>'
node scripts/first-admin.mjs
```

- When run interactively, `first-admin.mjs` prompts locally for an initial password (`>= 12` chars) or accepts `FIRST_ADMIN_PASSWORD` from process env, creates/promotes the `admin` row in `staff_members`, and activates their `profiles` row.
- On first sign-in to `https://sadhana-admin-delta.vercel.app`, the admin scans the on-screen TOTP QR code (or copies the manual secret) and verifies a 6-digit code to set `staff_members.totp_enrolled_at` (`aal2`).

---

## 5. Recover a Lost TOTP Phone

- Maintain **at least two independent active `aal2` admins** at all times.
- There is **no** RLS or `aal2` bypass for staff endpoints. If an admin loses their authenticator phone:
  1. A **second active `aal2` admin** verifies the admin's identity out-of-band.
  2. Using Supabase Auth Admin API / Dashboard -> Authentication -> Users -> MFA Factors (or a privileged admin recovery action), delete the lost verified TOTP factor from `auth.mfa_factors` and clear `staff_members.totp_enrolled_at` for that user only.
  3. The admin signs in again with their password on `https://sadhana-admin-delta.vercel.app`; `AdminSignIn` automatically presents the **TOTP Enrollment** screen so they enroll a new authenticator app and regain `aal2` access.
  4. Record the recovery action in the audit log.
