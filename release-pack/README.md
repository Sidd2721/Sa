# Sadhana Release 1 Handover Pack

> [!IMPORTANT]
> **Release 1 verdicts are strictly separated and reflect verified evidence at commit `4295a44` (`v1.0.1-uat`).**
> - **CLIENT UAT (TEST):** **READY FOR OWNER PHYSICAL PHONE TESTING** *(all automated repo, SQL, security, hosted Vercel & Playwright E2E checks pass; physical phone checks, live `pg_dump`/`psql` restore drill, and `check-hosted-settings.mjs` remain `NOT TESTED` / `BLOCKED` locally)*
> - **PRODUCTION (LIVE):** **NOT READY** *(blocked on UAT phone sign-off, backup/restore drill, answers to [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md), TEST cleanup, LIVE Supabase Pro setup, and `APPROVE LIVE`)*

## 1. Web Addresses & App Identity (`BUILD_SHA = 4295a44`, Tag `v1.0.1-uat`)

| Artifact | Value | Verified Evidence |
|---|---|---|
| Devotee Web App (Vercel) | `https://sadhana-mobile.vercel.app` | Deployment `dpl_GVcgyJsCsXy8BmA1pu5TbcWm2XCi` (`READY`), `/version.json`: `{"app":"sadhana-mobile","version":"1.0.6","androidCode":7,"commit":"4295a44"}`, Google button hidden |
| Admin Dashboard (Vercel) | `https://sadhana-admin-delta.vercel.app` | Deployment `dpl_CAsSCNEqocH2HVgQdZbVD3a91w6m` (`READY`), `/version.json`: `{"app":"sadhana-admin","version":"0.1.0","commit":"4295a44"}`, Google button hidden, TOTP `aal2` enforced |
| Android Package ID | `org.sadhana.app` | Verified free on Google Play (HTTP 404); permanent once published |
| Signed Release 1 APK | `release-pack/sadhana-v1.0.6-code7.apk` *(gitignored)* | `6,085,154` bytes, `versionName='1.0.6'`, `versionCode='7'`, `targetSdkVersion='36'`, non-debuggable, TEST backend only |
| APK SHA-256 Checksum | `C95B18CA2B60E89CB20F514B257593905231D1CDFC05DF444E0E932D7AEB653A` | `apksigner verify --print-certs --verbose`: `Verifies` (v2 scheme, 1 signer) |
| Release Keystore (outside repo) | `C:\dev\Sadhana-keys\sadhana-release.jks` (`alias: sadhana-release`) | SHA-1: `33:44:C5:E7:89:28:BA:2E:4E:A4:8A:F8:2F:34:60:D4:72:A9:0D:7F`<br>SHA-256: `73:A0:ED:BD:F5:96:2C:26:3D:80:DE:D0:EF:86:AF:FD:40:02:0B:6A:B3:6D:1B:1D:CA:6D:7C:34:42:A7:0C:C5` |

> [!CAUTION]
> **Key Preservation Warning:** Back up `C:\dev\Sadhana-keys\sadhana-release.jks` and its passwords in at least two separate secure offline locations. If this signing key is lost before Google Play App Signing is enrolled, existing Android testers and users must uninstall Sadhana before installing future updates.

## 2. Install Steps

### Android (Release APK `1.0.6` / `versionCode 7`)
1. Uninstall any earlier **debug** build or older signed UAT build of `org.sadhana.app` if migrating from debug keys before installing `release-pack/sadhana-v1.0.6-code7.apk`.
2. Copy `release-pack/sadhana-v1.0.6-code7.apk` onto the phone (allow "Install unknown apps" if prompted).
3. Verify the APK SHA-256 equals `C95B18CA2B60E89CB20F514B257593905231D1CDFC05DF444E0E932D7AEB653A`, install, and allow notifications when prompted on Android 13+.

### iPhone (Installable Web App — Safari)
1. Open `https://sadhana-mobile.vercel.app` directly in **Safari** (if opened inside WhatsApp/Instagram/in-app browser, tap **Open in Safari** first).
2. Tap **Share** -> **Add to Home Screen** -> **Add**, then launch from the Home Screen icon.

## 3. Separate Readiness Verdicts & Open Items

### CLIENT UAT (TEST): **READY FOR OWNER PHYSICAL PHONE TESTING**
Completed & verified on `4295a44` (`v1.0.1-uat`):
- `npm run verify` (`shared` `5+24`, `admin` `29/29`, `mobile` `46/46`, `db:static-check` `29` tables, `test:db` `44/44`, zero `>500 kB` Vite warnings), `npm run test:e2e` (`6/6`), `tests/security/*.test.mjs` (`11/11`), `npm run secret-scan`, `gitleaks`, and `npm audit --audit-level=high` (`0` vulns).
- Hosted TEST (`bejrmaqxujrtezgezqiw`) `24/24` migrations, 10 official batches, `effective_from='2026-12-28'` scoring rules, 2,000-devotee SQL benchmark, live Edge Functions, and `10/10` live Playwright browser flows with `15/15` zero-overflow screenshots (`360px`, `200%` font, dark mode, `1280px`).

Still open (`NOT TESTED` / `BLOCKED` / Owner Review):
1. **Physical Phone UAT (`NOT TESTED`):** Complete [`PHONE_UAT_CHECKLIST.md`](PHONE_UAT_CHECKLIST.md) and [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md) on real Android + iPhone hardware.
2. **Backup Restore Drill & Hosted Auth Check (`BLOCKED` locally):** `scripts/backup-db.mjs` + `scripts/restore-test-db.mjs` (`pg_dump`/`psql` + `BACKUP_ENCRYPTION_KEY`) and `scripts/check-hosted-settings.mjs` (`SUPABASE_ACCESS_TOKEN`) could not run live from this workstation (unit tests pass cleanly).
3. **Hosted TEST Auth & Orphan Rows:** `/auth/v1/settings` still has `external.google: true` at the provider level (hidden in UI/APK), and TEST has `22` orphan `profile_status=null` `auth.users` + `1` legacy `2026-12-30` card (`provisional_v1`) from prior test runs for owner review.

### PRODUCTION (LIVE): **NOT READY**
Blocked on all items above **plus**:
1. Owner answers to all 5 scoring policy questions in [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md).
2. Official Camp/Vani syllabus lists (when enabled) and lawyer-reviewed Privacy Policy / Terms of Use.
3. Separate LIVE Supabase Pro project, LIVE Vercel env setup, higher `versionCode` LIVE APK, clean TEST cleanup (`ROLLBACK_AND_TEST_CLEANUP.md`), and explicit `APPROVE LIVE`.

## 4. Contents of `release-pack/`

- [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md) — 5 unconfirmed scoring policy questions for client sign-off
- [`OWNERSHIP_AND_COSTS.md`](OWNERSHIP_AND_COSTS.md) — Account ownership, monthly costs, and Supabase Free idle-pause warning
- [`ADMIN_TOTP_GUIDE.md`](ADMIN_TOTP_GUIDE.md) — Creating client admins without shared passwords + TOTP recovery
- [`KNOWN_LIMITS.md`](KNOWN_LIMITS.md) — Release 1 scope and platform limitations in plain words
- [`ROLLBACK_AND_TEST_CLEANUP.md`](ROLLBACK_AND_TEST_CLEANUP.md) — Rollback procedure and post-UAT test-data cleanup plan
- [`PHONE_UAT_CHECKLIST.md`](PHONE_UAT_CHECKLIST.md) — Release 1 physical Android + iPhone PWA test checklist
- [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md) — Release 1 acceptance sign-off sheet
- [`GUIDE_DEVOTEE.md`](GUIDE_DEVOTEE.md) — Release 1 one-page Devotee guide
- [`GUIDE_INCHARGE.md`](GUIDE_INCHARGE.md) — Release 1 one-page In-Charge & Admin guide
- [`RELEASE_MATRIX_30.md`](RELEASE_MATRIX_30.md) — Refreshed 30-row release verification matrix
