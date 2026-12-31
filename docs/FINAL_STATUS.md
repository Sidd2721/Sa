# Sadhana Release 1 Status Ledger

Active working copy: `C:\dev\Sadhana` (never OneDrive).
Hosted TEST project ref: `bejrmaqxujrtezgezqiw` (Mumbai). LIVE (`rptexmtxuiujjyrksbkq`) is untouched until `APPROVE LIVE`.

> [!NOTE]
> Previous provisional-scoring / v1 completion rows have been reset where replaced by **Release 1** (official scoring effective `2026-12-28`, 10 official batches, calm design tokens, 3-tab mobile & 5-tab admin UI, and Release 1 hardening). No Release 1 phase is marked `PASS` until verified after implementation.

## Release 1 Phases (Phases 1–6)

| Phase | Item | Status | Evidence | Next Step |
|---|---|---|---|---|
| Phase 1 | Hosted TEST read-only inventory (`auth.users`/`profiles` without `invitations`, `cards >= 2026-12-28`) & Auth settings audit | NOT TESTED | Pending `@backend-eng` read-only query against `bejrmaqxujrtezgezqiw` | Query TEST and report counts/rows for owner review |
| Phase 1 | Defect 1 (A1): Remove `open_test_access` path completely & fix invitation-only privacy text in `seed.sql` | NOT TESTED | Pending new forward migration & failing-first SQL test | Implement migration + check/test failing if `open_test_access=true` |
| Phase 1 | Defect 2 (A2 + B2): Strict `save_sadhana_entry` validation (17 fields + `seva_note` + `schema_version`, `HH:MM`, bounds, `markComplete` valid check, old `schema_version` rejected) | NOT TESTED | Pending new forward migration & failing-first SQL tests | Implement strict SQL validation & `schema_version` guard |
| Phase 1 | Defect 3 (A4): Remove `refresh_center_stats_internal` from `save_sadhana_entry`; stale `(center_id, week_start)` queue + 5-min cron + immediate refresh on move/suspend/approval + `computed_at` | NOT TESTED | Pending new forward migration & cron test | Implement stale-week refresh & cron schedule |
| Phase 1 | Defect 4 (A3): Unschedule legacy server push & reminder cron jobs in forward migration | NOT TESTED | Pending new forward migration | Unschedule legacy cron jobs in new migration |
| Phase 1 | Defect 5+6: Server-side Admin RPCs (paginated `get_staff_devotees`, `get_staff_dashboard_overview`, paginated devotee detail, batch move RPC, server CSV export) & single-call `get_my_home_snapshot` | NOT TESTED | Pending new forward migration & DB contract tests | Implement RPCs and verify `aal2` + center scope |
| Phase 1 | Defect 7+8+9: Announcement filter (allow `'marks'`, `'phone'`, `'email'`; block real emails/digit phones/HTML) & `create-account` Auth rollback on insert failure | NOT TESTED | Pending migration + Edge Function update | Update filter & rollback logic + tests |
| Phase 2 | Seed & migrate 10 official batches per center (`Sahadev`, `Sahadev Working`, `Nakula`, `Nakula Working`, `Arjuna`, `Arjuna Working`, `Bhima`, `Bhima Working`, `Yudhishthira`, `Brahmacharis`) | NOT TESTED | Prior `TEST_ONLY` batch layout being replaced by official 10 batches | Run migration + idempotent `seed.sql` |
| Phase 2 | Official scoring engine (`effective_from='2026-12-28'`, close `TEST_ONLY` at `2026-12-27`, read-only `<2026-12-28`, exact Sleep/Rest A&B/Morning/Hearing/Soul/Seva marks, `marks pending` for Wake/Chanting, `packages/shared` mirror) | NOT TESTED | Replacing old `provisional_v1` scoring | Implement SQL + `packages/shared` scoring, golden cases, and 2,000-devotee `EXPLAIN ANALYZE` |
| Phase 3 | Design tokens (`#115E67`/`#0D4B52`, `#7A5300`/`#F1DFAA`, `#FBF9F2`, solid white cards, light/dark, 44px targets) & `/version.json` commit exposure | NOT TESTED | Replacing earlier glass/v4 styling in Release 1 | Update CSS tokens & `/version.json` across mobile & admin |
| Phase 3 | Mobile 3-tab UI (`Today`, `Week`, `Updates` + Settings gear), 17-field `cardModel`, batch-filtered fields, "Same as yesterday" (`sleep`/`wake`/`day_rest` only), auto-draft, retry-block on load fail, network-only queue, dynamic "How marks work", PII-free error reporting | NOT TESTED | Replacing earlier mobile 4-tab / v1 card layout | Implement after `@backend-eng` RPC + shared contract |
| Phase 3 | Admin 5-tab UI (`Today`, `Devotees`, `Updates`, `Accounts`, `Settings`), server totals (`Updated at`), Follow up list + Copy, Suspend row menu, batch move to 10 official batches | NOT TESTED | Replacing earlier client-side 50/5000 queries & v1 admin tabs | Implement after `@backend-eng` RPC + shared contract |
| Phase 4 | Hosted TEST (`bejrmaqxujrtezgezqiw`) deployment, Auth config (`sign-up off`, `Google off`, `TOTP on`, redirect URLs), suspend/password-reset ending signed-in session, unreadable secure storage fallback | NOT TESTED | Previous v1 baseline (`202612300010`) superseded by Release 1 migrations & functions | Push Release 1 migrations/functions to TEST & verify |
| Phase 4 | Hosted Playwright browser loops + `360px` / `200%` / dark mode screenshots in `test-reports/qa/` | NOT TESTED | Pending Release 1 UI + Vercel redeploys | Run Playwright checks & inspect screenshots |
| Phase 4 | Encrypted nightly backup (`scripts/backup-db.mjs`) & local restore drill (`scripts/restore-test-db.mjs`, incl. `auth.users`) | BLOCKED / NOT TESTED | Scripts exist & unit-tested; live local restore drill requires running Postgres/Docker | Execute real `pg_dump` + encrypted restore drill |
| Phase 4 | Signed Android release APK (`org.sadhana.app`, bumped `versionCode`/`versionName`, `min_android_code`, `apksigner`, TEST URL only) | NOT TESTED | Prior v1.0.4 (`versionCode 5`) APK superseded by Release 1 | Build, sign, verify with `apksigner`/`aapt2`, and copy to `release-pack/` |
| Phase 5 | Client UAT real phone verification (Android APK + iPhone Safari PWA) | BLOCKED | Owner physical-device tests required after Phase 4 artifacts are ready | Run `release-pack/PHONE_UAT_CHECKLIST.md` & `CLIENT_SIGNOFF_SHEET.md` |
| Phase 6 | Final Release 1 handover pack, open scoring questions documented, separate UAT vs Production verdicts | NOT TESTED | Templates prepared in `release-pack/`; Release 1 verdicts remain **NOT READY** until Phases 1–5 pass | Finalize `release-pack/` after Phases 1–5 |

## Verdicts (Current)

- **CLIENT UAT:** **NOT READY** (Release 1 Phases 1–5 pending)
- **PRODUCTION:** **NOT READY** (UAT incomplete + unconfirmed scoring policy questions + `APPROVE LIVE` required)
