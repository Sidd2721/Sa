# Rollback Plan & Post-UAT Test Data Cleanup

## 1. Emergency Pause Switches (No Redeploy Required)

An `admin` (`aal2`) can immediately pause features or display a banner from **Admin Dashboard -> Settings & support** (`admin_set_app_config`):
- **Maintenance banner:** Set `maintenance_message` to show an immediate notice across the mobile app.
- **Pause reminders:** Set `pause_reminders = true` to stop `send-reminders` cron runs without touching DB triggers.
- **Pause announcements push:** Set `pause_announcements = true` to pause FCM announcement dispatches.
- **Pause sign-up:** Set `pause_signup = true` to hide/block new public sign-ups.
- **Force app upgrade:** Raise `min_android_code` / `min_android_version` and set `apk_download_url` to block outdated Android builds cleanly.

## 2. Rollback Procedures

### Web Apps (`apps/mobile`, `apps/admin` on Vercel)
1. In the Vercel project dashboard -> **Deployments**, locate the previous known-good production deployment and click **Instant Rollback** (takes seconds, no rebuild needed).
2. Because `vercel.json` sets `Cache-Control: no-cache, no-store, must-revalidate` on `/index.html` and `/sw.js`, clients pick up the rolled-back release on next load/update prompt.

### Database & Edge Functions (Supabase)
- **Never edit an already-applied migration (`0001`..`202612300005`).**
- To undo or fix a database change, author a **new forward corrective migration** (`YYYYMMDDNNNN_revert_<reason>.sql`), test it locally (`npm run db:static-check`, `npm run test:db`), dry-run with `supabase db push --dry-run --include-all`, and push.
- For scoring rule regressions, use the admin **Rollback re-score** (`rollback_rescore(p_run_id)`) workflow rather than manual SQL edits.
- For catastrophic data loss, restore the encrypted nightly `pg_dump` backup (`scripts/restore-test-db.mjs` pattern, tested on TEST first) using the decryption key stored outside GitHub.

### Android APK
- Keep the previous signed APK archived in `release-pack/` with its SHA-256.
- Because Android does not allow downgrading to a lower `versionCode`, publish a fix as `versionCode + 1` signed with the **same** keystore (`C:\dev\Sadhana-keys\sadhana-release.jks`).

## 3. Post-UAT Test Data Cleanup Plan (Before Production)

`TEST_ONLY` cards, rules, and test accounts **never** move to LIVE:
1. Keep the **TEST** project (`bejrmaqxujrtezgezqiw`) strictly isolated for QA/staging.
2. Provision a fresh **LIVE** Supabase project (Pro plan).
3. Remove all `TEST_ONLY` score rules from `supabase/seed.sql`, supply official `docs/inputs/` charts/golden cards/syllabus/legal documents, and verify `VITE_SADHANA_ENV=live npm run build` passes cleanly across both apps.
4. Push schema migrations + clean production seed (with zero synthetic users or `TEST_ONLY` rows) to LIVE.
5. Create client admins via `scripts/first-admin.mjs` + TOTP enrollment, then invite real devotees in controlled email waves (`docs/SMTP_SETUP.md`).
6. On the TEST project after client sign-off, either purge UAT test users/cards or retain TEST solely for future pre-release staging with synthetic fixtures.
