# Sadhana final audit / fix / retest

Date: 2026-12-30 02:23 IST  
Scope: writable local audit-and-fix stage against `C:\Users\avadu\OneDrive\Desktop\Sadhana`  
Environment: local Docker Supabase Test stack only; Live, hosted Test, R2, Play Store and real consumers were not touched.

## Verdict

**NO-GO for hosted Test, pilot or production.** The local candidate is materially healthier and passes its automated/local checks, but release cannot be claimed because official scoring inputs, real Firebase delivery on a physical Android phone, hosted Test reset/deployment evidence, native Google configuration, and owner-only policy/provider inputs remain unavailable.

## Four required answers

1. **Consumer save + staff readback:** local consumer authentication and server-side card save work. Repeated save is idempotent and stale save returns a structured conflict. An authorized AAL2 staff readback was not completed because seeded staff has no Auth MFA factor; AAL1 staff is correctly refused.
2. **Admin announcement:** live admin summary/reference reads and the announcement RPC/worker path are wired, with center/batch authorization and delivery statistics. A real admin-to-consumer push was **not** proven; Firebase service-account configuration and physical-device receipt are missing.
3. **APK and restart/offline:** final debug APK is [Sadhana-Test-debug-final-audit.apk](C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk), SHA-256 `82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56`. It installs and cold-starts in `Sadhana_Test_Device`; the final screenshot is [05-final-audit-target36-cold-start.png](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\android\05-final-audit-target36-cold-start.png). Offline/reconnect was covered by unit/contract checks, not a signed-in emulator sync journey.
4. **Readiness:** local demo **PARTIAL / TEST_ONLY**; hosted Test **BLOCKED**; pilot **NO-GO**; production **NO-GO**.

## Work completed

- Added live mobile card-history reads for My progress and Calendar through user-scoped RLS reads.
- Fixed the admin role hard-code: successful staff sign-in now loads `current_staff_context` and preserves `admin` vs `in_charge`.
- Added live admin summary/reference loading and a Supabase-backed announcement publish/stats path; unsupported actions remain visibly blocked.
- Fixed staff-members RLS recursion with a narrowly scoped definer helper and regression coverage.
- Fixed local Auth TEST_ONLY seed compatibility (`instance_id`, GoTrue token strings, timestamps).
- Changed notification workers to page recipient/device queries, retry transient FCM errors, resume incomplete `push_runs`, avoid re-sending successful deliveries, remove invalid tokens, and recompute delivery counts from evidence.
- Added Android target SDK 36 wiring and rebuilt the final debug APK.
- Used the Gravitas repository as a process reference for fresh evidence and explicit limitations; no unrelated code was imported.

## Fresh verification

- `npm run verify` — PASS: lint/typecheck, 28 application/shared tests, 19 database contract tests, 26-table RLS/grant static check, admin/mobile builds.
- `npm run test:e2e` — PASS, 2/2.
- `npm run secret-scan` — PASS.
- `npm audit --audit-level=high` — PASS, 0 vulnerabilities after approved registry access.
- Local runtime journey — PASS for synthetic login, profile state, server save, idempotent repeat, stale conflict, app-open, streak RPC, own-card visibility, cross-user isolation and anonymous denial.
- Local state journey — PASS for pending, suspended, expired and AAL1 staff denial responses.
- Android `npm run android:apk` — PASS; package `org.sadhana.app`, target SDK 36, debug v2 signature.
- Emulator cold start — PASS on `Sadhana_Test_Device` / `emulator-5554` after waiting for `sys.boot_completed=1`.

## Explicit non-passes

- Official score chart, golden cards and Camp/Vani syllabus are absent under `docs/inputs/`; scoring remains `BLOCKED / TEST_ONLY`.
- No physical Android phone was available. FCM foreground/background/closed-app delivery and admin-to-consumer receipt are **NOT RUN**.
- Firebase service-account JSON, Android OAuth client/`google-services.json`, SMTP, release keystore and hosted Test deployment access are not available in the approved local environment.
- The current Supabase CLI could not attach to the pre-existing project-named Docker stack for a clean `supabase db reset`; the existing stack was not destructively reset. The final forward migration is in source and the recursion fix was applied to the local container for runtime verification.
- Vite still reports non-failing bundles above 500 kB; no performance claim is made.

See [BUGS.md](BUGS.md), [EVIDENCE.md](EVIDENCE.md), and [RELEASE_MATRIX.md](RELEASE_MATRIX.md).
