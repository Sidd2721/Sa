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
| Signed Release APK / AAB | Pending | Blocked on `google-services.json` and release signing env/keystore verification |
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
1. **Phase 1 (Hosted TEST Backend):** Rotate exposed DB password and Supabase access token; supply IPv4 Session pooler connection string; run `db push --dry-run --include-all` and push migrations; deploy `save-entry`, `delete-account`, `send-push`, `send-reminders`; configure secrets and Vault cron secret; confirm cron jobs and CORS across `https://localhost` + both Vercel URLs.
2. **Phase 1B (Initial TEST Data & Admins):** Fill `MY VALUES` (client organization, phone app name, grievance email, client admin emails, centers/batches, tester phone brands); seed TEST; create owner and client admins with `scripts/first-admin.mjs` + TOTP UI enrollment.
3. **Phase 2 (Google Sign-In):** Register debug + release SHA-1 in Google Cloud Android OAuth clients; configure Google Web OAuth client and redirect URI `https://bejrmaqxujrtezgezqiw.supabase.co/auth/v1/callback` in Supabase provider (web ID first) and Turnstile allowed hosts.
4. **Phase 5 (Email & Push):** Verify sending domain in Resend + configure Supabase SMTP (or keep public sign-up disabled); add `google-services.json` and `FIREBASE_SERVICE_ACCOUNT_JSON` secret; test FCM foreground, background, closed, and notification tap on a real phone.
5. **Phase 6 (Hosted Hardening & Restore):** Run hosted attack tests, k6 Free-plan load check, and local Docker `supabase db reset` + encrypted backup/restore drill (`scripts/backup-db.mjs`, `scripts/restore-test-db.mjs`).
6. **Phase 7 (Live Vercel Deployment):** Deploy `apps/mobile` and `apps/admin` to permanent Vercel URLs and verify deep links (`/privacy`, `/terms`), headers, Google login, TOTP login, and iPhone PWA install.
7. **Phase 8 (Signed Release APK & AAB):** Build release APK/AAB with `google-services.json` + release keystore; verify `apksigner verify`, non-debuggable release flags, no localhost/127.0.0.1/10.0.2.2 in bundle, and retest Google sign-in with the release APK.
8. **Phase 9 & TOP-UP J:** Complete physical phone acceptance tests **1–20** (see [`CLIENT_SIGNOFF_SHEET.md`](CLIENT_SIGNOFF_SHEET.md)).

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
