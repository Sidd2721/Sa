# Sadhana Refreshed 30-Row Release Verification Matrix

> [!IMPORTANT]
> Status reflects actual observed evidence in `C:\dev\Sadhana` as of **2026-12-30**. Rows requiring hosted TEST execution, official `docs/inputs/`, live Vercel URLs, `google-services.json`, or physical devices are marked **`BLOCKED`** or **`NOT VERIFIED`**.

| # | Requirement | Status | Observed Evidence / Open Gap |
|---:|---|---|---|
| 1 | Empty DB / RLS / least-privilege grants | PARTIAL | `check-database.mjs` PASS across all 28 public tables; `0001`..`202612300004` untouched, `202612300005` added. Live `supabase db reset` / hosted TEST push **BLOCKED** (Docker offline + rotated DB password needed). |
| 2 | Role / table / cross-center / status matrix | PARTIAL | `npm run test:db` (24/24) + `tests/security/*.test.mjs` (7/7) pass locally; live hosted execution **BLOCKED** on Phase 1 push. |
| 3 | Auth / session / Keystore / sign-out | PARTIAL | `@capgo/capacitor-social-login` SHA-256 nonce + `SadhanaSecureStoragePlugin.java` + `sessionStore.ts` pass `apps/mobile` (20/20); live Google OAuth & device reboot **BLOCKED** / **NOT VERIFIED**. |
| 4 | Invite / guardian / unlisted pending | PARTIAL | `T10`–`T13` SQL + `PendingScreen` uninvited message + `staff_bulk_invite` tested locally; live invite/approval test **BLOCKED** on Phase 1 push. |
| 5 | Consent / legal pages / `token_hash` email | PARTIAL | Public `/privacy`, `/terms`, `/auth/confirm`, `/reset-password` + `useSaveConsent` pass unit/e2e tests; official legal texts & Resend SMTP domain **BLOCKED**. |
| 6 | Golden cards / production scoring rules | BLOCKED | Official score chart & golden cards missing from `docs/inputs/`; `VITE_SADHANA_ENV=live` refuses build while `TEST_ONLY` rules exist. |
| 7 | Date / revision / offline queue / shared phone | PASS (local) / NOT VERIFIED (device) | `offlineQueue.ts` + `23:59`/`00:00` IST year-end + two-phone 409 conflict + outside-window `lockedReason` pass (`shared` 17/17, `mobile` 20/20); physical reconnect **NOT VERIFIED**. |
| 8 | Weekly / quota / streak / calendar | PASS (local) | `shared` (17/17) + `test:db` (24/24) verify streak, quota, and calendar month/year-end logic. |
| 9 | Averages / exclusion / `Filled X of Y` | PASS (local) | `shared` (17/17) + `test:db` (24/24) verify `< 5` hiding, `Sahadev` exclusion, and `refresh_center_stats`. |
| 10 | Inactive / login history / devotee detail tabs | PARTIAL | `get_staff_inactive_devotees`, `get_my_login_history`, `get_staff_devotee_detail` + UI wired & tested (`admin` 10/10, `test:db` 24/24); live hosted exercise **BLOCKED**. |
| 11 | Access / audit / profile-view / CSV | PARTIAL | `get_staff_audit_log`, `profile_views`, CSV parser & formula escaping pass unit/contract tests; live hosted exercise **BLOCKED**. |
| 12 | Effective rules / preview & rollback re-score | PARTIAL | `preview_rescore`, `apply_rescore`, `rollback_rescore` + `score_rules_no_overlap` pass `test:db` (24/24); live hosted exercise **BLOCKED**. |
| 13 | Announcements / delta sync / no media upload | PASS (local) | `get_post_by_id`, `sync_posts`, `https://`-only links, `SafeTextWithLinks`, no media UI pass `test:db` (24/24) & `mobile` (20/20). |
| 14 | Push & reminders (FCM HTTP v1) | BLOCKED (live) / PASS (local) | `send-push`/`send-reminders` + channel `sadhana_updates` + `ic_stat_sadhana.xml` pass local tests; `google-services.json`, FCM SA secret & phone test **BLOCKED**. |
| 15 | Syllabus | BLOCKED (Phase 4 hidden) | Official Camp/Vani lists missing from `docs/inputs/`; Syllabus tabs/routes cleanly hidden in both client apps until official inputs arrive. |
| 16 | Account deletion (in-app + public info) | PARTIAL | `delete_my_account`, `delete-account` Edge Function, `/delete-account`, `/delete-account-request` pass unit/DB tests; live hosted deletion **BLOCKED**. |
| 17 | Backup / k6 load / rollback / runbook | PARTIAL | `backup-db.mjs` (AES-256-GCM), `restore-test-db.mjs`, `k6-card-saves.js`, `ROLLBACK_AND_TEST_CLEANUP.md` ready; live k6 run **BLOCKED**. |
| 18 | Signed AAB/APK / min version / install | BLOCKED | `MinVersionScreen` + `build.gradle` (`1.0.0` / `1`, ProGuard, `usesCleartextTraffic=false`) + release keystore created outside repo; signed APK/AAB blocked on `google-services.json`. |
| 19 | Secrets / `npm audit` / Vercel headers / CSP | PASS (repo/configs) | `npm audit --audit-level=high` (0 vulns), `npm run secret-scan` PASS, `gitleaks git .` (0 leaks, 3 commits), `npm run test:e2e` (3/3 PASS); live Vercel header check **BLOCKED** on deploy. |
| 20 | UI states / responsiveness / accessibility / bundle size | PASS (local) | `npm run build` zero `>500 kB` warnings (`269.51 kB` admin / `232.83 kB` mobile), 5-state hooks, `data-testid`s, Light/Dark theme, Android back/keyboard fixes; real-device audit **NOT VERIFIED**. |
| 21 | Stale or repeated save cannot overwrite; late fill does not change inactive wrongly | PASS (local) | `save_sadhana_entry` idempotency + 409 version conflict + `lockedReason` pass `test:db` (24/24) & `mobile` (20/20). |
| 22 | Batch or center move leaves old weeks and marks correct | PASS (local) | `devotee_assignments` + `cards.center_id`/`batch_id`/`rule_version` pass `test:db` (24/24). |
| 23 | In-charge cannot claim account, raise role, post to batch, or edit syllabus | PASS (local) | `T10`–`T11` + `tests/security/*.test.mjs` (7/7) verify role/center isolation in SQL; live hosted attack run **BLOCKED**. |
| 24 | Every function has attack tests; `SECURITY.md` clean | PARTIAL | `tests/security/attack-suite.test.mjs` (7/7) passes locally; hosted TEST execution of attack suite **BLOCKED** on Phase 1 deploy. |
| 25 | Size limits and rate limits enforced | PASS (local) | `202612300005` DB constraints, text/JSON length caps, and rate limits on save/consent/login history pass `test:db` (24/24) & `tests/security` (7/7). |
| 26 | Interrupted reminder run resumes without duplicates | PASS (local) | `supabase/tests/push-resume-4000.test.mjs` (4,000-token fake-FCM kill/resume test) passes inside `npm run test:db` (24/24). |
| 27 | Bulk invite of 2,000 rows | PARTIAL | `staff_bulk_invite` + Admin CSV dry-run + 100-row wave submit pass unit/DB tests; live 2,000-row SMTP wave test **BLOCKED** on verified Resend domain. |
| 28 | Restore drill: restored user signs in; deleted user stays deleted | BLOCKED | `scripts/backup-db.mjs` + `scripts/restore-test-db.mjs` pass AES-256-GCM/LIVE-guard unit test (`Security Attack 5`); live local Postgres restore drill blocked (Docker Linux engine not running). |
| 29 | Web app installs and works offline, including iPhone (owner check) | NOT VERIFIED | `manifest.webmanifest`, `sw.js` (`no-cache`), `apps/mobile/vercel.json` verified locally; live Safari Add-to-Home-Screen test **NOT VERIFIED** (owner check). |
| 30 | Alerts & uptime monitoring for failed/missed jobs | PARTIAL | `.github/workflows/uptime.yml` (`0 */6 * * *`), `errorReport.ts` (PII-free), `pg_net` 5000ms cron jobs ready; live scheduled job alert trigger **BLOCKED** on Phase 1 deploy. |
