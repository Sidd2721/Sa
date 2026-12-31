# Verification Report

Last verified run: **2026-12-31** (`C:\dev\Sadhana`, Release 1 code `72903f1` / `v1.0.3-uat`, docs `9f590bb`).

## PASS

- `npm run lint` — clean across `@sadhana/admin`, `@sadhana/mobile`, and `@sadhana/shared`
- `npm run typecheck` — clean across all 3 workspaces
- `npm test` — `@sadhana/shared` (`5 + 27`), `@sadhana/admin` (`29/29`), `@sadhana/mobile` (`46/46`)
- `npm run db:static-check` — `29` public tables detected; all have RLS enabled and explicit least-privilege grants
- `npm run test:db` — `46/46` database contract tests passed
- `npm run build` — `apps/admin` and `apps/mobile` Vite builds clean (max chunk `218.68 kB`, zero `>500 kB` warnings)
- `npm run test:e2e` — `6/6` auth-gate and web security header checks passed
- `node --test tests/security/*.test.mjs` — `11/11` security attack tests passed
- `npm run secret-scan` & `gitleaks git .` — `0` leaks found
- `npm audit --audit-level=high` — `0` high/critical vulnerabilities
- **Hosted TEST (`bejrmaqxujrtezgezqiw`):** `27/27` migrations (`0001`..`202612310002`) match `local === remote`; `scoring-finish-real-postgres.sql` & `release1-real-postgres.sql` exit `0`; live 5 Edge Functions (`save-entry`, `create-account`, `delete-account`, `send-push`, `send-reminders`) and 2,000-devotee SQL benchmark verified
- **Live Vercel & Signed APK (`72903f1`):** `https://sadhana-mobile.vercel.app/version.json` (`1.0.7` / `8` / `72903f1`) and `https://sadhana-admin-delta.vercel.app/version.json` (`0.1.0` / `72903f1`) verified; `release-pack/sadhana-v1.0.7-code8.apk` verified with `apksigner` v2 and `aapt2` (`org.sadhana.app`, `versionCode='8'`, `targetSdkVersion='36'`, non-debuggable)

## NOT TESTED / BLOCKED Locally

- **Empty-DB local Docker replay & live `pg_dump`/`psql` backup/restore drill:** Docker Postgres daemon, `pg_dump`, `psql`, and `BACKUP_ENCRYPTION_KEY` are not present on this workstation (`Security Attack 5` unit tests pass).
- **`scripts/check-hosted-settings.mjs`:** Requires `SUPABASE_ACCESS_TOKEN` in environment (`Security Attack 7` unit test passes; `/auth/v1/settings` verified directly).
- **Physical Phone UAT:** Owner physical Android (`sadhana-v1.0.7-code8.apk`) and iPhone Safari PWA checks remain in `release-pack/PHONE_UAT_CHECKLIST.md`.
- **Production (`LIVE`):** Remains `NOT READY` until UAT phone sign-off, backup restore drill, answers to `release-pack/OPEN_SCORING_QUESTIONS.md`, and `APPROVE LIVE`.

## Local & TEST Commands

See [docs/LOCAL_SETUP.md](LOCAL_SETUP.md) for full local setup, or run against TEST (`bejrmaqxujrtezgezqiw`) only:

```powershell
npx supabase db push --linked --yes
npx supabase db query --linked -f supabase/seed.sql
npx supabase functions deploy save-entry --project-ref bejrmaqxujrtezgezqiw --no-verify-jwt
npx supabase functions deploy create-account --project-ref bejrmaqxujrtezgezqiw --no-verify-jwt
npx supabase functions deploy delete-account --project-ref bejrmaqxujrtezgezqiw --no-verify-jwt
npm run verify
```
