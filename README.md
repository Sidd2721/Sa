# Sadhana

**Sadhana** is an Android-first devotee application, installable iPhone web app (PWA), and staff/admin dashboard for daily spiritual practice tracking. Devotees record 9 daily facts (sleep time, wake time, day rest, morning program, chanting rounds, reading, lectures/classes, sloka count, and seva) in India Standard Time (`Asia/Kolkata`). All scoring, date locking, and access control are enforced server-side in Supabase Postgres.

> [!NOTE]
> **Security & Distribution Policy:** This repository is public (`Sidd2721/Sa`). Passwords, `.env*` secrets, keystores, and binary `.apk` files are **never** committed to Git or uploaded to public GitHub releases. The signed UAT APK (`release-pack/sadhana-v1.0.7-code8.apk`) is distributed privately with its SHA-256 checksum verified below.

---

## Live UAT Environment & Release Status

| Target | Location / Identifier | Current Status |
|---|---|---|
| **Devotee Web App (Vercel)** | https://sadhana-mobile.vercel.app | **Live** (`/version.json` -> `1.0.8` / `9` / `d23af1b`, Email + Password login, Google hidden) |
| **Admin Dashboard (Vercel)** | https://sadhana-admin-delta.vercel.app | **Live** (`/version.json` -> `0.1.0` / `d23af1b`, Password + TOTP `aal2`, `noindex`) |
| **Supabase TEST Backend** | `bejrmaqxujrtezgezqiw.supabase.co` | **Deployed & Verified** (`28/28` migrations `0001`..`202612310003`, `23/23` batches with active rules, 5 Edge Functions) |
| **Signed Release APK** | `release-pack/sadhana-v1.0.8-code9.apk` *(local / private)* | **Verified** (`org.sadhana.app`, `versionName 1.0.8`, `versionCode 9`, `targetSdk 36`, `apksigner` v2, non-debuggable, SHA-256 `E3BBD521543A69AA0182C10F004166B838370A9C393854CC676EA2832EEF0AFC`) |
| **Client UAT Verdict** | [release-pack/PHONE_UAT_CHECKLIST.md](release-pack/PHONE_UAT_CHECKLIST.md) | **READY FOR OWNER PHYSICAL PHONE TESTING** |
| **Production Verdict** | [release-pack/OPEN_SCORING_QUESTIONS.md](release-pack/OPEN_SCORING_QUESTIONS.md) | **NOT READY** (pending physical phone UAT, 6 temple scoring confirmations, backup/restore drill, and `APPROVE LIVE`) |

---

## Quick Start (Run Locally in 5 Minutes)

For the full setup walkthrough (including Docker local Postgres, Edge Functions, and Android SDK setup), see [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md).

```powershell
# 1. Clone and install
git clone https://github.com/Sidd2721/Sa.git
cd Sa
npm ci
```

Create `apps/mobile/.env.local` and `apps/admin/.env.local` using your **publishable** Supabase TEST keys (never put `service_role` or DB passwords in `VITE_*` variables):

```ini
# apps/mobile/.env.local
VITE_SADHANA_ENV=test
VITE_SUPABASE_URL=https://bejrmaqxujrtezgezqiw.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-test-publishable-key>
VITE_GOOGLE_AUTH_ENABLED=false
```

```ini
# apps/admin/.env.local
VITE_SADHANA_ENV=test
VITE_SUPABASE_URL=https://bejrmaqxujrtezgezqiw.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-test-publishable-key>
VITE_ENABLE_GOOGLE_AUTH=false
```

Start both apps in separate terminals:

```powershell
# Terminal 1: Devotee App -> http://localhost:5173
npm run dev:mobile

# Terminal 2: Admin Dashboard -> http://localhost:5174
npm run dev:admin
```

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Apps (India Time / Offline-First)"]
        M["Mobile App & PWA<br/>React + Vite + Capacitor (org.sadhana.app)"]
        A["Staff / Admin Dashboard<br/>React + Vite (noindex, TOTP AAL2)"]
    end

    subgraph Edge["Supabase Edge Functions (Deno, Strict CORS)"]
        SE["POST /functions/v1/save-entry"]
        CA["POST /functions/v1/create-account"]
        DA["POST /functions/v1/delete-account"]
    end

    subgraph DB["Supabase Postgres (29 Public Tables, RLS Enabled)"]
        Auth["Supabase Auth + MFA (TOTP)"]
        Core["profiles, staff_members, centers, batches,<br/>cards, entry_revisions, score_rules"]
        Cron["pg_cron (5-min stale center_stats refresh)"]
    end

    M -->|"Single-call get_my_home_snapshot"| DB
    M -->|"Save / Offline Drain (schema_version=2)"| SE
    M -->|"Self-delete reauth"| DA
    A -->|"Create / Reset Temp Password"| CA
    A -->|"Paginated RPCs (AAL2 + Center Scope)"| DB
    SE --> Core
    CA --> Auth
    CA --> Core
    DA --> Auth
    Cron --> Core
```

### How It Works Under the Hood
1. **Authentication & Provisioning:** Public sign-up is disabled (`disable_signup = true`) and open test access is removed. Staff create accounts via the `create-account` Edge Function, which creates a pre-confirmed Auth user, writes `invitations`, `profiles` (`must_change_password = true`), and `devotee_assignments` (rolling back the Auth user if any step fails), and returns a one-time temporary password.
2. **Server-Only Scoring & Date Windows:** `save-entry` validates the caller's `active` status, `schema_version >= 2`, field ranges, and the 3-day editable window (today and the previous 2 days in `Asia/Kolkata`, plus any admin-unlocked date) before calling `save_sadhana_entry`. Scores are computed strictly on the server from `score_rules` (`effective_from = '2026-12-28'`).
3. **Offline-First Sync:** Only connectivity failures enter the per-user offline queue (`sadhana.offline-queue.v1`), draining automatically on reconnect, app resume, or session restore. Server validation (`422`), old schema (`426`), or stale-version (`409`) responses never queue offline and surface directly on screen.
4. **Deferred Rollups:** Saving a card marks only `(center_id, week_start)` dirty in `center_stats_dirty`; a 5-minute `pg_cron` job (`sadhana-refresh-center-stats-5min`) recalculates affected center averages without slowing down evening card saves.

---

## User Guide (For Everyday Users & Staff)

### Basic Devotee Journey

```mermaid
flowchart TD
    S["Open App / Web<br/>sadhana-mobile.vercel.app"] --> L["1. Sign In<br/>Email + password from your center"]
    L --> P{"First login?"}
    P -- "Yes" --> CP["2. Set New Password<br/>Required once on first sign-in"]
    P -- "No" --> C["3. Review Consent & Profile<br/>Privacy, Terms, Birth Date (18+ / Guardian)"]
    CP --> C
    C --> T["4. Today Screen<br/>Fill Rest, Morning, Practice, Classes, Seva, Sloka"]
    T --> D{"Online?"}
    D -- "Yes" --> SV["Saved immediately!<br/>See Marks Earned & Why"]
    D -- "No" --> Q["Waiting to send<br/>Draft kept safely on phone & syncs later"]
    SV --> W["5. Week Tab<br/>View Soul, Body, Seva, Reading, Hearing & 8-week trend"]
```

#### Step-by-Step for Devotees
1. **Install or Open:**
   - **Android:** Install `sadhana-v1.0.7-code8.apk` (allow "Install unknown apps" if prompted).
   - **iPhone:** Open https://sadhana-mobile.vercel.app in **Safari** -> **Share** -> **Add to Home Screen**.
2. **Sign In:** Enter the email and temporary password provided by your center in-charge or admin. *(Forgot password? Ask your center in-charge to reset it.)*
3. **Complete Setup:** Set your own password if prompted, accept Privacy & Terms, and fill in your name and birth date. *(Devotees under 18 require guardian confirmation by staff before active card entry.)*
4. **Fill Today's Card (`Today` tab):**
   - Only fields belonging to your batch are shown.
   - Tap **Same as yesterday** to copy *only* Sleep time, Wake time, and Day rest.
   - Drafts auto-save locally on every change. Tap **Save & mark complete** when done to see your marks breakdown (e.g., `Sleep 20 of 25`, `Day rest 25 of 25`, `Morning 30 of 45`, `Wake-up: marks not set yet`).
5. **Track Progress (`Week`, `Updates`, and Gear `Settings`):**
   - **Week:** Check your 7-day dots, weekly targets (`Reading 90 of 150 min (60%)`), 5 dimension cards with plain explanations, calendar, and center average (visible once a center has 5+ eligible members). Unfilled *today* does not drag down your percentage until saved; missed *past* days count as zero.
   - **Updates:** Read center and batch announcements.
   - **Settings (gear icon):** Change password, toggle local Android evening reminders (`19:00`, `21:00`, `22:30` IST), view **How marks work**, sign-in history, Privacy/Terms, or delete your account.

#### Step-by-Step for Center In-Charges & Admins (`sadhana-admin-delta.vercel.app`)
1. **Sign In + TOTP (`aal2`):** Log in with your staff email & password, then enroll or enter your 6-digit authenticator code (Google Authenticator / Authy / 1Password).
2. **Today Tab:** Review **Filled X of Y**, **14-day participation**, **Weakest practice**, and **Follow up** (with one-click **Copy list**).
3. **Accounts & Devotees:** Create devotee accounts (copying the one-time temporary password shown once), reset passwords, inspect a person's 4-week history and cards, unlock a missed date with an audit reason, move batches, or suspend/reactivate via the row menu.

#### Existing Hosted TEST Accounts
*(Passwords are never stored in this repository; use Admin -> Accounts -> Reset password if needed.)*
- **Owner / Admin accounts:** `avadutsakpal6428@gmail.com` (`aal2` TOTP enrolled), `avadutsakpal27@gmail.com`, `avadutairtel@gmail.com`.
- **10 TEST staff/devotee accounts (`@test.isckon`):** `radha_govinda`, `krishna_flute`, `vrindavan_seva`, `gopal_bhakta`, `yamuna_das`, `japa_mala`, `gaura_nitai`, `gita_student`, `kirtan_prem`, `shyam_sundar` (all `@test.isckon`, `active` + `admin` role for testing both apps).

---

## Tech Stack & Repository Structure

| Layer | Technology |
|---|---|
| **Mobile & PWA (`apps/mobile`)** | React 19, TypeScript, Vite 8, Capacitor 9 (`@capacitor/app`, `@capacitor/local-notifications`, `@capgo/capacitor-social-login`), Android SDK 36 (`org.sadhana.app`) |
| **Admin Dashboard (`apps/admin`)** | React 19, TypeScript, Vite 8 |
| **Shared Domain (`packages/shared`)** | Pure TypeScript scoring engine, 10-batch specs, validation, IST date helpers, auth gate router, PII scrubber |
| **Backend (`supabase/`)** | Postgres with strict RLS (`29` public tables), `27` ordered migrations (`0001`..`202612310002`), Deno Edge Functions (`verify_jwt = false`, in-function JWT & AAL2 verification), `pg_cron` |
| **Hosting & CI** | Vercel (Mobile & Admin PWAs), GitHub Actions (`CI`, `Security and dependency checks`, `deploy-test.yml`), `gitleaks` |

```text
Sadhana/
├── apps/
│   ├── mobile/                 # Devotee React + Capacitor Android/PWA app (org.sadhana.app)
│   └── admin/                  # Staff/Admin dashboard (Password + TOTP AAL2)
├── packages/
│   └── shared/                 # Official 10-batch rules, validation, IST helpers, PII scrubber
├── supabase/
│   ├── migrations/             # 27 forward migrations (0001..202612310002)
│   ├── functions/              # save-entry, create-account, delete-account, send-push, send-reminders
│   ├── tests/                  # Real Postgres SQL + contract tests
│   └── seed.sql                # Idempotent seed (centers, 10 batches/center, official rules >= 2026-12-28)
├── tests/
│   ├── e2e/                    # Auth gate & security header checks
│   └── security/               # 11 automated attack-suite tests
├── scripts/                    # Hosted verification, backup/restore, first-admin, secret scan
├── docs/                       # LOCAL_SETUP.md, FINAL_PROMPT.md, FINAL_STATUS.md, RUNBOOK.md, HANDOFF.md
└── release-pack/               # Devotee & In-Charge guides, checklist, open questions, APK metadata
```

---

## Branch Infrastructure & Release Flow

```mermaid
flowchart LR
    RF["release/final<br/>(active integration & release prep)"] -->|"Fast-forward merge + CI"| M["main<br/>(protected source of truth)"]
    M -->|"Tag v1.0.x-uat"| V["Vercel Prod Deploys<br/>(/version.json = commit SHA)"]
    M -->|"Build from tagged commit"| APK["Signed APK (local / private)<br/>C:\\dev\\Sadhana-keys\\sadhana-release.jks"]
    M -->|"Manual / Guarded Deploy"| TEST["Supabase TEST<br/>(bejrmaqxujrtezgezqiw)"]
```

| Branch / Tag | Purpose | Guardrails |
|---|---|---|
| `main` | Protected primary branch tracking verified code & docs | Every push runs `CI` (`npm run verify`) + `Security and dependency checks` (`gitleaks`, attack suite) |
| `release/final` | Active Release 1 / UAT integration branch kept fast-forward synced with `main` | Never force-pushed; never contains `.env*`, keystores, or `.apk` binaries |
| `v1.0.x-uat` tags | Immutable UAT release checkpoints (e.g. `v1.0.3-uat` -> `72903f1`) | Used to pin Vercel `/version.json` and signed Android APK builds |
| **Environments** | **TEST** (`bejrmaqxujrtezgezqiw`) vs **LIVE** (`rptexmtxuiujjyrksbkq`) | All development & UAT target **TEST** only; **LIVE** requires explicit `APPROVE LIVE` |

---

## Batch Infrastructure (`23` Active Batches)

Every center (`TEST Center 1` and `TEST Center 2`) has all **10 official batches** seeded idempotently with `official_v1` rules starting `2026-12-28`, plus active `official_v1` rules on the **3 legacy TEST batches** (`23/23` batches active, `0` missing rules):

| Center | Batches Included | Averages Inclusion | Active Rule Start |
|---|---|---|---|
| **TEST Center 1** (`10000000-...-0001`) | `Sahadev`, `Sahadev Working`, `Nakula`, `Nakula Working`, `Arjuna`, `Arjuna Working`, `Bhima`, `Bhima Working`, `Yudhishthira`, `Brahmacharis` | `Sahadev` & `Sahadev Working` excluded (`exclude_from_averages = true`); other 8 included | `2026-12-28` |
| **TEST Center 2** (`10000000-...-0002`) | `Sahadev`, `Sahadev Working`, `Nakula`, `Nakula Working`, `Arjuna`, `Arjuna Working`, `Bhima`, `Bhima Working`, `Yudhishthira`, `Brahmacharis` | `Sahadev` & `Sahadev Working` excluded (`exclude_from_averages = true`); other 8 included | `2026-12-28` |
| **Legacy TEST Batches** | `TEST Batch A` (Nakula targets), `TEST Batch B` (Nakula targets), `TEST Sahadev` (Sahadev targets) | `TEST Sahadev` excluded; `TEST Batch A` & `B` included | `2026-12-28` (`202612310003`) |

---

## Data & Security Model

- **Core Tables (`29` public tables, all RLS-enabled):**
  - Identity & Scope: `centers`, `batches`, `profiles`, `staff_members`, `invitations`, `devotee_assignments`, `consents`, `login_events`
  - Practice & Scoring: `cards`, `entry_revisions`, `score_rules`, `unlocked_dates`, `center_stats`, `center_stats_dirty`
  - Communications & Ops: `channels`, `announcements`, `announcement_reads`, `audit_log`, `app_config`, `legal_documents`, `rate_limits`
- **Access Rules:**
  - Clients **never** directly write scores, `role`, `status`, `center_id`, `batch_id`, `joined_on`, or `must_change_password`.
  - Staff RPCs verify active staff status, allowed date (`access_until`), and `aal2` TOTP inside Postgres (`private.is_staff_aal2()`).
  - Center in-charges are strictly restricted to `devotee` accounts within their own center.

---

## API & Database RPC Reference

### Edge Functions (`/functions/v1/*`)
All Edge Functions enforce strict origin allow-listing (`https://localhost`, `https://sadhana-mobile.vercel.app`, `https://sadhana-admin-delta.vercel.app`), validate caller JWTs inside the function, and scrub PII from error logs.

| Endpoint | Auth Required | Purpose & Key Responses |
|---|---|---|
| `POST /functions/v1/save-entry` | Bearer JWT (`active` profile) | Saves/completes a daily card (`cardDate`, `payload` with `schema_version: 2`, `markComplete`, `clientVersion`). Returns `200` with server-computed `score` & `version`, `409` on optimistic-lock conflict, `422` on field validation error, `426` on old `schema_version`, `403` on locked/historical/inactive account, `429` on rate limit. |
| `POST /functions/v1/create-account` | Bearer JWT + Staff `aal2` | `action: "create"` creates a confirmed Auth user, `profiles` (`must_change_password = true`), `invitations`, and `devotee_assignments` (rolls back Auth user on failure), returning a one-time random temporary password. `action: "reset_password"` issues a new one-time temp password (`in_charge` scoped to own center `devotee` role). |
| `POST /functions/v1/delete-account` | Bearer JWT + fresh re-auth | Permanently removes caller's account, cards, consents, and personal data (`audit_log` actor anonymized). |
| `POST /functions/v1/send-push` | `x-cron-secret` | Legacy cron endpoint (unscheduled in Release 1; fails closed `403` without secret). |
| `POST /functions/v1/send-reminders` | `x-cron-secret` | Legacy cron endpoint (unscheduled in Release 1; fails closed `403` without secret). |

### Key Postgres RPCs (`public.*`)
`anon` execute is revoked on every function except `public.get_app_runtime_config()`.

| RPC | Caller | Purpose |
|---|---|---|
| `get_app_runtime_config()` | `anon`, `authenticated` | Returns `min_android_code` (`6`), `min_card_schema_version` (`2`), `maintenance_message`, feature switches. |
| `get_my_home_snapshot(p_card_date)` | `authenticated` | **Single-call Home loader**: returns today's lock/edit status, profile, batch rules, saved card, `yesterday_rest` (`sleep`, `wake`, `day_rest`), weekly summary (D1 unfilled-today excluded), center average, and unread update count. |
| `save_sadhana_entry(...)` | `authenticated` | Strict SQL key/type/range validator, optimistic lock (`client_version`), revision history (`entry_revisions`), server scoring, and stale-marking in `center_stats_dirty`. |
| `record_app_open()` / `record_login_event(p_provider)` / `get_my_login_history(p_limit)` | `authenticated` | Updates `last_seen_at`, records rate-limited login events, and reads 12-month sign-in history. |
| `get_staff_dashboard_overview(p_week_start, p_center_id)` | Staff `aal2` | Server-computed `X of Y` participation, 14-day bars, weakest practice, follow-up list with reasons, and `updated_at`. |
| `get_staff_devotees(...)` / `export_staff_devotees_page(...)` | Staff `aal2` | Server-paginated, center-scoped devotee directory with search, status/batch/activity filters, sorting, and CSV export. |
| `get_staff_devotee_detail(p_user_id, p_cards_limit, p_cards_offset)` | Staff `aal2` | Full person profile, 4-week summaries, batch targets, paginated cards with entry/score details, consents, and login history. |
| `staff_actions(...)` / `staff_move_batch(...)` / `admin_migrate_legacy_batch(...)` | Staff / Admin `aal2` | Approve, confirm guardian, suspend/reactivate, unlock date, and move devotees between batches/centers (triggering stats refresh + audit log). |
| `create_announcement(...)` / `sync_posts(...)` | Staff `aal2` / `authenticated` | Publishes text/`https://` updates (blocking real email addresses, phone digit sequences, and HTML) and syncs updates delta-first. |

---

## Official 10-Batch Scoring Rules (`effective_from = 2026-12-28`)

### Weekly Batch Targets
*(Minutes per week unless noted; `Sloka` is weekly count; `Brahmacharis` preaching is `360/day`; `-` hides the item)*

| Batch | Read | SPlec | SMlec | GS/NS | BChari | Seva | Preach | Sloka | Rest | Morning |
|---|---|---|---|---|---|---|---|---|---|---|
| **Sahadev** *(excluded from averages)* | 60 | 60 | - | - | - | 60 | - | 1 | - | - |
| **Sahadev Working** *(excluded from averages)* | 120 | 60 | - | - | - | 120 | - | 1 | - | yes |
| **Nakula** | 150 | 60 | - | - | - | 120 | - | 1 | A | yes |
| **Nakula Working** | 180 | 60 | - | - | - | 120 | - | 2 | A | yes |
| **Arjuna** | 210 | 60 | 60 | 60 | - | 150 | 60 | 1 | B | yes |
| **Arjuna Working** | 300 | 60 | 60 | 60 | - | 150 | 90 | 2 | B | yes |
| **Bhima** | 270 | 60 | 60 | 60 | - | 150 | 60 | 2 | B | yes |
| **Bhima Working** | 300 | 60 | 60 | 60 | - | 150 | 150 | 2 | B | yes |
| **Yudhishthira** | 300 | 90 | 90 | 90 | - | 150 | 150 | 2 | B | yes |
| **Brahmacharis** | 420 | 90 | 90 | - | 270 | 210 | 360/day | 2 | B | yes |

### Daily Marks & Worked Example
- **Sleep (all batches):** before `22:30` = `25`, `22:30–22:44` = `20`, `22:45–22:59` = `15`, `23:00–23:14` = `10`, `23:15–23:29` = `5`, `23:30–23:44` = `0`, then `-5` per 15 min (`23:45` = `-5`, `00:10` = `-10`; times before `12:00` count as after midnight).
- **Day Rest:** Rest A (`<60` = `25`, `60–90` = `20`, `>90` = `0`); Rest B (`<45` = `25`, `45–60` = `20`, `>60` = `0`). `0` = No day rest (`25`); blank = no marks.
- **Morning Program (45/day):** Mangal Aarti `10` + Narasimha Aarti `5` + Tulasi Aarti `5` + Guru Puja `5` + Morning Class `20`.
- **Wake & Chanting:** Configurable via `score_rules` JSON (`wake_bands`, `chanting_bands`); currently empty (`marks not set yet`).
- **Worked Nakula Example:** Sleep `22:30` (`20/25`) + Day Rest `40m` (`25/25`) + Mangal (`10`) + Morning Class (`20`) = **Body `45/50`, Morning `30/45`, Total `75/95`**.

---

## Environment Variables & npm Scripts

### Environment Variables (Never Commit Secrets)
| Scope | Variables |
|---|---|
| **Client-safe (`VITE_*`)** | `VITE_SADHANA_ENV` (`test` / `live`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_GOOGLE_AUTH_ENABLED` (`false`), `VITE_ENABLE_GOOGLE_AUTH` (`false`), `VITE_GIT_COMMIT` |
| **Server / CI Only** | `SUPABASE_SECRET_KEY`, `SUPABASE_TEST_DB_PASSWORD`, `SUPABASE_TEST_POOLER_URL`, `SUPABASE_ACCESS_TOKEN`, `CRON_SHARED_SECRET`, `BACKUP_ENCRYPTION_KEY`, `SADHANA_KEYSTORE_*` |

### Available Scripts
| Command | Purpose |
|---|---|
| `npm run dev:mobile` / `npm run dev:admin` | Start local Vite dev servers (`5173` and `5174`) |
| `npm run verify` | Run lint, typecheck, all workspace tests, static DB check, DB tests, and Vite builds |
| `npm run test:e2e` | Run auth-gate and web security header E2E checks |
| `node --test tests/security/*.test.mjs` | Run all 11 security attack suites |
| `npm run secret-scan` | Scan repo and built outputs for exposed secret patterns |
| `npm run android:doctor` / `android:apk` / `android:install` | Check Android SDK, build debug APK, or install on connected device |

---

## Troubleshooting

| Symptom | Resolution |
|---|---|
| `AUTH_NOT_CONFIGURED` on screen | Create `apps/mobile/.env.local` and `apps/admin/.env.local` with `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY`, then restart Vite. |
| `Please update the app to save your card` (`426`) | Ensure card payload includes `schema_version: 2` (`apps/mobile` `1.0.7` / `versionCode 8`). |
| Admin TOTP setup | Sign in with staff password -> scan QR in Google Authenticator / Authy -> enter 6-digit code. |
| Vercel CLI deploy fails on `--cwd apps/admin` | Deploy from repo root with `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` set. |

---

## Further Documentation

- **Complete Local Setup Guide:** [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md)
- **Status Ledger & Verification:** [docs/FINAL_STATUS.md](docs/FINAL_STATUS.md) · [docs/VERIFY.md](docs/VERIFY.md)
- **Operations & Recovery Runbook:** [docs/RUNBOOK.md](docs/RUNBOOK.md)
- **Handover Pack & Checklists:** [release-pack/README.md](release-pack/README.md) · [release-pack/GUIDE_DEVOTEE.md](release-pack/GUIDE_DEVOTEE.md) · [release-pack/GUIDE_INCHARGE.md](release-pack/GUIDE_INCHARGE.md) · [release-pack/PHONE_UAT_CHECKLIST.md](release-pack/PHONE_UAT_CHECKLIST.md)
- **Open Scoring Questions:** [release-pack/OPEN_SCORING_QUESTIONS.md](release-pack/OPEN_SCORING_QUESTIONS.md)
