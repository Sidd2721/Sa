# Sadhana Release Candidate Handover Pack

> [!IMPORTANT]
> **Verdicts are strictly separated and reflect verified evidence only.**
> - **CLIENT UAT: NOT READY**
> - **PRODUCTION: NOT READY**

## 1. Web Addresses & App Identity

| Artifact | Value | Status |
|---|---|---|
| Devotee Web App (Vercel) | `https://sadhana-mobile.vercel.app` | Existing hosted bundle returns HTTP `200` with CSP/HSTS/`DENY`/`no-cache`; redeploy is still required to publish the new password-only default |
| Admin Dashboard (Vercel) | `https://sadhana-admin-delta.vercel.app` | Existing hosted bundle returns HTTP `200` with `X-Robots-Tag: noindex, nofollow`/CSP/`DENY`; redeploy is still required to publish the new Google opt-in default |
| Android Package ID | `org.sadhana.app` | Verified free on Google Play (HTTP 404); permanent once published |
| Version | `versionName "1.0.3"`, `versionCode 4` | Set in `apps/mobile/src/config.ts` and `apps/mobile/android/app/build.gradle` |
| Android SDK Targets | `minSdk 26`, `targetSdk 36` | Configured in `apps/mobile/android/variables.gradle` |
| Debug APK (local test only) | `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk` | `8,921,754` bytes, SHA-256: `BBBAC1DB9C57E7D3D869590CA210E86F0609F914AEDDE8FB4DF4C58D10BE025F` |
| Signed Release APK (password-only v1 UAT) | `release-pack/sadhana-v1.0.3-code4.apk` (gitignored) | Rebuilt from the current v1 source; `apksigner` v2 verified (`CN=Sadhana, O=Sadhana, C=IN`), `debuggable=false`, targets TEST host `bejrmaqxujrtezgezqiw.supabase.co`; SHA-256: `140EC86F86081D6F2BA6738E6996B2DFF1D3804FB1D5CFFE56947B55E133C25D` (Play AAB `DEFERRED TO PRODUCTION`) |
| Release Keystore (outside repo) | `C:\dev\Sadhana-keys\sadhana-release.jks` (`alias: sadhana-release`) | SHA-1: `33:44:C5:E7:89:28:BA:2E:4E:A4:8A:F8:2F:34:60:D4:72:A9:0D:7F`<br>SHA-256: `73:A0:ED:BD:F5:96:2C:26:3D:80:DE:D0:EF:86:AF:FD:40:02:0B:6A:B3:6D:1B:1D:CA:6D:7C:34:42:A7:0C:C5` |

> [!CAUTION]
> **Key Preservation Warning:** Back up `C:\dev\Sadhana-keys\sadhana-release.jks` and its passwords in at least two separate secure locations offline. If this signing key is lost before Google Play App Signing is enrolled, existing Android testers and users must uninstall Sadhana before installing future updates.

## 2. Install Steps (Once Artifacts & URLs Are Live)

### Android (Release APK)
1. Uninstall any earlier **debug** build of `org.sadhana.app` before installing the signed release APK.
2. Download the signed release APK onto the phone (allow "Install unknown apps" for the browser/files app if prompted).
3. Verify the APK SHA-256 matches the published release checksum, install it, and allow notifications when prompted on Android 13+.

### iPhone (Installable Web App — Safari)
1. Open `https://sadhana-mobile.vercel.app` directly in **Safari** (if opened inside WhatsApp/Instagram/in-app browser, tap **Open in Safari** first).
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**, keep the name **Sadhana**, and tap **Add**.
4. Launch Sadhana from the Home Screen icon.

## 3. Separate Readiness Verdicts

### CLIENT UAT: **NOT READY**

Every local build, lint, typecheck, unit, static DB, DB-contract, security-attack, e2e header/gate, git-history secret scan, and **hosted TEST (`bejrmaqxujrtezgezqiw`) backend/permission verification (18/18)** passes, but Client UAT sign-off still requires:
1. **Admin TOTP Enrollment:** Sign in to `https://sadhana-admin-delta.vercel.app` as `avadutsakpal27@gmail.com` (`0bf5efbe-41a9-472e-800d-094e48ad87de`, admin record ready) and complete TOTP authenticator enrollment in the UI (and add a client admin via `scripts/first-admin.mjs` if needed).
2. **Phase 9 & TOP-UP J (Physical Devices):** Execute the physical phone acceptance tests (`release-pack/PHONE_UAT_CHECKLIST.md` / [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md)) on `release-pack/sadhana-v1.0.3-code4.apk` and iPhone Safari PWA.

### PRODUCTION: **NOT READY**

Blocked on all UAT items above **plus**:
1. Official score chart and 5–10 golden cards per batch supplied under `docs/inputs/` and passing 100% (replacing all `TEST_ONLY` rules).
2. Official Camp and Vani syllabus lists supplied under `docs/inputs/` and enabled in client apps.
3. Official lawyer/client-reviewed Privacy Policy and Terms of Use texts (removing UAT notice).
4. Client sign-off on UAT and UAT test-data cleanup (`ROLLBACK_AND_TEST_CLEANUP.md`).
5. Explicit owner approval (`APPROVE LIVE`).
6. Separate LIVE Supabase project with Pro plan / automated backups enabled, LIVE Vercel env values, higher `versionCode` release APK/AAB pointed at LIVE, and repeating Phases 6–9 against LIVE.

## 4. Contents of `release-pack/`

- [`OWNERSHIP_AND_COSTS.md`](OWNERSHIP_AND_COSTS.md) — Account ownership, monthly costs, and Supabase Free idle-pause warning
- [`ADMIN_TOTP_GUIDE.md`](ADMIN_TOTP_GUIDE.md) — Creating client admins without shared passwords + TOTP recovery
- [`KNOWN_LIMITS.md`](KNOWN_LIMITS.md) — Current v1 / UAT scope and platform limitations in plain words
- [`ROLLBACK_AND_TEST_CLEANUP.md`](ROLLBACK_AND_TEST_CLEANUP.md) — Rollback procedure and post-UAT test-data removal plan
- [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md) — 20-item physical device sign-off checklist
- [`GUIDE_DEVOTEE.md`](GUIDE_DEVOTEE.md) — Updated one-page Devotee guide
- [`GUIDE_INCHARGE.md`](GUIDE_INCHARGE.md) — Updated one-page In-Charge guide
- [`RELEASE_MATRIX_30.md`](RELEASE_MATRIX_30.md) — Refreshed 30-row release verification matrix
