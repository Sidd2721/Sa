# Corrections and fixed decisions

The following are carried forward from the supplied execution plan and override
the absent blueprint. They are intentionally not interpreted as score data.

- Every public table has RLS and explicit grants; tests run with auto-expose off.
- Active users may read centers, batches and score rules; writes go through staff
  functions. Staff reads are scoped by role, center and `aal2`.
- `entry_revisions`, `center_stats`, `syllabus_items`, `syllabus_progress`,
  `push_runs`, `user_days` and append-only `audit_log` are required.
- A late invitation may activate only a verified, pending account with no center.
- Devotees cannot insert guardian consent. Staff confirm it and audit the action.
- Full names are trimmed and constrained to 2..80 characters; emails are trimmed,
  lower-cased and unique.
- Deleted post content and media keys are cleared. Delta sync uses
  `greatest(updated_at, publish_at)` with a 60-second overlap and cursor reset on
  center/batch changes.
- Cron functions reject calls without a shared secret and have no user-JWT
  requirement. Reminder slots are 13:30, 15:30 and 17:00 UTC.
- An active in-charge can fill their own card but staff powers require dashboard
  `aal2`. `access_until` applies to staff as well.
- Card date D consists of last night's sleep plus D's wake-up and activities.
  Week is Monday-Sunday. Devotees edit today and the previous two days; an
  in-charge can unlock a date.
- Weekly maximum includes missed past days. `last_entry_date` never moves
  backwards. A card is complete only after the devotee marks it complete and all
  required fields for that batch's chart are present.
- Averages exclude only Sahadev and Sahadev-Working. "Filled X of Y" means at
  least one card in the selected week. Only in-charges/admins mark syllabus
  progress. Sign-in history is retained for 12 months.

## Round 2 status

The repository was empty when this session started. The Android shell, deploy
pipeline, score inputs and cloud credentials are therefore not available yet;
see `docs/HANDOFF.md`.

## Round 2 — T1 reconciliation

These amendments override earlier text and are recorded before the next feature
phase. They do not create score rules or syllabus items.

- T1: create the Capacitor Android shell at the start of B2 so native Google sign-in can be built.
- T2: deploy migrations/functions to TEST from CI in B1; deploy both web apps to preview URLs in B3; test builds never use LIVE.
- T3: B3 includes the manifest, service worker, offline shell, safe update prompt and streak.
- T4: B4 includes devotee center-scores and CSV bulk-invite dry-run with per-row errors.
- T5: typed account-deletion stub hooks exist before D1; B6 implements deletion.
- T6: B5 fills the Updates and Syllabus tabs left empty by B4.
- T7: B2 sets up custom SMTP and documents SPF, DKIM, email rate limits and invite waves.
- T8: every write hook returns `{ run, state, error }` with states `idle | saving | saved | queued | conflict | failed`; reads expose `lockedReason` when applicable.
- T9: the Finisher may add front-end packages only inside allowed paths and must record license/size; CI rejects changes outside those paths.
- T10: an invite may activate only a verified, pending account with no center and never changes an active or suspended account.
- T11: in-charges invite devotees only in their center, post only to their center channel and mark progress only; batch/all-center posts and syllabus items are admin-only.
- T12: emails are trimmed, lower-cased and unique.
- T13: under-18 approval is refused until guardian consent is confirmed; changing birth date reruns the check.
- T14: every card stores the assignment in force on its date; assignments are date-ranged by user, center and batch.
- T15: only the devotee's mark-complete action may complete a card, and the server accepts it only when all required chart fields are present.
- T16: `last_entry_date` never moves backwards.
- T17: streak means consecutive complete cards ending today or yesterday.
- T18: main is protected and a gate is supported by a green CI link in `HANDOFF`; low context stops at a passing commit with handoff notes.

> Note: The earlier `## Round 2 — T1 reconciliation` summary above is superseded by the full Round 2 specification below.

## Round 2 (overrides earlier text)

### ORDER OF WORK
T1  Create the Capacitor Android shell at the start of B2, so native Google sign-in can be built.
T2  From B1, deploy migrations and functions to the TEST project from CI. From B3, deploy both web apps to preview URLs. Test builds point to the TEST project, never to live.
T3  B3 also builds: web manifest, service worker, offline shell, safe update prompt, streak.
T4  B4 also builds: devotee center-scores hook; CSV bulk invite (dry run, per-row errors).
T5  Before D1: provide typed stub hooks for account deletion; B6 implements them.
T6  B5 also fills the Syllabus and Updates tabs that B4 left empty.
T7  B2 also sets up custom SMTP and documents SPF, DKIM, email rate limits and invite waves.

### SCREEN CONTRACT
T8  Every write hook returns `{ run, state, error }`, `state = idle | saving | saved | queued | conflict | failed`. Reads also expose `lockedReason` where a date or account is locked.
T9  The Finisher may add front-end packages to `apps/*/package.json` and must note licence and size in HANDOFF. CI fails a `d*` branch that changes anything outside its allowed paths.

### SAFETY RULES
T10 An invite may activate only a verified account that is pending AND has no center. It never changes an existing active or suspended account.
T11 In-charges invite only the devotee role into their own center, post only to their own center channel, and mark progress only. Batch and all-center posts and syllabus items: admin.
T12 Emails are stored trimmed and lowercase, with a unique constraint.
T13 Approval of an under-18 devotee is refused until guardian consent is confirmed. Changing a birth date re-runs the check.
T14 Store `batch_id` and `center_id` on every card, and keep `devotee_assignments(user_id, from_date, center_id, batch_id)`. Activation requires `joined_on`.
T15 `is_complete` is set by the devotee's "mark complete" and accepted by the server only when all required fields of that batch's chart are present.
T16 `last_entry_date` never moves backwards.
T17 Streak = consecutive complete cards ending today or yesterday (owner may change).

### HOW TO PROVE WORK
T18 Protect `main`. A gate is passed only with a green CI run; put its link in HANDOFF. If your context or usage is running low, stop at a passing commit and write HANDOFF.

### HARDENING & RELEASE REQUIREMENTS (h1 / h2 / h3 / Finisher / Checklist 21–30)

#### Branch h1 (Security Audit & Fixes)
Act as an attacker, then as the engineer who fixes it. Read AGENTS.md, CORRECTIONS.md, PERMISSIONS.md, HANDOFF.md. Branch h1. Use only local and TEST projects.
1. Inventory every table, view, database function, Edge Function, storage bucket, key and public URL, with who may call it. Anything without a reason is removed.
2. Every security definer function: empty search_path, execute revoked from public and anon, role checked inside, caller taken from the token and never from a parameter.
3. For each call, try: no login, devotee, suspended, expired, pending, in-charge of another center, staff without TOTP, admin. Try swapping ids. Write each as a test.
4. Accounts: email confirmation on, redirect allow-list, Android verified app links, refresh token rotation, reset flow, rate limits, CAPTCHA on sign-up and reset, lost-authenticator recovery by a second admin.
5. Abuse limits: length and size caps on every text and JSON field; rate limits on login history, consent and save calls; purge unlisted pending accounts after 30 days.
6. Media: server-chosen random keys, type checked from file content, size caps, no SVG or HTML.
7. Web: CSP, HSTS, frame-ancestors, CORS allow-list including the Capacitor origin, no raw HTML rendering, https links only.
8. Scan repository history, logs and built bundles for secrets. Confirm no test login or bypass exists in a production build. No personal data in logs or Sentry.
DELIVER `docs/SECURITY.md`: finding, severity, reproduction, fix, test name.
GATE: no open high or critical finding; all attack tests run in CI.

#### Branch h2 (Data Rules & Integrity)
Read AGENTS.md, CORRECTIONS.md, HANDOFF.md, docs/inputs. Branch h2. Write the failing test first for each item.
1. `save-entry` is atomic (card, revision, completion, last card date). The client sends the version it edited; a stale save returns a conflict showing both, and nothing is overwritten. A repeated request has no extra effect.
2. Offline queue survives app kill, reboot, app upgrade and token expiry. Version the queued format. Shared phones never cross accounts.
3. Move a devotee between batches and centers: old cards, old weeks, averages and re-score must use the assignment in force on each date.
4. Rule dates: no overlap; a back-dated rule changes nothing until an admin previews and applies a re-score, which is audited and reversible.
5. Time: 23:59 and 00:00 IST, wrong phone clock and time zone, month and year end, joining mid-week, a week with no cards.
6. Generated tests: marks never below 0 or above maximum; totals equal the sum of parts; one rounding rule, applied only for display.
7. Database constraints for every range the server validates.
8. Old app versions keep working after a backend change, or the minimum-version screen appears.
9. A nightly check recomputes a sample of cards and weekly figures and alerts on a mismatch.
GATE: golden cards still match; all tests green; `docs/DATA_RULES.md` states each rule once.

#### Branch h3 (Scale, Push, Backup & Alerts)
Read AGENTS.md, CORRECTIONS.md, HANDOFF.md, docs/RUNBOOK.md. Branch h3. Check current limits in official docs first.
1. Push: FCM HTTP v1 takes one token per request, and Edge Functions have CPU and run-time limits. Send in chunks with limited concurrency, save progress, resume on the next tick, back off on 429 and 5xx, delete unregistered tokens, set the pg_net timeout.
2. Kill a reminder run half way: it must finish later with no duplicates and no one missed. Test with 4,000 tokens against a fake FCM.
3. Seed 2,000 devotees and 730,000 cards. Check query plans for every dashboard and feed query with RLS on; fix slow ones. Paginate everything.
4. Evening peak load test, including all phones syncing after one post; add random delay.
5. Bulk invite 2,000 rows, including bad and duplicate rows, without sending more email than the provider allows.
6. Backup includes sign-in accounts, roles and app data, encrypted, key kept outside GitHub. Restore into TEST and sign in as a restored user. Deleted accounts stay deleted after restore. State in the policy whether media is backed up.
7. Alerts for failed or missed cron runs, function errors, database above 400 MB, egress and email bounces. Prove each fires once.
8. Admin switches to pause push, reminders or sign-up, and a maintenance message.
GATE: measured results written in `docs/RUNBOOK.md`, with the restore and resume tests passing.

#### Finisher / d* Check
Also read CORRECTIONS.md Round 2. Within your allowed paths only, finish and check: save conflict (show both versions in plain words), queued and failed saves, locked date and account, streak, bulk-invite preview and errors, account deletion, app update and maintenance messages. Check each at 360 px, 200% font and slow network. Fix these before cosmetic changes.

#### Release Checklist Rows 21–30
Add these rows. Same evidence rules; GO needs rows 1 to 30 all PASS.
- 21: Stale or repeated save cannot overwrite; late fill does not change inactive status wrongly
- 22: Batch or center move leaves old weeks and marks correct
- 23: In-charge cannot claim an account, raise a role, post to a batch or edit syllabus items
- 24: Every function has attack tests; `SECURITY.md` has no open high or critical finding
- 25: Size limits and rate limits enforced
- 26: Interrupted reminder run resumes without duplicates
- 27: Bulk invite of 2,000 rows
- 28: Restore drill: restored user signs in; deleted user stays deleted
- 29: Web app installs and works offline, including on an iPhone (owner check)
- 30: Alerts fire for a failed and a missed scheduled job
