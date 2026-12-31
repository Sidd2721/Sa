# Sadhana Release 1 Status Ledger

- **Active workspace:** `C:\dev\Sadhana` (never OneDrive)
- **Hosted TEST project:** `bejrmaqxujrtezgezqiw` (Mumbai) — `LIVE` (`rptexmtxuiujjyrksbkq`) is untouched until explicit `APPROVE LIVE`
- **Release 1 app code commit (`BUILD_SHA`):** `72903f1` (`72903f1717f1d2cce201229cdf7b6deea19c0ea3`)
- **Tags:** `v1.0.0-uat` (`8449ff5`), `v1.0.1-uat` (`4295a44`), `v1.0.3-uat` (`72903f1` — Scoring Finish D1–D3, data-driven Wake/Chanting bands, lighter `#FFFDF3`→`#F8EBB8` / `#FFFFFF` warm light UI, `1.0.7` / `versionCode 8`)
- **Live Vercel URLs (`BUILD_SHA = 72903f1`):**
  - Devotee PWA: `https://sadhana-mobile.vercel.app` (`dpl_5DeHNcfe5EgyrWZ5UmUAqMjuMtN2`, `/version.json`: `{"app":"sadhana-mobile","version":"1.0.7","androidCode":8,"commit":"72903f1"}`, Google UI hidden)
  - Admin Dashboard: `https://sadhana-admin-delta.vercel.app` (`dpl_DC1iKz6su5DF7ucCxniUZQMBM55Q`, `/version.json`: `{"app":"sadhana-admin","version":"0.1.0","commit":"72903f1"}`, Google UI hidden, TOTP `aal2` enforced)
- **Signed Release APK:** `release-pack/sadhana-v1.0.7-code8.apk` (`6,086,562` bytes, gitignored)
  - Package: `org.sadhana.app`, `versionName='1.0.7'`, `versionCode='8'`, `targetSdkVersion='36'`, non-debuggable, TEST backend only (`bejrmaqxujrtezgezqiw`)
  - APK SHA-256: `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951`
  - Signer (`apksigner verify --print-certs --verbose`): `Verifies` (v2 scheme, 1 signer `CN=Sadhana, O=Sadhana, C=IN`, SHA-256 `73a0edbdf5962c263d80ded0ef86affd40020b6ab36d1b1dca6d7c3442a70cc5`)

## Release 1 Phases (Phases 1–6)

| Phase | Item | Status | Observed Evidence | Next Step |
|---|---|---|---|---|
| Phase 1 | Hosted TEST read-only inventory & auth/config lockdown (`auth.users`, `profiles`, `app_config`, RLS) | PASS | `auth.users`: `26`, `profiles`: `3` (plus temp devotee RLS probe `otherProfilesRead=0`, `otherCardsRead=0`, `directCardWriteStatus=403`, cleaned `26 -> 26`), `app_config` has only the 9 allowed keys (`open_test_access` & `test_google_trial` absent), `/auth/v1/settings` `disable_signup=true`. `25` uninvited auth users (`3` active `TEST Batch A` Gmail admins + `22` orphan `profile_status=null` rows) & `1` `2026-12-30` card remain for owner decision. | Owner review/cleanup before UAT/PROD |
| Phase 1 | Defects A1–A4, B2, D5–D9 (`open_test_access` removed, strict 17-field + `schema_version` validation, stale-week cron + `computed_at`, legacy cron unscheduled, server Admin/Mobile RPCs, announcement filter, `create-account` rollback) | PASS | `supabase migration list --linked`: `27/27` (`0001`..`202612310002`) local=remote; `npm run db:static-check` (`29` public tables with RLS & least-privilege grants); `npm run test:db` (`46/46`); live 5 Edge Functions (`save-entry`, `create-account`, `delete-account`, `send-push`, `send-reminders`) auth/role/`422`/`426` PASS. | None |
| Phase 2 | Official 10-batch scoring finish (data-driven `wake_bands`/`chanting_bands` kept blank, D1 unfilled TODAY != 0, D2 plain wording, D3 late-sleep net daily total vs Body 0%, Part B/C 10-batch SQL tests) | PASS | `packages/shared` (`5 + 27` tests), `supabase/tests/scoring-finish-real-postgres.sql` & `release1-real-postgres.sql` exit `0` against hosted TEST, all 10 official batches verified active across both TEST centers, 2,000-devotee SQL benchmark verified. | Client answers `OPEN_SCORING_QUESTIONS.md` (#1–#6) before PROD |
| Phase 3 | Lighter warm UI (`#FFFDF3`→`#F8EBB8` gradient, `#FFFFFF` cards, `#FFF8DF` soft panels), 3-tab Mobile (`46/46`), 5-tab Admin (`29/29`), `/version.json` commit exposure, PII-free error scrubbing | PASS | `npm run verify` clean (zero `>500 kB` Vite warnings: `vendor-supabase` `218.68 kB`); `errorReporter.test.ts` PASS; Playwright preview loop verified D2 (`75/95`), D3 (`25/95`, Body `0%`), single `POST /auth/v1/factors`, & `9/9` `warmer-*.png` screenshots (`360px`, `1440px`, `200%` font, `overflowX=false`). | None |
| Phase 4 | Hosted Auth (`disable_signup=true`, Google UI hidden on both Vercel deployments, TOTP `aal2`), suspend/reset session revocation | PASS (with note) | Public `/auth/v1/settings` returns `disable_signup=true`, `mailer_autoconfirm=false`, `external.email=true`, Google buttons hidden on both Vercel apps (`adminHasGoogleBtn: false`) & APK. Note: `external.google: true` remains enabled at Supabase TEST provider level. | Owner may disable Google provider in Supabase Auth UI until needed |
| Phase 4 | Signed Release APK (`1.0.7` / `versionCode 8`, `72903f1`) | PASS | Verified `apksigner` v2, `aapt2` (`org.sadhana.app`, `versionCode='8'`, `versionName='1.0.7'`, non-debuggable), TEST host only (`bejrmaqxujrtezgezqiw.supabase.co`), zero `10.0.2.2`/LIVE/secrets, SHA-256 `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951`. | Owner installs on physical Android |
| Phase 4 | `scripts/backup-db.mjs` / `scripts/restore-test-db.mjs` live `pg_dump` + restore drill & `scripts/check-hosted-settings.mjs` | BLOCKED / NOT TESTED | `Security Attack 5` & `Security Attack 7` unit tests PASS; live `pg_dump`/`psql` drill blocked locally (no Docker daemon/`pg_dump`/`psql`/`BACKUP_ENCRYPTION_KEY`); `check-hosted-settings.mjs` blocked locally (no `SUPABASE_ACCESS_TOKEN`). | Run from machine/CI with Postgres tools, `BACKUP_ENCRYPTION_KEY`, and `SUPABASE_ACCESS_TOKEN` |
| Phase 4 | Security, E2E, secret-scan & dependency audit | PASS | `npm run test:e2e` (`6/6`), `node --test tests/security/*.test.mjs` (`11/11`), `npm run secret-scan` PASS, `gitleaks git .` (`0` leaks across 73 commits), `npm audit --audit-level=high` (`0` vulns). | Re-check CI after final docs push |
| Phase 5 | Physical phone UAT (Android APK `1.0.7` + iPhone Safari PWA) | NOT TESTED | Owner physical-device scenarios remain open in `release-pack/PHONE_UAT_CHECKLIST.md` & `release-pack/CLIENT_SIGNOFF_SHEET.md`. | Owner runs physical phone UAT on TEST |
| Phase 6 | Release 1 handover pack (`docs/` & `release-pack/`) + GitHub CI & Security workflows | PASS (on `72903f1`, pending final docs push check) | `CI` (`52980274190`) and `Security and dependency checks` (`52980274162`) green on `main` @ `72903f1`. Note: scheduled workflow `Uptime & Supabase Idle-Pause Monitor` had prior failure (`52974442379`). | Commit & push final docs and confirm green CI |

## Owner Decisions & Cleanup Before Trial / Production

1. **Hosted TEST 3 Active Accounts Not Yet in 10 Official Batches (`TEST Center 1` / `TEST Batch A`):**
   - `avadutsakpal27@gmail.com` (`0bf5efbe-41a9-472e-800d-094e48ad87de`, `SEA 141 Avadut Sakpal`, `active`)
   - `avadutairtel@gmail.com` (`7fd8073f-773b-4867-a3c9-b3788506b09d`, `Avadut Sakpal`, `active`)
   - `avadutsakpal6428@gmail.com` (`c44571f2-3690-4b50-a570-ee865de66dd8`, `Avadut Sakpal`, `active`)
   *(Kept untouched in `TEST Batch A` per owner decision policy — confirm which of the 10 official batches each belongs to.)*
2. **Orphan Auth Rows & Legacy Card on TEST:** `22` orphan `profile_status=null` `auth.users` rows (`2` `uat-loop-*@example.com`, `5` `qa-temp-*@test.invalid`, `1` `qa-e2e-staff-ee200cdbc7@test.invalid`, `10` `@test.isckon`, `4` `score-verify-*@example.com`) and `1` legacy `2026-12-30` card (`provisional_v1`, `83.6%`).
3. **Google Auth Setting on Supabase TEST:** Both Vercel UIs and APK keep Google Sign-In disabled, while `/auth/v1/settings` on TEST still reports `external.google: true`.
4. **Unverified Before Declaring Full UAT Pass / PROD:** Live `pg_dump`/`psql` encrypted backup restore drill, `check-hosted-settings.mjs` with `SUPABASE_ACCESS_TOKEN`, all physical Android APK & iPhone PWA tests, and the 6 open scoring questions in `release-pack/OPEN_SCORING_QUESTIONS.md`.

## Verdicts

- **CLIENT UAT (TEST):** **READY FOR OWNER PHYSICAL PHONE TESTING** (all automated repo, SQL, security, scoring finish D1–D3, lighter warm UI screenshots, Vercel & APK v1.0.7 checks pass on `72903f1`; physical device checklist, `pg_dump`/`psql` restore drill, `check-hosted-settings.mjs`, and owner batch/orphan cleanup remain open)
- **PRODUCTION (LIVE):** **NOT READY** (`BLOCKED` on UAT phone sign-off, backup restore drill, `OPEN_SCORING_QUESTIONS.md` #1–#6 answers, Supabase Pro LIVE setup, and `APPROVE LIVE`)
