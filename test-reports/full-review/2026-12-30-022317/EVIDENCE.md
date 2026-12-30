# Evidence ledger

## Repository/reference grounding

- Read the complete attached execution/audit prompt and the required Sadhana documents before editing.
- Read `AGENTS.md`, `docs/CORRECTIONS.md`, `docs/BLUEPRINT.md`, `docs/HANDOFF.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/DATA_RULES.md`, `docs/PERMISSIONS.md`, `docs/inputs/README.md`, workflows and package scripts.
- Reference-only review of [Gravitas](https://github.com/udaysharmadev/Gravitas): its public README requires grounding before edits, fresh acceptance validators, failure diagnosis, and explicit uncertainty. No Gravitas files were copied.

## Local database evidence

Read-only local Postgres query results before the final forward source migration:

```text
public_tables=26
centers=2
batches=3
profiles=9
staff=4
rules=3
rls_off=none
migration_count=14
```

The local stack is the isolated Sadhana Docker project on ports 55331–55335. Unrelated local Supabase stacks were not stopped or modified. The final source migration is `supabase/migrations/202612300004_final_audit_fixes.sql`.

## Runtime journey

Using the local REST/Auth API and seeded synthetic accounts:

- `devotee@test.invalid` login — PASS after seed repair; profile status `active`.
- First `save_sadhana_entry` — `state=saved`, `version=1`.
- Same payload/version 0 repeated — `state=saved`, `version=1` (idempotent).
- Changed payload/version 0 — `state=conflict`, `server_version=1`; no overwrite.
- `get_my_streak` and `record_app_open` — PASS.
- Own cards — 1 row; cross-user query — 0 rows; anonymous profiles query — HTTP 401.
- `pending`, `suspended`, `expired`, `minor`, `inchargetest1`, `admin1` login — PASS; lock reasons were respectively `account_pending`, `account_suspended`, `account_expired`, `account_pending`, null, `no_assignment`.
- `current_staff_context` for all seeded AAL1 sessions — HTTP 403 as required.

## Automated results

```text
npm run verify       PASS
  lint/typecheck     PASS
  application tests  28 PASS
  db contracts       19 PASS
  static DB check    PASS: 26 public tables, explicit RLS/grants
  admin/mobile build PASS
npm run test:e2e     PASS: 2/2
npm run secret-scan  PASS
npm audit --audit-level=high  PASS: 0 vulnerabilities
```

## APK evidence

| Artifact | SHA-256 | Notes |
|---|---|---|
| `C:\Users\avadu\Downloads\Sadhana-Test-Debug-20261230-010254.apk` | `AB7CBFBA55CD3D918A14BBA06BA30D00357957A63FC5B6B9A5E5B6DBC03A3C13` | Historical artifact preserved. |
| `C:\Users\avadu\OneDrive\Desktop\Sadhana\apps\mobile\android\app\build\outputs\apk\debug\app-debug.apk` | `82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56` | Current source build. |
| `C:\Users\avadu\Downloads\Sadhana-Test-debug.apk` | `683B4DAE3F12AA4429683722BAD1B60DB84A3B9DBBE03D03FDBD876C1B0C50C0` | Earlier final artifact preserved. |
| `C:\Users\avadu\Downloads\Sadhana-Test-debug-final-audit.apk` | `82191D64F726569B1CE6BCE618A749AD1B231DEE093A9842178FD5F1E545CB56` | Final audit candidate; target SDK 36; package `org.sadhana.app`; debug v2 signature. |

The older project output path was rebuilt during this session, so its prior reported `B1B0F312B8DEEA471934447D5397299A7CE0D088B1DD8B05D17F363A8A03BD35` binary is not independently recoverable at that path; the current file is the new source build above.

## Screenshot evidence

- [05-final-audit-target36-cold-start.png](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\android\05-final-audit-target36-cold-start.png) — emulator cold start shows Sadhana sign-in.
- [04-final-audit-after-wait.png](C:\Users\avadu\OneDrive\Desktop\Sadhana\test-reports\android\04-final-audit-after-wait.png) — startup after WebView settling.

## Unverified gates

- No real FCM message receipt in foreground/background/closed-app state.
- No physical-phone Google/reset/manual test.
- No hosted Test deployment/reset/security advisor result.
- No official golden-card table because the official chart and golden cards are absent.
