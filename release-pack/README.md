# Sadhana Release 1 Handover Pack (Template — Pending Verification)

> [!IMPORTANT]
> **Release 1 verdicts are strictly separated and reflect verified evidence only.**
> - **CLIENT UAT: NOT READY** *(Release 1 Phases 1–5 pending)*
> - **PRODUCTION: NOT READY** *(UAT + open scoring policy confirmations + `APPROVE LIVE` required)*

## 1. Web Addresses & App Identity

| Artifact | Value | Release 1 Status |
|---|---|---|
| Devotee Web App (Vercel) | `https://sadhana-mobile.vercel.app` | Pending Release 1 build & redeploy (`/version.json` commit check pending) |
| Admin Dashboard (Vercel) | `https://sadhana-admin-delta.vercel.app` | Pending Release 1 build & redeploy (`/version.json` commit check pending) |
| Android Package ID | `org.sadhana.app` | Verified free on Google Play (HTTP 404); permanent once published |
| Target Release 1 APK Version | `PENDING` *(target bump e.g. `1.0.5` / `versionCode 6`)* | Pending Phase 4 Release 1 Android build & `apksigner` verification |
| Previous v1 Baseline APK (Superseded) | `release-pack/sadhana-v1.0.4-code5.apk` (gitignored) | Superseded by Release 1 (`versionCode 5`, `versionName 1.0.4`) |
| Android SDK Targets | `minSdk 26`, `targetSdk 36` | Configured in `apps/mobile/android/variables.gradle` |
| Release Keystore (outside repo) | `C:\dev\Sadhana-keys\sadhana-release.jks` (`alias: sadhana-release`) | SHA-1: `33:44:C5:E7:89:28:BA:2E:4E:A4:8A:F8:2F:34:60:D4:72:A9:0D:7F`<br>SHA-256: `73:A0:ED:BD:F5:96:2C:26:3D:80:DE:D0:EF:86:AF:FD:40:02:0B:6A:B3:6D:1B:1D:CA:6D:7C:34:42:A7:0C:C5` |

> [!CAUTION]
> **Key Preservation Warning:** Back up `C:\dev\Sadhana-keys\sadhana-release.jks` and its passwords in at least two separate secure locations offline. If this signing key is lost before Google Play App Signing is enrolled, existing Android testers and users must uninstall Sadhana before installing future updates.

## 2. Install Steps

### Android (Release APK)
1. Uninstall any earlier **debug** build of `org.sadhana.app` before installing the signed release APK.
2. Download the signed Release 1 APK onto the phone (allow "Install unknown apps" if prompted).
3. Verify the APK SHA-256 matches the published checksum in this pack, install it, and allow local notification permission if prompted on Android 13+.

### iPhone (Installable Web App — Safari)
1. Open `https://sadhana-mobile.vercel.app` directly in **Safari** (if opened inside WhatsApp/Instagram/in-app browser, tap **Open in Safari** first).
2. Tap the **Share** button (square with upward arrow) -> **Add to Home Screen** -> **Add**.
3. Launch Sadhana from the Home Screen icon.

## 3. Separate Readiness Verdicts

### CLIENT UAT: **NOT READY**

Open Release 1 items required before UAT sign-off:
1. **Phase 1 (Defects & Hosted TEST Inventory):** Hosted TEST read-only inventory check, `open_test_access` removed completely, strict `save_sadhana_entry` + `schema_version` validation, stale-week stats 5-min cron, legacy push/reminder crons unscheduled, server-side Admin/Mobile RPCs, announcement filter + `create-account` rollback.
2. **Phase 2 (Official Scoring & 10 Batches):** Seed & migrate all 10 official batches (`Sahadev`, `Sahadev Working`, `Nakula`, `Nakula Working`, `Arjuna`, `Arjuna Working`, `Bhima`, `Bhima Working`, `Yudhishthira`, `Brahmacharis`), close `TEST_ONLY` rules at `2026-12-27`, enable official rules from `2026-12-28`, verify golden cases + 2,000-devotee `EXPLAIN ANALYZE` on Postgres.
3. **Phase 3 (Calm UI Refresh):** Mobile 3-tab (`Today`, `Week`, `Updates` + Settings gear) & Admin 5-tab (`Today`, `Devotees`, `Updates`, `Accounts`, `Settings`) with `/version.json`.
4. **Phase 4 (Hosted Hardening & Artifacts):** Hosted TEST push & Auth verification, Playwright browser loops (`360px`, `200%`, dark mode), encrypted backup + restore drill, and signed Release 1 APK (`apksigner` verified).
5. **Phase 5 (Physical Devices):** Execute [`PHONE_UAT_CHECKLIST.md`](PHONE_UAT_CHECKLIST.md) and [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md).

### PRODUCTION: **NOT READY**

Blocked on all UAT items above **plus**:
1. Client confirmation of the 5 open unconfirmed scoring questions in [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md).
2. Official Camp/Vani syllabus lists (when enabled) and lawyer-reviewed Privacy Policy / Terms of Use.
3. Post-UAT test data cleanup (`ROLLBACK_AND_TEST_CLEANUP.md`) and explicit owner approval (`APPROVE LIVE`).
4. Separate LIVE Supabase Pro project, LIVE Vercel env values, higher `versionCode` LIVE APK, and repeating Phases 4–5 on LIVE.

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
