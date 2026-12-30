# Bugs and fixes

## Fixed

| ID | Reproduction / evidence | Root cause | Fix | Retest |
|---|---|---|---|---|
| B01 | Local Auth API returned `invalid_credentials` / `unexpected_failure` for every seeded TEST_ONLY user although SQL could see the rows. | Manual `auth.users` seed omitted GoTrue `instance_id`, string token fields and timestamps. | Seed now initializes the local instance UUID, token strings and `created_at`/`updated_at`; current local fixtures were repaired only in the local container. | Seeded email login and six-account state journey pass. |
| B02 | Authenticated REST reads returned PostgreSQL `42P17 infinite recursion detected in policy for staff_members`. | `staff_members_self_or_admin` queried `staff_members` from its own policy. | Added `private.is_staff_admin()` as a definer helper and replaced the recursive policy. | Local profile/card/RPC journey passes; regression contract added. |
| B03 | Any staff login callback in the admin SPA became `role: admin`. | `apps/admin/src/App.tsx` hard-coded admin after TOTP. | Load `current_staff_context` after MFA and preserve the returned role; local sign-out now calls Supabase local sign-out. | Typecheck/build pass; AAL1 staff is denied by the RPC. AAL2 scoped action remains owner-input blocked. |
| B04 | Mobile Progress and Calendar displayed pending-hook text and only local queued drafts. | Live card-history hooks were missing. | Added `useMyProgress` and `useMyCalendar` with user-scoped RLS reads, weekly totals, quota, streak and server card markers. | Typecheck/build pass; local card/RLS journey supplies server data. |
| B05 | Push/reminder workers used bounded recipient/device queries and treated any existing `push_runs` row as complete. | Single-page `.in(...)` paths and early duplicate return could truncate or strand work. | Added paging/chunking, FCM transient retry, resumable incomplete runs, successful-delivery dedupe and evidence-based count recomputation. | Contract tests pass; no FCM provider run was possible. |
| B06 | Android artifact advertised target SDK 37 despite the plan requiring 36. | `variables.gradle` declared the value but `app/build.gradle` did not consume it. | Wired `defaultConfig.targetSdkVersion` to the declared 36 value. | Final `aapt dump badging` reports `targetSdkVersion:'36'`; APK build passes. |
| B07 | Admin Node tests crashed before running because `import.meta.env` was undefined outside Vite. | Browser-only config access at module load. | Config now falls back to an empty environment object; regression test added. | Admin tests pass 3/3. |
| B08 | First emulator screenshot was blank and installation raced package-service startup. | Harness waited for an ADB transport, not Android boot completion. | Harness rerun waits for `sys.boot_completed=1`; no product code change required. | Final cold-start screenshot shows the sign-in screen. |

## Remaining defects / blockers

- Official score inputs and golden cards are missing; production scoring cannot be enabled or certified.
- FCM is source/infrastructure ready but not delivery-proven. No Firebase server credential was used, no physical device was available, and no notification was sent to a real consumer.
- Native Google Android OAuth, reset email on a real phone, hosted SMTP, release keystore and Play signing remain owner-only work.
- The admin app now has live summary/reference/announcement paths, but the full devotee/profile/audit/syllabus/rescore write surface is not fully live; unsupported paths remain explicitly blocked.
- Clean Supabase reset from empty and hosted Test deployment remain unverified because the available CLI stack does not match the pre-existing Docker project name.
- Bundle-size warnings remain (>500 kB minified JS); this is a performance follow-up, not a security failure.
