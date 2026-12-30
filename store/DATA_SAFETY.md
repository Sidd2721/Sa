# Google Play Data Safety Answers — Sadhana

> [!NOTE]
> All answers below reflect the **actual implemented schema, Edge Functions, Android manifest, and client storage** in this repository (`supabase/migrations/`, `supabase/functions/`, `apps/mobile/`). Where a feature is unconfigured or blocked (e.g., FCM push, native Google OAuth, Sentry), that status is stated explicitly.

## 1. Overview Questions

- **Does your app collect or share any of the required user data types?** **Yes**
- **Is all of the user data collected by your app encrypted in transit?** **Yes** (HTTPS/TLS for all Supabase Auth, database RPC/REST, Edge Function, and Cloudflare Turnstile requests; `INTERNET` permission only).
- **Do you provide a way for users to request that their data is deleted?** **Yes**
  - **In-app path:** `/delete-account` (accessible from Settings) and backed by the `delete-account` Edge Function + `delete_my_account()` SQL RPC.
  - **Verification:** Requires active re-authentication (email password or Google re-auth token) and explicit confirmation.
  - **Effect:** Deletes the user's `auth.users` account and cascades personal rows (`profiles`, `cards`, `entry_revisions`, `consents`, `login_events`, `user_days`, `device_tokens`, `syllabus_progress`, `post_ack`, `channel_read`, `devotee_assignments`). The `audit_log` records only an `account_deleted` event with `{"reason": "self_service"}` and stores **no name, email, or personal details**.

## 2. Data Types Collected

| Play Data Safety Category | Specific Data Type | Collected? | Shared? | Required or Optional | Purpose & Implementation Reference |
|---|---|---|---|---|---|
| **Personal info** | Name (`profiles.full_name`) | Yes | No (visible only to authenticated user & authorized center staff at `aal2`) | Required | Account profile and center roster (`2..80` chars). |
| **Personal info** | Email address (`profiles.email`, `invitations.email`) | Yes | No | Required | Invited sign-in, password reset, account linking. |
| **Personal info** | Phone number (`profiles.phone`) | Optional | No | Optional | Saved only if user enters a phone number **and** ticks separate `phone_sharing` consent. |
| **Personal info** | Other info: Birth date (`profiles.birth_date`) & Guardian name/contact (`consents`) | Yes | No | Required (guardian fields only if under 18) | Determines under-18 status; under-18 devotees require guardian name/contact for in-charge confirmation before approval. |
| **App activity** | Other user-generated content: Daily sadhana card entries (`cards.entry`, `entry_revisions`), completion state, syllabus progress, post acknowledgements | Yes | No (aggregated center averages exclude batches flagged `exclude_from_averages` and hide averages below 5 eligible devotees) | Required for core app | Core daily practice tracking and server-side scoring (currently `TEST_ONLY` / **BLOCKED** pending `docs/inputs/`). |
| **App info and performance** | Diagnostics / Crash logs (Sentry) | Planned (No PII) | Only if Sentry DSN configured | N/A | `AGENTS.md` strictly forbids sending personal data to Sentry; Sentry is not verified in current build. |
| **Device or other IDs** | Push notification token & SHA-256 token hash (`device_tokens`) | Optional (Android only, when reminders enabled) | Sent via Firebase Cloud Messaging (FCM) only to deliver generic notifications | Optional | Collected only after reminders consent + Android `POST_NOTIFICATIONS` permission grant. Removed on sign-out and deleted if FCM reports an invalid token. **Currently NOT RUN / unconfigured (`google-services.json` absent).** |
| **Security & authentication logs** | Sign-in provider & timestamp (`login_events`) | Yes | No | Required | Security & user-visible Login history (`/settings/history`), retained for 12 months (`prune_old_login_events`). |

## 3. Data Not Collected / Permissions Not Requested

- **Location (Precise or Approximate):** Not collected (`Permissions-Policy: geolocation=()`).
- **Camera / Microphone / Contacts / Photos / Files:** Not requested in `AndroidManifest.xml` (`Permissions-Policy: camera=(), microphone=()`). (Note: staff media upload `sign-media` and Cloudflare R2 are deferred/unimplemented.)
- **Financial info / Health & fitness / Web browsing / Messages:** Not collected. (Announcements are one-way staff-to-devotee broadcasts, not user-to-user messaging.)

## 4. Third-Party Services & Local Storage Behavior

- **Supabase (Auth, Postgres, Edge Functions):** Primary backend data processor; RLS enabled on all 26 public tables.
- **Firebase Cloud Messaging (FCM):** Used solely to deliver Android push notifications (`send-push`, `send-reminders`). Backend enforces a personal-data filter blocking `score`, `percentage`, `marks`, `full_name`, `email`, `phone`, and `birth_date` in announcement pushes, and reminder pushes use generic text (`"Sadhana reminder"` / `"Your daily card is waiting."`).
- **Cloudflare Workers & Turnstile:** Hosts web builds with CSP/HSTS headers (`workers/sadhana-web-worker.ts`) and renders bot protection on auth forms (`TurnstileWidget.tsx`) when `VITE_TURNSTILE_SITE_KEY` is set.
- **Device-local storage:**
  - Android OS auto-backup is disabled (`android:allowBackup="false"` in `AndroidManifest.xml`).
  - Local persistence stores session tokens, user-scoped offline card drafts (`sadhana.offline-queue.v1`), cached announcements (`sadhana.updates.v1`), push token hash (`sadhana.push-token-hash`), and theme choice.
  - Web Service Worker (`apps/mobile/public/sw.js`) caches only same-origin static app shell assets (`sadhana-shell-v1`) and explicitly excludes `/auth/*` and cross-origin Supabase API responses.
