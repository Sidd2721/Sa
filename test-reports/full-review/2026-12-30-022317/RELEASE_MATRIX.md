# 30-row release verification matrix

| Row | Criterion | Result | Evidence / blocker |
|---|---|---|---|
| F01 | DB replay/RLS/grants | PASS local / BLOCKED hosted | 26 tables, RLS off none, static check and local RLS journey pass; hosted reset not run. |
| F02 | Role/table scope, AAL1, pending/suspended/expired | PARTIAL | Local state and AAL1 denial pass; full matrix cells and AAL2 scoped sessions not complete. |
| F03 | Auth/email/reset/session/signout | PARTIAL | Local email login/session works; real reset email, Google and phone signout journey not run. |
| F04 | Invitations/late linking/unlisted/guardian | PARTIAL | Contract coverage exists; full local synthetic journey and email-link timing not completed. |
| F05 | Legal/versioned consent | PARTIAL | Versioned consent code/migrations exist; owner legal inputs remain bracketed. |
| F06 | Official/golden scores/TEST_ONLY exclusion | BLOCKED | `docs/inputs/` has only README; score output remains BLOCKED/TEST_ONLY. |
| F07 | Edits/revisions/offline/shared-phone | PARTIAL | Idempotency/conflict and queue isolation pass; shared-phone offline sync not end-to-end. |
| F08 | Weekly/progress/streak/calendar | PARTIAL | Live mobile hooks added and local RPCs pass; full UI journey not run with multiple historical cards. |
| F09 | Center averages/exclusions/under-five/filled X/Y | PARTIAL | Contracts and guards pass; no full five-plus-member runtime dataset. |
| F10 | Inactivity/history/login | PARTIAL | `record_app_open` local pass; 12-month history UI/runtime not fully exercised. |
| F11 | Access/audit/profile views/CSV | PARTIAL | Contract/code exists; full live dashboard workflow not verified. |
| F12 | Rules/historic/rescore | PARTIAL | Historic-rule code/contracts exist; official chart and live rescore remain blocked. |
| F13 | Posts/timing/edit/delete/ack/sync/media | PARTIAL | Announcement create/stats path wired; full live staff/feed/media workflow not verified. |
| F14 | Real push/reminders/suppression/dedupe | BLOCKED | Worker code hardened; Firebase credentials and physical delivery evidence absent. |
| F15 | Syllabus | BLOCKED | Official Camp/Vani inputs absent. |
| F16 | Deletion | PARTIAL | Re-auth/account-delete contracts pass; full local deletion/isolation journey not rerun. |
| F17 | Restore/load/rollback/runbook | BLOCKED | Existing stack not clean-reset by CLI due project-name mismatch; no restore drill. |
| F18 | Signed AAB/sdk/min version/PWA | PARTIAL | Debug APK target SDK 36 and emulator cold start pass; signed AAB/Play release not run. |
| F19 | Repo/history/bundle/dependency/security headers | PARTIAL | Secret scan, npm audit and headers pass; bundle >500 kB warning remains. |
| F20 | Screens/responsive/accessibility | PARTIAL | Plain screens/build pass; comprehensive screenshot/accessibility matrix not rerun. |
| F21 | Stale/repeated save/late inactivity | PASS for save cases | Local repeated/stale save evidence passes; late inactivity not full UI-tested. |
| F22 | Historic weeks/moves | PARTIAL | Assignment/rule contracts exist; multi-week move runtime not executed. |
| F23 | In-charge boundaries | PARTIAL | Authorization code/contracts and AAL1 denial pass; AAL2 in-charge publish/readback needs MFA fixture. |
| F24 | Attack tests/no high/critical | PARTIAL | RLS/static/security contracts, secret scan and audit pass; no independent penetration run. |
| F25 | Size/rate limits | PARTIAL | Payload limits and batch caps exist; 2,000-user load/query-plan run not done. |
| F26 | Interrupted reminders resume | PASS source-level | Resumable workers and delivery dedupe implemented; no provider interruption test. |
| F27 | 2,000 bulk invites | PARTIAL | Bulk invite code/limit exists; actual 2,000-row runtime test not run. |
| F28 | Restore/deleted accounts | PARTIAL | Delete constraints/contracts exist; restore/deleted-account drill absent. |
| F29 | Offline web/iPhone owner | BLOCKED | Owner device/manual coverage unavailable. |
| F30 | Failed/missed job alerts | BLOCKED | Hosted cron/Vault/monitoring not deployed or verified. |

Overall: **NO-GO**.
