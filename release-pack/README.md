# Sadhana Release Candidate Handover Pack

> [!IMPORTANT]
> **Verdicts are strictly separated and reflect verified evidence only.**
> - **CLIENT UAT: NOT READY**
> - **PRODUCTION: NOT READY**

## 1. Web Addresses & App Identity

| Artifact | Value | Status |
|---|---|---|
| Devotee Web App (Vercel) | `https://sadhana-mobile.vercel.app` | Deployed (no SSO wall); `/`, `/privacy`, `/terms`, `/delete-account-request`, `/auth/confirm`, `/sw.js` HTTP `200` + CSP/HSTS/`DENY`/`no-cache` verified; live Google/iPhone checks pending |
| Admin Dashboard (Vercel) | `https://sadhana-admin-delta.vercel.app` | Deployed (no SSO wall); `/`, `/overview` HTTP `200` + `X-Robots-Tag: noindex, nofollow`/CSP/`DENY` verified; live TOTP check pending |
| Android Package ID | `org.sadhana.app` | Verified free on Google Play (HTTP 404); permanent once published |
| Version | `versionName "1.0.0"`, `versionCode 1` | Set in `apps/mobile/android/app/build.gradle` |
| Android SDK Targets | `minSdk 26`, `targetSdk 36` | Configured in `apps/mobile/android/variables.gradle` |
| Debug APK (local test only) | `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk` | `8,921,754` bytes, SHA-256: `BBBAC1DB9C57E7D3D869590CA210E86F0609F914AEDDE8FB4DF4C58D10BE025F` |
| Signed Release APK (UAT) | `release-pack/sadhana-uat-v1.0.0.apk` (gitignored) | `6,043,729` bytes; `apksigner` v2 verified (`CN=Sadhana, O=Sadhana, C=IN`), `debuggable=false`, targets TEST host `bejrmaqxujrtezgezqiw.supabase.co`; SHA-256: `A8F2CF9CD0A9809FD132B904546C086C5093D569326B9894D6FD775DBC0FF68D` (Play AAB `DEFERRED TO PRODUCTION`) |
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

Every local build, lint, typecheck, unit, static DB, DB-contract, security-attack, e2e header/gate, and git-history secret scan passes, but UAT requires completing these open items:
1. **Phase 1 (Hosted TEST Backend):** Supply **`SUPABASE_TEST_POOLER_URL`** and **`CRON_SHARED_SECRET`** in GitHub Secrets and run `Deploy Supabase Test` to push migrations (`0001`..`202612300006`), deploy Edge Functions (`save-entry`, `delete-account`, `send-push`, `send-reminders`), and configure Vault cron jobs + CORS (`https://localhost`, `https://sadhana-mobile.vercel.app`, `https://sadhana-admin-delta.vercel.app`).
2. **Phase 1B (Initial TEST Data & Admins):** Fill `MY VALUES` (client organization, phone app name, grievance email, client admin emails, centers/batches, tester phone brands); seed TEST; create owner and client admins with `scripts/first-admin.mjs` + TOTP UI enrollment.
3. **Phase 2 (Google Sign-In):** Register debug + release SHA-1 (`33:44:C5:E7:89:28:BA:2E:4E:A4:8A:F8:2F:34:60:D4:72:A9:0D:7F`) in Google Cloud Android OAuth clients and confirm Web OAuth redirect URI `https://bejrmaqxujrtezgezqiw.supabase.co/auth/v1/callback` + both Vercel callback URLs in Supabase.
4. **Phase 5 (Push):** Supply **`FIREBASE_SERVICE_ACCOUNT_JSON`** in Supabase Edge Function Secrets (`google-services.json` is already present locally) and test FCM foreground, background, closed, and notification tap on a real phone. (Email sign-up/reset & Resend SMTP are `DEFERRED TO PRODUCTION`.)
5. **Phase 6 (Hosted Permission & Settings Verification):** Run `scripts/check-hosted-settings.mjs` and `scripts/qa-hosted-permissions.mjs` against hosted TEST. (k6 load & live backup/restore drill are `DEFERRED TO PRODUCTION`.)
6. **Phase 9 & TOP-UP J:** Execute physical phone acceptance tests (`release-pack/PHONE_UAT_CHECKLIST.md` / [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md)) using `release-pack/sadhana-uat-v1.0.0.apk`.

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
