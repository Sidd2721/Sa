# Sadhana Release 1 Handover Pack

> [!IMPORTANT]
> **Release 1 verdicts are strictly separated and reflect verified evidence at commit `72903f1` (`v1.0.3-uat`).**
> - **CLIENT UAT (TEST):** **READY FOR OWNER PHYSICAL PHONE TESTING** *(all automated repo, SQL, security, Scoring Finish D1–D3, lighter warm UI screenshots, Vercel & APK checks pass; physical phone checks, live `pg_dump`/`psql` restore drill, and `check-hosted-settings.mjs` remain `NOT TESTED` / `BLOCKED` locally)*
> - **PRODUCTION (LIVE):** **NOT READY** *(blocked on UAT phone sign-off, backup/restore drill, answers to [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md), TEST cleanup, LIVE Supabase Pro setup, and `APPROVE LIVE`)*

## 1. Web Addresses & App Identity (`BUILD_SHA = 72903f1`, Tag `v1.0.3-uat`)

| Artifact | Value | Verified Evidence |
|---|---|---|
| Devotee Web App (Vercel) | `https://sadhana-mobile.vercel.app` | Deployment `dpl_5DeHNcfe5EgyrWZ5UmUAqMjuMtN2` (`READY`), `/version.json`: `{"app":"sadhana-mobile","version":"1.0.7","androidCode":8,"commit":"72903f1"}`, Google button hidden |
| Admin Dashboard (Vercel) | `https://sadhana-admin-delta.vercel.app` | Deployment `dpl_DC1iKz6su5DF7ucCxniUZQMBM55Q` (`READY`), `/version.json`: `{"app":"sadhana-admin","version":"0.1.0","commit":"72903f1"}`, Google button hidden, TOTP `aal2` enforced |
| Android Package ID | `org.sadhana.app` | Verified free on Google Play (HTTP 404); permanent once published |
| Signed Release 1 APK | `release-pack/sadhana-v1.0.7-code8.apk` *(gitignored)* | `6,086,562` bytes, `versionName='1.0.7'`, `versionCode='8'`, `targetSdkVersion='36'`, non-debuggable, TEST backend only (`bejrmaqxujrtezgezqiw.supabase.co`) |
| APK SHA-256 Checksum | `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951` | `apksigner verify --print-certs --verbose`: `Verifies` (v2 scheme, 1 signer) |
| Release Keystore (outside repo) | `C:\dev\Sadhana-keys\sadhana-release.jks` (`alias: sadhana-release`) | SHA-1: `33:44:C5:E7:89:28:BA:2E:4E:A4:8A:F8:2F:34:60:D4:72:A9:0D:7F`<br>SHA-256: `73:A0:ED:BD:F5:96:2C:26:3D:80:DE:D0:EF:86:AF:FD:40:02:0B:6A:B3:6D:1B:1D:CA:6D:7C:34:42:A7:0C:C5` |

> [!CAUTION]
> **Key Preservation Warning:** Back up `C:\dev\Sadhana-keys\sadhana-release.jks` and its passwords in at least two separate secure offline locations. If this signing key is lost before Google Play App Signing is enrolled, existing Android testers and users must uninstall Sadhana before installing future updates.

## 2. Install Steps

### Android (Release APK `1.0.7` / `versionCode 8`)
1. Uninstall any earlier **debug** build or older signed UAT build if migrating from debug keys before installing `release-pack/sadhana-v1.0.7-code8.apk`.
2. Copy `release-pack/sadhana-v1.0.7-code8.apk` onto the phone (allow "Install unknown apps" if prompted).
3. Verify the APK SHA-256 equals `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951`, install, and allow notifications when prompted on Android 13+.

### iPhone (Installable Web App — Safari)
1. Open `https://sadhana-mobile.vercel.app` directly in **Safari** (if opened inside WhatsApp/Instagram/in-app browser, tap **Open in Safari** first).
2. Tap **Share** -> **Add to Home Screen** -> **Add**, then launch from the Home Screen icon.

## 3. Separate Readiness Verdicts & Open Items

### CLIENT UAT (TEST): **READY FOR OWNER PHYSICAL PHONE TESTING**
Completed & verified on `72903f1` (`v1.0.3-uat`):
- `npm run verify` (`shared` `5+27`, `admin` `29/29`, `mobile` `46/46`, `db:static-check` `29` tables, `test:db` `46/46`, zero `>500 kB` Vite warnings), `npm run test:e2e` (`6/6`), `tests/security/*.test.mjs` (`11/11`), `npm run secret-scan`, `gitleaks` (`0` leaks across 73 commits), and `npm audit --audit-level=high` (`0` vulns).
- Hosted TEST (`bejrmaqxujrtezgezqiw`) `27/27` migrations, 10 official batches, Scoring Finish D1–D3 (data-driven `wake_bands`/`chanting_bands` blank, unfilled TODAY excluded, plain wording, late-sleep net total vs Body `0%`), `disable_signup=true`, `open_test_access` absent, RLS probes (`0` cross-user reads / `403` direct writes), and `9/9` lighter warm UI screenshots (`#FFFDF3`→`#F8EBB8`, `#FFFFFF` cards, `overflowX=false`).

Still open (`NOT TESTED` / `BLOCKED` / Owner Review):
1. **Physical Phone UAT (`NOT TESTED`):** Complete [`PHONE_UAT_CHECKLIST.md`](PHONE_UAT_CHECKLIST.md) and [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md) on real Android + iPhone hardware.
2. **Owner Batch Assignment for 3 Existing Gmail Accounts on TEST (`TEST Batch A`):** `avadutsakpal27@gmail.com`, `avadutairtel@gmail.com`, and `avadutsakpal6428@gmail.com` are currently active in `TEST Center 1 / TEST Batch A` (left untouched — confirm which of the 10 official batches each belongs to).
3. **Backup Restore Drill & Hosted Auth Check (`BLOCKED` locally):** `scripts/backup-db.mjs` + `scripts/restore-test-db.mjs` (`pg_dump`/`psql` + `BACKUP_ENCRYPTION_KEY`) and `scripts/check-hosted-settings.mjs` (`SUPABASE_ACCESS_TOKEN`) could not run live from this workstation (unit tests pass cleanly).
4. **Hosted TEST Auth & Orphan Rows:** `/auth/v1/settings` still has `external.google: true` at the provider level (hidden in UI/APK), and TEST has `22` orphan `profile_status=null` `auth.users` + `1` legacy `2026-12-30` card (`provisional_v1`).

### PRODUCTION (LIVE): **NOT READY**
Blocked on all items above **plus**:
1. Owner answers to all 6 scoring policy questions in [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md).
2. Official Camp/Vani syllabus lists (when enabled) and lawyer-reviewed Privacy Policy / Terms of Use.
3. Separate LIVE Supabase Pro project, LIVE Vercel env setup, higher `versionCode` LIVE APK, clean TEST cleanup (`ROLLBACK_AND_TEST_CLEANUP.md`), and explicit `APPROVE LIVE`.

## 4. Contents of `release-pack/`

- [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md) — 6 unconfirmed scoring policy questions for client sign-off
- [`OWNERSHIP_AND_COSTS.md`](OWNERSHIP_AND_COSTS.md) — Account ownership, monthly costs, and Supabase Free idle-pause warning
- [`ADMIN_TOTP_GUIDE.md`](ADMIN_TOTP_GUIDE.md) — Creating client admins without shared passwords + TOTP recovery
- [`KNOWN_LIMITS.md`](KNOWN_LIMITS.md) — Release 1 scope and platform limitations in plain words
- [`ROLLBACK_AND_TEST_CLEANUP.md`](ROLLBACK_AND_TEST_CLEANUP.md) — Rollback procedure and post-UAT test-data cleanup plan
- [`PHONE_UAT_CHECKLIST.md`](PHONE_UAT_CHECKLIST.md) — Release 1 physical Android + iPhone PWA test checklist
- [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md) — Release 1 acceptance sign-off sheet
- [`GUIDE_DEVOTEE.md`](GUIDE_DEVOTEE.md) — Release 1 one-page Devotee guide
- [`GUIDE_INCHARGE.md`](GUIDE_INCHARGE.md) — Release 1 one-page In-Charge & Admin guide
- [`RELEASE_MATRIX_30.md`](RELEASE_MATRIX_30.md) — Refreshed 30-row release verification matrix
