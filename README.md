# Sadhana

Sadhana is an Android-first devotee application, installable iPhone web app, and staff/admin dashboard for daily sadhana cards. Devotees log sleep, wake, chanting, reading, hearing, morning program, sloka, day rest, and seva. Server-side rules calculate **Soul, Body, Seva, Reading, and Hearing** scores in India Standard Time (`Asia/Kolkata`). In-charges manage their own center; administrators manage all centers and batches.

---

## Current Status & Live Environments

| Target | Address / Artifact | Current Status |
|---|---|---|
| **Devotee Web App (Vercel)** | https://sadhana-mobile.vercel.app | **Live (Google + Email)** — Google Sign-In + Email/temp-password login, forced first-login password change, consent, profile, daily card, offline queue, progress/calendar, announcements, settings, account deletion |
| **Admin Dashboard (Vercel)** | https://sadhana-admin-delta.vercel.app | **Live (Google + Email + TOTP)** — Google Sign-In or Password + TOTP (`aal2`), `noindex`, create devotee & one-time temp password, reset temp password, who filled today, devotee list & card history, inactive list, center averages, manage centers/batches, text/`https://` announcements |
| **Supabase TEST Backend** | `bejrmaqxujrtezgezqiw.supabase.co` | **Deployed & Verified** — All 18 migrations (`0001`..`202612300007`), userless TEST seed (`TEST Center 1/2`, `TEST Batch A/B`, `TEST Sahadev`), 5 Edge Functions (`save-entry`, `delete-account`, `create-account`, `send-push`, `send-reminders`), CORS allow-list, **18/18** hosted RBAC tests, hosted `save-entry` `200`/`409` sync loop |
| **Signed Release APK** | [`release-pack/sadhana-v1.0.2-code3.apk`](release-pack/README.md) (gitignored) | **Built & Verified** — `org.sadhana.app`, `versionName 1.0.2`, `versionCode 3`, `targetSdk 36`, `apksigner` v2 verified, `debuggable=false`, SHA-256 `3D3F90428020BADBE7AFC45AB20505DBEBB7FA846C9418D061C07498EAA4038B` |
| **Client UAT Verdict** | [release-pack/PHONE_UAT_CHECKLIST.md](release-pack/PHONE_UAT_CHECKLIST.md) | **READY FOR OWNER PHONE & TOTP TEST** (enroll Admin TOTP on Vercel Admin + complete physical Android/iPhone checklist) |
| **Production Verdict** | [docs/inputs/README.md](docs/inputs/README.md) | **NO-GO** (pending official score chart, golden cards, syllabus, verified SMTP domain, and `APPROVE LIVE`) |

---

## Repository Structure

```text
Sadhana/
├── apps/
│   ├── mobile/                 # Consumer React + TypeScript + Vite + Capacitor Android app (org.sadhana.app)
│   │   ├── android/            # Native Android Gradle project, Keystore-backed secure storage, backup rules
│   │   └── src/                # Screens, auth, offline queue, local IST reminders, data hooks
│   └── admin/                  # Staff/Admin React + TypeScript + Vite dashboard (Password + TOTP / AAL2)
│       └── src/                # Overview, who filled today, devotees, center/batch management, updates
├── packages/
│   └── shared/                 # Shared validation, India-time helpers, scoring engine, auth gates, error mapping
├── supabase/
│   ├── migrations/             # Ordered forward SQL migrations (0001..202612300007)
│   ├── functions/              # Edge Functions (save-entry, create-account, delete-account, send-push, send-reminders)
│   ├── tests/                  # SQL security tests & Deno/Node contract tests
│   └── seed.sql                # Userless idempotent TEST seed (centers, batches, channels, TEST_ONLY rules, legal)
├── scripts/                    # Hosted RBAC/Playwright QA harnesses, first-admin setup, bulk CSV creator, secret scan
├── tests/
│   ├── e2e/                    # Auth-gate & web security header E2E checks
│   └── security/               # 11 automated security attack suites
├── release-pack/               # Signed APK handover docs, 1-page devotee/in-charge guides, phone checklist, known limits
├── workers/                    # Cloudflare Workers (DEFERRED TO PRODUCTION; Vercel is used for UAT)
├── docs/                       # Blueprint, corrections, permissions, QA_REGISTER.md, FINAL_STATUS.md, HANDOFF.md
├── store/                      # Play Store listing metadata and privacy/terms alignment
└── .github/workflows/          # CI, security/dependency checks, Android release build, guarded TEST deploy
```

---

## Version 1 Scope (Client UAT)

### Included in Version 1
- **Devotee App & PWA:** Email + temporary password login, server-enforced forced password change on first login (`must_change_password`), legal/notification consent, profile & age check (with under-18 guardian lock), daily sadhana card with server-side provisional scoring, offline queue with automatic sync & conflict resolution, weekly progress/pending & calendar, announcements feed, local Capacitor daily reminders on Android (`19:00`, `21:00`, `22:30` IST scheduled 30 days ahead and cancelled upon daily completion), settings, login history, sign out, delete account, Privacy Policy, and Terms of Use.
- **Admin Dashboard:** Password + TOTP (`aal2`) sign-in (no public admin sign-up), create devotee account (pre-confirmed with one-time random temporary password), reset temporary password, suspend/reactivate, who filled today, searchable devotee directory & card history, inactive list, center averages, create & rename centers/batches, and text/`https://` announcement publishing.

### Deferred to Production (`DEFERRED TO PRODUCTION`)
- Public sign-up, email verification/reset (Resend SMTP), Turnstile CAPTCHA, FCM server push & cron dispatch, Syllabus, photo/document upload (R2), scoring-rule editor, scheduled posts, acknowledgements, Audit Log screen, CSV bulk invite UI, Play `.aab`, R8/ProGuard shrinking, k6 load testing, and live backup/restore drills. Cloudflare Workers deployment remains guarded and requires explicit Test workflow execution.

---

## Security Invariants

1. **Row Level Security (RLS)** is enabled on all `28` public tables with explicit least-privilege grants.
2. **Clients never write** scores, `role`, `status`, `center_id`, `batch_id`, `joined_on`, or `must_change_password`.
3. **Server-decided IST dates & scoring:** `save-entry` computes India Standard Time (`Asia/Kolkata`) dates, batch rules, revisions, and `409` conflicts server-side.
4. **Staff TOTP (`aal2`):** All staff/admin RPCs and `create-account` verify active staff status + TOTP `aal2` in the database; in-charges are strictly scoped to their own center and `devotee` role.
5. **No secrets in bundles or repo:** Only `VITE_*` publishable keys reach client builds; `secret-scan`, `gitleaks`, and PII-scrubbed error reporting are enforced in CI.
6. **TEST-only isolation:** `TEST_ONLY` scoring rules carry a visible provisional banner and fail closed in live production builds.

---

## Local Verification & Development

Prerequisites: Node.js 20+, npm, Android SDK + Java 17/21 (for Android builds), Supabase CLI, Vercel CLI.

```powershell
npm ci
npm run verify                  # lint, typecheck, unit tests, static DB check, DB contract tests, web builds
npm run test:e2e                # auth-gate & web security header E2E checks
node --test tests/security/*.test.mjs
npm run secret-scan
npm audit --audit-level=high
```

Run local web dev servers:

```powershell
npm run dev:mobile
npm run dev:admin
```

Build Android Test APKs (`org.sadhana.app`):

```powershell
npm run android:doctor
npm run android:build:test
npm run android:apk             # debug APK -> apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

---

## Handover & Next Guides

- **Install & Checksums:** [release-pack/README.md](release-pack/README.md)
- **Devotee Quick Guide:** [release-pack/GUIDE_DEVOTEE.md](release-pack/GUIDE_DEVOTEE.md)
- **Admin / In-Charge Quick Guide:** [release-pack/GUIDE_INCHARGE.md](release-pack/GUIDE_INCHARGE.md)
- **Phone & iPhone Test Checklist:** [release-pack/PHONE_UAT_CHECKLIST.md](release-pack/PHONE_UAT_CHECKLIST.md)
- **Known Limits:** [release-pack/KNOWN_LIMITS.md](release-pack/KNOWN_LIMITS.md)
- **Detailed QA & Hosted Status:** [docs/FINAL_STATUS.md](docs/FINAL_STATUS.md) · [docs/QA_REGISTER.md](docs/QA_REGISTER.md)
