# Privacy, Terms & Permission Alignment Audit

This document checks that the app's UI wording, Android manifest permissions, browser headers, local storage, and store documentation match the **exact implemented behavior** of the repository.

## 1. Legal Pages (`/privacy`, `/terms`) and Consent Gate

| Area | Current Implementation | Honest Status |
|---|---|---|
| Legal document storage | `public.legal_documents` table (`privacy`, `terms`) with version tracking (`v1` / `TEST_ONLY-1` in `supabase/seed.sql`). Re-consent is triggered when `legalConsentVersion !== requiredLegalConsentVersion` (`packages/shared/src/auth.ts`). | Implemented in schema & gate logic; live Test DB not yet deployed. |
| Mobile `/privacy` & `/terms` routes | Rendered publicly without requiring sign-in (`apps/mobile/src/App.tsx`). `@mobile-ui` removed raw `[Organization name]` / `[grievance email]` bracket placeholders from UI copy and states plainly that owner organization name, grievance contact, and lawyer-reviewed legal text are pending. | **BLOCKED for production:** Owner must supply organization name, grievance email, and lawyer-reviewed Privacy Policy & Terms text before release. |
| Consent checkboxes | `privacy` and `terms` consent required to proceed; `reminders` consent is optional (`apps/mobile/src/screens/GateScreens.tsx`); `phone_sharing` consent on Profile is optional and unticked by default. | Matches backend `consents` rules (`CORRECTIONS.md` C6). |
| Under-18 guardian consent | Devotee enters guardian name and contact; only an active staff member (`aal2`) can confirm it in the database (`CORRECTIONS.md` C6, T13). | Enforced in DB & gate flow. |

## 2. Permissions & Device Capabilities

| Permission / Capability | Where Declared / Used | Exact Behavior |
|---|---|---|
| `android.permission.INTERNET` | `apps/mobile/android/app/src/main/AndroidManifest.xml` | Required for Supabase Auth, card sync (`save-entry`), updates sync, and account deletion. |
| `android.permission.POST_NOTIFICATIONS` | `AndroidManifest.xml` + `apps/mobile/src/notifications/pushRegistration.ts` | Requested **only** on Android and **only** after the user is `active` and has granted `reminders` consent (`useSession` in `apps/mobile/src/data/hooks.ts`). Creates notification channel `sadhana-announcements`. **NOT RUN** on a physical Android phone; `google-services.json` is absent. |
| `android:allowBackup="false"` | `AndroidManifest.xml` | Excludes app data and refresh tokens from Android OS backup (`SessionStore.androidBackupExcluded = true`). |
| `Permissions-Policy` (Web) | `workers/sadhana-web-worker.ts` | Explicitly disables `camera=()`, `microphone=()`, and `geolocation=()`. |
| Offline local storage & SW cache | `offlineQueue.ts`, `updatesCache.ts`, `apps/mobile/public/sw.js` | Offline drafts are keyed by `userId` (`sadhana.offline-queue.v1`). Service Worker caches only same-origin app shell files (`sadhana-shell-v1`), skipping `/auth/*` and cross-origin Supabase requests. |
| Embedded browser guard | `apps/mobile/src/App.tsx` + `isEmbeddedBrowser` (`packages/shared/src/auth.ts`) | On web (non-Capacitor), in-app WebViews (`; wv)`, FB, Instagram, Line, etc.) are blocked from sign-in and prompted with **Open in Chrome** to protect OAuth/session security. |

## 3. Wording Rules Verified

- **No invented legal promises:** Privacy/Terms UI and store docs do not invent an organization name, grievance email, or lawyer sign-off.
- **No false push/scoring claims:** Push notifications and production scoring are explicitly documented as **BLOCKED / NOT RUN** until owner Firebase credentials and `docs/inputs/` score chart/golden cards are supplied.
- **No personal data in push or Sentry:** Matches `send-push`, `send-reminders`, and `AGENTS.md`.
