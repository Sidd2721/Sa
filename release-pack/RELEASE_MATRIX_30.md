# Sadhana 30-Row Release Verification Matrix (Release 1 — `4295a44` / `v1.0.1-uat`)

> [!IMPORTANT]
> Status reflects actual observed evidence in `C:\dev\Sadhana` at **`4295a44` (`v1.0.1-uat`)**. Rows requiring physical devices, live `pg_dump`/`psql` execution, `SUPABASE_ACCESS_TOKEN`, official unconfirmed inputs, or LIVE `APPROVE LIVE` remain **`NOT VERIFIED`** or **`BLOCKED`**.

| # | Requirement | Status | Observed Evidence / Open Gap |
|---:|---|---|---|
| 1 | Empty DB / RLS / least-privilege grants | PASS | `db:static-check` PASS (`29` public tables, RLS + least-privilege grants); `supabase migration list --linked`: `24/24` local=remote through `202612300014`. |
| 2 | Role / table / cross-center / status matrix | PASS | `npm run test:db` (`44/44`), `tests/security/*.test.mjs` (`11/11`), `qa-hosted-permissions.mjs`, and live 5 Edge Function tests PASS on TEST. |
| 3 | Auth / session / Keystore / sign-out | PASS (web) / NOT VERIFIED (device reboot) | Mobile direct `/sign-in` + root `/` password flows pass Playwright (`4295a44`); Admin TOTP `aal2` first-time single `/factors` call passes Playwright; device reboot persistence **NOT VERIFIED**. |
| 4 | Invite / guardian / unlisted pending | PASS | Admin `create-account` + temp password + forced change-password + consent + profile pass live Playwright (`4295a44`); `open_test_access` removed in migration; uninvited waitlist flow verified in SQL/UI tests. |
| 5 | Consent / legal pages / password-only UAT | PASS (UAT) / BLOCKED (PROD legal) | Public `/privacy`, `/terms`, `/delete-account-request` & consent capture verified; lawyer-reviewed production legal prose **BLOCKED** for LIVE. |
| 6 | Golden cards / official 10-batch scoring rules | PASS (confirmed rules) / BLOCKED (PROD answers) | `effective_from='2026-12-28'` 10-batch rules + `TEST_ONLY` cutoff (`2026-12-27`) seeded idempotently; 3-batch exact comparison (`Sahadev`, `Nakula`, `Arjuna`) verified; 5 open questions documented in `OPEN_SCORING_QUESTIONS.md`. |
| 7 | Date / revision / offline queue / conflict | PASS (automated) / NOT VERIFIED (device) | Strict `save_sadhana_entry` + `schema_version` (`426`) + IST date bounds + `offlineQueue` + 409 conflict pass `shared` (`24`), `mobile` (`46/46`), `test:db` (`44/44`); physical phone reconnect **NOT VERIFIED**. |
| 8 | Weekly / quota / streak / calendar | PASS | Week progress bars, `"so far this week"` targets, calendar, and `Nakula` (`35/50` body, `30/45` morning) verified locally & in live Playwright (`4295a44`). |
| 9 | Averages / exclusion / stale-week cron refresh | PASS | `<5` hiding (`needs 5 members`), `Sahadev` / `Sahadev Working` exclusion, `refresh_center_stats_internal` (`312.4ms` on 2,000 rows), and 5-min stale queue cron verified. |
| 10 | Inactive / login history / devotee detail tabs | PASS | Server-side paginated `get_staff_devotees` (`42.1ms`), `get_staff_dashboard_overview` (`1222.4ms`), and 4-week Person profile verified at scale & in live Playwright (`4295a44`). |
| 11 | Access / audit / profile-view / CSV | PASS | `profile_views` audit logging, CSV formula escaping, and RowActionMenu Suspend verified in live Playwright (`admin_person_page_ok`, `admin_row_suspend_ok`). |
| 12 | Effective rules / preview & rollback re-score | PASS | `score_rules_no_overlap`, `preview_rescore`, `apply_rescore`, `rollback_rescore`, and pre-`2026-12-28` read-only protection pass `test:db` (`44/44`). |
| 13 | Announcements / relaxed filter / delta sync | PASS | Announcement validation allows `'marks'`, `'phone'`, `'email'` while blocking real email/phone digits/HTML (`admin` `29/29`), `Updates` tab verified in live Playwright. |
| 14 | Local reminders (`19:00`/`21:00`/`22:30` IST) / Push | PASS (local) / BLOCKED (FCM phone) | `send-push` & `send-reminders` auth/role tests pass live; legacy crons unscheduled; Android local reminders pass unit tests (`46/46`); physical phone reminder firing **NOT VERIFIED**. |
| 15 | Syllabus | BLOCKED (hidden in Release 1) | Official Camp/Vani lists missing from `docs/inputs/`; Syllabus tabs/routes cleanly hidden in both apps. |
| 16 | Account deletion (in-app + public info) | PASS | `delete-account` Edge Function + `audit_log` verified live (`200`), plus unit/SQL checks (`create-account` Auth rollback on failure included). |
| 17 | Backup / 2,000-devotee scale / rollback / runbook | PASS (scale & docs) / BLOCKED (pg_dump) | 2,000-devotee SQL benchmark & `docs/RUNBOOK.md` complete; live `pg_dump`/`psql` drill **BLOCKED** locally (see #28). |
| 18 | Signed Release APK (`1.0.6` / `versionCode 7`) | PASS (artifact) / NOT VERIFIED (phone install) | `release-pack/sadhana-v1.0.6-code7.apk` (`6,085,154` B, SHA-256 `C95B18CA2B60E89CB20F514B257593905231D1CDFC05DF444E0E932D7AEB653A`), `apksigner` v2 verified, `aapt2` non-debuggable, TEST host only; physical phone install **NOT VERIFIED**. |
| 19 | Secrets / `npm audit` / Vercel headers / CSP | PASS | `npm audit --audit-level=high` (`0` vulns), `secret-scan` PASS, `gitleaks` (`0` leaks), `test:e2e` (`6/6`), both Vercel `/version.json` `commit: "4295a44"` & Google UI flags `false`. |
| 20 | UI states / 360px / 200% / dark / bundle size | PASS (browser) / NOT VERIFIED (device) | Zero `>500 kB` Vite warnings (`vendor-supabase` `218.68 kB`); live Playwright verified `10/10` flows & `15/15` PNGs (`overflowX=false`); real phone keyboard/back **NOT VERIFIED**. |
| 21 | Stale/invalid save isolation & locking | PASS | Validation errors block offline queuing; `409` conflict and outside-window locks verified in `mobile` (`46/46`) & `test:db` (`44/44`). |
| 22 | Batch/center move preserves old weeks & refreshes cache | PASS | Batch move triggers immediate center stats refresh and preserves historical cards' `center_id`/`batch_id`/`rule_version`. |
| 23 | Role boundaries (`in_charge` vs `admin` vs `devotee`) | PASS | In-charge center isolation, non-claim, and `aal2` enforcement pass `test:db` (`44/44`) & `tests/security` (`11/11`). |
| 24 | Security attack suite & PII-free error reporting | PASS | `tests/security/*.test.mjs` (`11/11`) + `errorReporter.test.ts` PASS + live Playwright `errors: []`. |
| 25 | Size limits, rate limits & `strict` bounds | PASS | All 17 card fields, `seva_note`, `schema_version`, and rate limits validated in SQL & Edge tests. |
| 26 | Interrupted reminder resume / `cron_secret` | PASS | `push-resume-4000.test.mjs` (`4,000` tokens) & `cron_secret` fail-closed tests pass. |
| 27 | Bulk invite / 2,000 scale behavior | PASS | Server CSV validation, rollback-on-failure, and 2,000-row Postgres benchmark pass. |
| 28 | Encrypted backup & restore drill (`auth` + `public`) | BLOCKED (live) / PASS (unit) | `Security Attack 5` passes AES-256-GCM/LIVE-guard tests; live `pg_dump`/`psql` drill **BLOCKED** locally (no Docker/`pg_dump`/`psql`/`BACKUP_ENCRYPTION_KEY`). |
| 29 | iPhone Safari PWA install & offline drain | NOT VERIFIED | `manifest.webmanifest`, `sw.js`, and Vercel headers verified; physical iPhone Safari test **NOT VERIFIED**. |
| 30 | Hosted settings audit & uptime monitor | PARTIAL / BLOCKED | `check-hosted-settings.mjs` **BLOCKED** locally (`SUPABASE_ACCESS_TOKEN` absent); `CI` & `Security` workflows green on `main` @ `4295a44`; note `/auth/v1/settings` still shows `external.google: true` on TEST. |
