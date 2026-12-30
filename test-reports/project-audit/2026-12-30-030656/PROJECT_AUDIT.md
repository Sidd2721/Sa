# Sadhana Project — Detailed Engineering Audit

**Audit date:** 2026-12-30 03:06 IST  
**Project root:** `C:\Users\avadu\OneDrive\Desktop\Sadhana`  
**Scope:** Local source, local build/test evidence, local Supabase source contracts, Android artifact, and hosted-Test safety gate.  
**Environment boundary:** Sadhana Test only. Live Supabase, production, Play Store, R2, real consumers, and external deployment state were not modified.

## 1. Executive verdict

**Release verdict: NO-GO for hosted Test pilot or production.**

The repository contains a substantial Sadhana implementation and the current local automated gates pass. The source has the intended monorepo structure, server-side card-save boundary, RLS/grant declarations, staff MFA checks, notification workers, Android project, and Test-only CI/deploy workflows.

The project is not yet an independently releasable product because the highest-risk acceptance gates are still unverified or explicitly blocked:

1. Official scoring chart, golden cards, and authoritative Camp/Vani syllabus inputs are absent. Scoring correctly remains `BLOCKED / TEST_ONLY`.
2. Supabase Test deployment and hosted migration history are unavailable. The requested dry-run stops with `LegacyDbConfigIpv6Error` before producing a migration plan.
3. Android native Google sign-in is intentionally not implemented; the current client throws `NATIVE_GOOGLE_NOT_CONFIGURED` on Android.
4. The refresh-token secure-storage boundary exists only as a testable class. Supabase is currently configured with its default persistent browser storage; no Capacitor secure-storage adapter is wired into the live client.
5. Offline card drafts are persisted and user-keyed, but there is no automatic online queue-drain/retry worker. A user must open the card and save again; the requirement calls for retry and synchronization.
6. Mobile announcement list/detail synchronization and acknowledgement hooks are visibly pending. A push tap can navigate to an announcement route, but the route only searches the local cache and does not fetch the missing post from Supabase.
7. No FCM message has been delivered to a physical Android phone. Notifications must remain **NOT COMPLETE**.

The correct status is **local candidate: PARTIAL / TEST_ONLY; hosted Test: BLOCKED; pilot: NO-GO; production: NO-GO**.

## 2. Audit basis and repository integrity

The audit used the project instructions in `AGENTS.md`, the corrections, blueprint, handoff, implementation ledger, permissions matrix, verification documents, input-status document, workflows, migrations, Edge Functions, mobile/admin source, existing final-audit evidence, and the standing execution-plan reference. The Gravitas repository was used only as a process reference; no unrelated code was copied.

Repository facts:

- Sadhana workspace: `C:\Users\avadu\OneDrive\Desktop\Sadhana`.
- Git root resolves to `C:\Users\avadu\OneDrive\Desktop`, not Sadhana.
- Current branch is `main`, not the previously requested `b1`, `b2`, or `b3` branch.
- The Desktop parent repository contains unrelated dirty/deleted/untracked paths. Sadhana appears as an untracked child tree rather than an isolated repository with its own remote.
- No repository remote was available in the inspected Git configuration.
- No destructive Git operation was performed and no parent-repository changes were reset.

This is a release-process blocker: source changes cannot be safely committed or promoted until the owner creates or checks out a clean Sadhana repository/branch.

## 3. Architecture inventory

| Area | Present implementation | Audit status |
|---|---|---|
| Monorepo | npm workspaces: `apps/mobile`, `apps/admin`, `packages/shared`, `supabase` | PASS structurally |
| Consumer app | React + TypeScript + Vite + Capacitor Android | PASS build; runtime partial |
| Admin app | React + TypeScript + Vite + Supabase Auth/MFA boundary | PASS build; live surface partial |
| Shared logic | IST/date helpers, validation, route/auth contracts, scoring-test-only helpers | PASS tests; production scoring blocked |
| Database | 15 ordered migration files, 26 public tables, private schema/helpers, RLS/grants | PASS source/static; hosted unverified |
| Edge Functions | `save-entry`, `delete-account`, `send-push`, `send-reminders` plus `_shared` | PASS source contracts; hosted unverified |
| Android | Capacitor project, package `org.sadhana.app`, min SDK 26, target SDK 36 | PASS debug build; release/FCM unverified |
| CI | Push/PR verification workflow; manual Test deploy and Android workflow | PASS source; GitHub secrets unverified |
| Web deployment | Cloudflare Worker workflow/source | NOT deployed |
| Notifications | Capacitor plugin, token RPCs, FCM HTTP v1 workers, cron migration | Source present; delivery NOT COMPLETE |

Database inventory from source/static inspection:

- Migration files: 15, through `202612300004_final_audit_fixes.sql`.
- Public tables detected: 26.
- Tables include centers, batches, score rules, profiles, staff, assignments, cards, revisions, user days, legal documents, consents, login events, posts/channels, acknowledgements, device tokens, push runs, notification deliveries, audit log, profile views, syllabus, and stats.
- Static result: all 26 public tables have RLS enabled and explicit grants.
- Edge Function directories: 5 including `_shared`; deployable functions are `save-entry`, `delete-account`, `send-push`, and `send-reminders`.

## 4. Verification evidence

### 4.1 Current local gates

The following commands were rerun during this audit:

| Command | Result | Evidence |
|---|---|---|
| `npm run verify` | PASS | lint, typecheck, 28 application/shared tests, 19 database contract tests, 26-table static RLS/grant check, and admin/mobile production builds |
| `npm run test:e2e` | PASS | 2/2 contract tests: gate ordering and web security headers |
| `npm run secret-scan` | PASS | no private-value patterns found in scanned source/build output |
| `npm audit --audit-level=high` | PASS | 0 vulnerabilities; registry access required approved network retry |
| Admin Vite build | PASS | generated production `apps/admin/dist` |
| Mobile Vite build | PASS | generated production `apps/mobile/dist` |
| Android debug artifact | PASS from prior final-audit run | package and target SDK verified; emulator cold start captured |

The Vite build emits a non-failing bundle-size warning: the minified admin/mobile JavaScript chunks are above 500 kB. This needs performance follow-up but is not currently a security failure.

### 4.2 Local runtime evidence

The prior local runtime journey against the isolated Sadhana Docker stack recorded:

- Synthetic devotee login after TEST_ONLY seed repair: PASS.
- Profile/account-state lookup: PASS.
- Server-side `save_sadhana_entry`: PASS with `state=saved`, version 1, and complete-card state.
- Repeated identical save: PASS/idempotent.
- Stale changed save: PASS/structured conflict; no overwrite.
- `record_app_open` and streak RPC: PASS.
- Own-card read: PASS.
- Cross-user card read: denied/empty as expected.
- Anonymous profile access: HTTP 401.
- Pending, suspended, expired, under-18, in-charge, and admin fixtures: present and state-locked as designed.
- AAL1 staff access: denied as required.

This evidence is local only. It is not evidence that hosted Test has the same schema, data, RLS behavior, or functions.

### 4.3 Hosted Test gate

Configured Test project ref: `bejrmaqxujrtezgezqiw`.

Read-only host reachability passed. Unauthenticated `/auth/v1/health` and `/rest/v1/` returned HTTP 401, proving the endpoint was reachable without printing or using a key in the request.

The exact requested command was attempted:

```text
supabase db push --dry-run --project-ref bejrmaqxujrtezgezqiw
```

Exact result:

```text
LegacyDbConfigIpv6Error: IPv6 is not supported on your current network
Suggestion: Run supabase link --project-ref bejrmaqxujrtezgezqiw to setup IPv4 connection.
```

No migration plan was produced. No hosted migration, seed, Edge Function, cron, or database write was performed. Hosted migration history could not be read.

## 5. Functional audit by requirement area

### 5.1 Database, authorization, and RLS

Implemented in source:

- RLS is enabled across the 26 public tables in the static checker.
- Explicit least-privilege grants are present.
- Private helper schema and server-side helper functions exist.
- Card/profile/consent/device/post actions use RPC/function boundaries rather than unrestricted client writes.
- Staff access checks active status, access window, center scope, and `aal2`.
- Account linking, guardian confirmation, deletion, assignment movement, unlock, and re-score controls are represented in SQL/contracts.
- Notification runs and delivery evidence have constraints and indexes.

Limitations:

- The full permission-matrix cell-by-cell test gate is not proven against hosted Test.
- Local contract tests do not substitute for a fresh empty-hosted-database reset and pgTAP/security-advisor result.
- Security Advisor/lint on the deployed project was not run.
- The 30-row release matrix remains mostly partial for live/RLS, scale, restore, and operational rows.

### 5.2 Consumer authentication and session

Present:

- Email/password sign-in and sign-up calls are wired to Supabase Auth.
- Password confirmation validation exists.
- Reset-password API call exists.
- Web Google OAuth uses a nonce and redirect flow.
- Supabase session persistence and refresh are enabled.
- Local and all-device sign-out scopes are represented.
- Embedded-browser detection and “Open in Chrome” UI exist.

Not complete:

- Android-native Google picker/sign-in is not implemented. `configuredAuthClient()` throws `NATIVE_GOOGLE_NOT_CONFIGURED` for the native provider.
- Android OAuth client, SHA fingerprint, Capacitor native adapter, and final redirect allow-list are missing.
- The `SessionStore` class has an abstract secure-storage API and an `androidBackupExcluded` test flag, but the actual Supabase client still uses default `persistSession` storage. No native secure-storage adapter is wired into `createClient()`.
- Real verification email, reset email, Google login, and session recovery on a real Android phone were not run.

### 5.3 Route guard and account states

The pure route guard test passes the intended order:

`sign-in → consent → profile → guardian → pending/blocked → reminder explanation → Today`.

However, `App.tsx` handles `/announcements`, `/syllabus`, `/delete-account`, and `/settings` before the gate is evaluated. This means a direct URL can bypass the stated universal startup gate. Privacy and Terms are appropriate public routes; the other routes should be explicitly reviewed and guarded.

Pending, suspended, blocked, expired, and under-18 lock messages are implemented and locally exercised. The full E2E gate-path run requested by the master prompt was not completed against a real browser and hosted database.

### 5.4 Profile, consent, guardian, and history

Implemented:

- Name, birth date, computed age, optional phone, and separate phone-sharing consent RPC path.
- Guardian request submission for under-18 users.
- Versioned legal/privacy/terms consent structure.
- Reminder explanation and consent state.
- App-open recording and last-seen fields.

Incomplete:

- Settings displays “Login history hook pending”; no complete `useLoginHistory` data hook is wired.
- The legal pages still contain owner-facing pending-publication language and require organization entity, grievance contact, and lawyer-reviewed final text.
- Real email and guardian-link timing tests are not complete.

### 5.5 Daily card, scoring, and progress

Implemented and locally verified:

- Client cannot directly write a score.
- `save-entry` authenticates, validates, enforces date windows, uses server-side save RPC, handles version conflicts, and is idempotent.
- India-time helpers, editable windows, last-entry tracking, revisions, progress/calendar hooks, quota, streak, and cross-user isolation are present.
- Repeat save and stale-save regression coverage passes.

Blocked:

- `docs/inputs/` contains only a README. The official chart, per-batch dated rules, bands, targets, partial-mark policy, golden cards, and syllabus are missing.
- Scoring remains explicitly `TEST_ONLY / BLOCKED`; no production score is certified.
- Every golden card cannot be compared because no golden-card set exists.
- No mid-week, boundary, wrong-clock, or full UI scoring acceptance suite has been run against official inputs.

### 5.6 Offline and recovery

Implemented:

- Card drafts are stored in a versioned persistent local queue.
- Queue items are keyed by user ID and are not silently deleted.
- The UI explicitly says “Saved on this phone, not yet sent.”
- Sign-out warns when unsent items exist.
- Unit tests cover persistence and user isolation.

Defect:

- There is no automatic queue-drain on `online`, app start, foreground resume, or session restoration. `markAttempt()` exists, but no production path invokes it to retry queued cards. A queued card is only removed after a later explicit save response. This does not satisfy “retry” and “offline then online synchronization” as an end-to-end feature.

### 5.7 Admin dashboard

Implemented:

- Separate admin app with no public sign-up flow.
- Password sign-in followed by TOTP challenge/verification.
- `current_staff_context` preserves admin vs in-charge role after MFA.
- 30-minute idle guard source and tests exist.
- Live summary, center, batch, profile, card, and staff-reference reads are wired when not in preview mode.
- Announcement RPC supports organization, center, and batch targeting; in-charge center scope is enforced in SQL.
- Preview mode is visibly labeled `TEST_ONLY`.
- Notification stats distinguish sent, reached, failed, seen, and acknowledged evidence fields.

Incomplete:

- Several staff actions remain preview-only or visibly blocked instead of fully live.
- Full live devotee/profile/audit/syllabus/rescore workflows are not verified end-to-end.
- Live dashboard data was not connected to hosted Test in this audit.
- Full AAL2 admin/in-charge synthetic workflow was not completed because the local fixtures did not have a real Auth MFA factor.

### 5.8 Notifications / FCM

Source implementation present:

- Capacitor Push Notifications plugin and Android `POST_NOTIFICATIONS` permission.
- Device token hashing, registration, refresh listener, server registration RPC, and logout unregister path.
- FCM HTTP v1 service-account authentication in Edge Functions only.
- Cron-shared-secret protection for scheduled functions.
- Announcement audience targeting by organization/center/batch.
- Reminder slots mapped to 19:00, 21:00, and 22:30 IST.
- Completed-card suppression, invalid-token deletion, delivery failure evidence, paging, retries, and duplicate-run protection.
- Generic push text avoids names and scores.

Not proven / concerns:

- No `FIREBASE_SERVICE_ACCOUNT_JSON` was configured or used in this audit.
- No `google-services.json` was available for the Android project, so native FCM registration is not delivery-proven.
- No physical Android phone was available.
- Foreground, background, and closed-app receipt were not tested.
- Tap navigation is implemented, but mobile announcement detail has no live fetch hook. A tapped post absent from `localStorage` renders “Announcement not loaded.”
- Both announcement and reminder worker recipient queries currently require `profiles.reminders_enabled = true` and consent kind `reminders`. The product requirement says “notification consent”; the schema has no distinct announcement-notification consent. This needs an explicit product/privacy decision or a separate consent kind before release.
- `verify_jwt=false` is intentional for cron, but this increases the importance of correct `x-cron-secret` and staff bearer validation in hosted configuration.

Notification status: **NOT COMPLETE** until a real Test admin announcement is received on a physical consumer Android phone and foreground/background/closed-app evidence is recorded.

### 5.9 Android and release

Present:

- Capacitor Android project generated.
- Package: `org.sadhana.app`.
- Min SDK: 26.
- Compile SDK: 37.
- Target SDK: 36.
- Debug APK built and cold-started on the local emulator.
- Manual Test-only Android workflow exists for signed APK/AAB artifacts and requires Test client/signing secrets.

Not complete:

- No physical-device installation or push verification.
- No signed release AAB was produced in this audit.
- Release keystore and Play Console evidence are absent.
- Firebase Android configuration and native Google OAuth remain missing.
- Minimum-version screen/remote enforcement and Play closed-test evidence are not complete.

Current local debug APK:

`C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk`

SHA-256:

`82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56`

Emulator evidence:

`C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\android\05-final-audit-target36-cold-start.png`

This APK is a local debug candidate and is not proof of hosted-Test connectivity or FCM delivery.

## 6. Findings and recommended disposition

| ID | Severity | Finding | Evidence | Required action |
|---|---|---|---|---|
| F-01 | Blocker | Hosted Test is not linked/deployed | Supabase dry-run stops with `LegacyDbConfigIpv6Error`; no hosted migration plan | Provide Test DB Connect/IPv4 configuration and Test-scoped CLI access; rerun migration list, dry-run, reviewed push, and function deploy |
| F-02 | Blocker | Official scoring and syllabus inputs are absent | `docs/inputs/README.md` is the only input | Add authoritative chart, 5–10 golden cards per batch, partial-mark policy, and Camp/Vani lists; rerun exact scoring table |
| F-03 | High | Android native Google sign-in is not implemented | `NATIVE_GOOGLE_NOT_CONFIGURED` is thrown for native Google | Add Android OAuth client/fingerprint and native adapter; test picker, nonce, redirect/deep link, linking, and recovery on device |
| F-04 | High | Secure Android refresh-token storage is not wired | `SessionStore` is not used by `getSupabaseClient()`; client uses default persistence | Integrate approved Capacitor secure storage, exclude its data from Android backup, test restart/offline/local/all-device sign-out |
| F-05 | High | Offline queue does not automatically retry/sync | Queue persistence exists, but no queue-drain caller exists | Add foreground/app-start/online queue drain with conflict handling, backoff, user isolation, and regression tests |
| F-06 | High | Push tap can open an unavailable announcement | `AnnouncementScreen` only reads local cache; live `useAnnouncement` is explicitly pending | Add authenticated live fetch by post ID, cache it user-scoped, record seen/acknowledged state, and test cold-start tap |
| F-07 | High | Universal route guard is bypassable | `/announcements`, `/settings`, `/syllabus`, and `/delete-account` are handled before gate evaluation | Restrict public routes to privacy/terms and apply the required gate order to all account routes |
| F-08 | Medium | Login history UI is not connected | Settings explicitly says `useLoginHistory` is pending | Add hook with loading/empty/error/offline states and 12-month behavior; test RLS |
| F-09 | Medium | Admin live surface is partial | Many staff actions remain preview/blocked; no hosted AAL2 journey | Complete or explicitly scope the remaining dashboard actions and run AAL2 in-charge/admin tests |
| F-10 | Medium | Notification consent semantics are ambiguous | Workers filter on reminder consent for announcements too | Define separate notification/announcement consent or document that reminder consent covers all push; update UI, SQL, tests, and privacy copy |
| F-11 | Blocker | FCM delivery is not evidenced | No Firebase backend secret, `google-services.json`, physical phone, or real receipt | Configure Test-only Firebase credentials through secret manager and run the physical-device checklist |
| F-12 | High | Legal/owner inputs remain incomplete | Privacy/Terms show pending publication; SMTP, OAuth, release signing absent | Supply final legal text, grievance contact, OAuth/SMTP/release inputs and repeat manual gates |
| F-13 | Medium | Git isolation is unsafe | Git root is Desktop parent with unrelated dirty state; Sadhana is untracked | Create clean Sadhana repository/branch before committing or deploying |
| F-14 | Low/Medium | Web bundles exceed 500 kB | Vite warning on admin and mobile production builds | Split routes/chunks and rerun performance budget checks |
| F-15 | Medium | Fresh local reset is not independently reproducible here | Docker Linux engine pipe unavailable; clean reset not rerun in this audit | Start Docker Linux engine, run empty reset and pgTAP, preserve logs; do not reset hosted databases |

## 7. Thirty-row release verification matrix

| Row | Criterion | Result |
|---|---|---|
| 1 | Empty DB/RLS/grants | PASS source/static; hosted BLOCKED |
| 2 | Role/table scope, AAL1, account states | PARTIAL; local denial/state tests pass, full live matrix absent |
| 3 | Auth, email, reset, session, sign-out | PARTIAL; real email/Google/device flow absent |
| 4 | Invitation, late linking, unlisted email, guardian | PARTIAL; contracts exist, full journey absent |
| 5 | Legal/versioned consent | PARTIAL; owner legal text pending |
| 6 | Official/golden scoring and TEST_ONLY exclusion | BLOCKED; inputs absent |
| 7 | Edits, revisions, offline, shared phone | PARTIAL; conflict/isolation pass, sync drain absent |
| 8 | Weekly/progress/streak/calendar | PARTIAL; hooks/code present, full multi-card UI run absent |
| 9 | Center averages/exclusions/privacy threshold | PARTIAL; contracts pass, full runtime dataset absent |
| 10 | Inactivity/login history/app-open | PARTIAL; app-open pass, login history hook pending |
| 11 | Access/audit/profile views/CSV | PARTIAL; source/contracts present, full live workflow absent |
| 12 | Historic rules/rescore | PARTIAL; official chart and hosted run absent |
| 13 | Posts/timing/edit/delete/ack/sync/media | PARTIAL; create/stats source path, mobile sync/ack pending |
| 14 | Real push/reminders/suppression/dedupe | BLOCKED; no physical delivery |
| 15 | Syllabus | BLOCKED; official lists absent |
| 16 | Account deletion | PARTIAL; contracts pass, full hosted isolation drill absent |
| 17 | Restore/load/rollback/runbook | BLOCKED; no restore/load drill |
| 18 | Signed AAB/SDK/min version/PWA | PARTIAL; debug SDK/emulator pass, signed release absent |
| 19 | Repository/history/bundle/dependency/security headers | PARTIAL; scan/audit/headers pass, Git isolation and bundle warning remain |
| 20 | Screens/responsive/accessibility | PARTIAL; screens/build pass, comprehensive accessibility run absent |
| 21 | Repeated/stale save | PASS locally |
| 22 | Historic weeks/assignment moves | PARTIAL; SQL/contracts present, runtime journey absent |
| 23 | In-charge boundaries | PARTIAL; code/AAL1 denial pass, AAL2 scope run absent |
| 24 | Attack tests/no high/critical | PARTIAL; static/contracts pass, no independent penetration run |
| 25 | Size/rate limits | PARTIAL; limits exist, 2,000-user query/load run absent |
| 26 | Interrupted reminder resume | PASS source-level; provider interruption not run |
| 27 | 2,000 bulk invites | PARTIAL; code/limit exists, runtime scale test absent |
| 28 | Restore/deleted accounts | PARTIAL; constraints/contracts exist, restore drill absent |
| 29 | Offline web/iPhone owner test | BLOCKED; owner device test absent |
| 30 | Failed/missed job alerts | BLOCKED; hosted cron/Vault/monitoring not deployed |

## 8. Required owner action plan

### Before any hosted deployment

1. Create a clean Sadhana Git repository and requested working branch.
2. Add the official score chart, golden cards, and syllabus inputs under `docs/inputs/`.
3. Configure Test-only secrets through GitHub Environment/approved secret manager. Do not paste secret values into chat or source. Required names include the Test Supabase access/DB credentials, client URL/key, cron secret, Firebase backend service account, Android OAuth/Firebase configuration, and release signing values.
4. Resolve the Supabase IPv4/linking issue and run migration history plus `supabase db push --dry-run --include-all`.
5. Review the dry-run output before applying migrations or deploying functions.

### Before pilot acceptance

1. Wire Android secure storage and native Google OAuth.
2. Implement automatic offline queue synchronization and conflict recovery.
3. Complete mobile announcement fetch, cache, seen, and acknowledgement hooks.
4. Resolve route-guard coverage and login-history gaps.
5. Deploy Test migrations/functions and create synthetic consumer/admin/in-charge AAL2 accounts.
6. Send an actual Test announcement to a physical Android debug APK and record foreground, background, closed-app, tap, failure, duplicate, consent, and completed-card suppression evidence.

### Before production

1. Replace TEST_ONLY score/syllabus fixtures with owner-approved inputs and pass every golden card exactly.
2. Complete SMTP, legal, OAuth redirect, release signing, Play closed testing, Cloudflare deployment, and operational restore/load/alert drills.
3. Run the complete 30-row matrix against a fresh candidate and publish the final evidence bundle.

## 9. Evidence files

- [Detailed hosted-Test deployment report](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\hosted-test-deployment\2026-12-30-024202\REPORT.md)
- [Previous final audit report](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\full-review\2026-12-30-022317\REPORT.md)
- [Bug and fix ledger](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\full-review\2026-12-30-022317\BUGS.md)
- [Evidence ledger](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\full-review\2026-12-30-022317\EVIDENCE.md)
- [Release matrix](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\full-review\2026-12-30-022317\RELEASE_MATRIX.md)
- [FCM physical-device checklist](C:\Users\avadu\OneDrive\Desktop\Sadhana\docs\MANUAL_TESTS_FCM.md)
- [Current APK](C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk)

## Final conclusion

The project has a credible local engineering foundation and reproducible automated source checks. It should not be represented as fully complete. The remaining blockers affect authentication, data synchronization, scoring correctness, hosted deployment, and real notification delivery. The next safe milestone is a Test-only deployment after the IPv4/credential gate is resolved, followed by the physical Android notification workflow and the missing input-driven scoring acceptance suite.

