# Sadhana operations runbook

This runbook is written for TEST first. Live deploys require manual approval and
must never receive TEST_ONLY score rules or seed data.

## Deploy migrations and functions

```powershell
$env:SUPABASE_ACCESS_TOKEN = '<Test-scoped Management token from the password manager; never chat>'
$env:SUPABASE_TEST_DB_PASSWORD = '<Test database password from the password manager; never chat>'
supabase link --project-ref $env:SUPABASE_PROJECT_REF_TEST --password $env:SUPABASE_TEST_DB_PASSWORD
supabase migration list --linked
supabase db push --linked --include-all --include-seed --yes
supabase functions deploy save-entry --project-ref $env:SUPABASE_PROJECT_REF_TEST
supabase functions deploy delete-account --project-ref $env:SUPABASE_PROJECT_REF_TEST
supabase functions deploy send-push --project-ref $env:SUPABASE_PROJECT_REF_TEST --no-verify-jwt
supabase functions deploy send-reminders --project-ref $env:SUPABASE_PROJECT_REF_TEST --no-verify-jwt
```

## Configure Turnstile for Auth

In the TEST Supabase Dashboard, open Authentication → Bot and Abuse Protection,
enable CAPTCHA protection, select Cloudflare Turnstile, and set the Turnstile
secret from the TEST environment secret `TURNSTILE_SECRET_KEY`. Set the public
site key only as `VITE_TURNSTILE_SITE_KEY` in the TEST web build environment.
The secret must never be prefixed with `VITE_`, committed, or bundled.

The mobile auth form renders the Turnstile widget and passes its one-use token to
Supabase sign-in, invited sign-up, and password-reset calls. Supabase must still
perform the server-side CAPTCHA check; a client widget alone is not a security
boundary.

After TEST verification, use a separate live environment and a manually approved
pipeline. Do not reuse TEST database passwords or seed data.

## Rollback

Stop the deployment, disable the affected function or feature flag, inspect the
last migration, and restore the previous web bundle. Never edit an applied
migration; write a new corrective migration. Account deletion is irreversible.

## Restore

Nightly encrypted `pg_dump` must include the database and Supabase Auth accounts.
Restore only into the TEST project, verify a restored user can sign in, and verify
that accounts deleted before the backup remain deleted. Media backup policy is
BLOCKED until the R2 bucket and encryption key are supplied.

## Rotate keys

Create replacement Supabase, SMTP, FCM, Cloudflare/R2 and Sentry secrets in the
owner secret manager; update TEST first; deploy; verify; then revoke the old keys.
Never place keys in `.env.example`, source, bundles, logs, or this document.

## Add or recover an admin

Run `node scripts/first-admin.mjs` only with an owner-approved TEST project and
the required environment variables. A second admin must perform recovery; there
is no production bypass for missing TOTP.

## Current BLOCKED owner checks

- Docker Linux engine is not running for `supabase db reset --local`.
- The supplied Supabase PAT must be verified against TEST (`bejrmaqxujrtezgezqiw`)
  before deployment. Do not push to Live. The deploy workflow accepts either the
  IPv4 Session pooler URL or the Test database password and uses `supabase link`
  as the fallback.
- Cloudflare account authentication works, but no Pages project exists and R2 is
  disabled. Enable R2, create a TEST bucket, and name the Pages/Workers projects.
- OAuth, SMTP, FCM, Play signing, Cloudflare/R2 and legal/release inputs remain
  owner-provided and unverified.

## Test notification scheduling

Set `FIREBASE_SERVICE_ACCOUNT_JSON` and `CRON_SHARED_SECRET` only in Supabase Test Edge Function secrets when push/reminder delivery is being enabled. Never put the service-account JSON, its private key, or the cron secret in a frontend environment, repository, APK, or chat message. The core Test deployment does not require `CRON_SHARED_SECRET`; if it is absent, `send-push` and `send-reminders` remain fail-closed and the local reminder fallback can still be used.

For the database cron migration, create Vault secrets named `sadhana_functions_base_url` (the Test project URL) and `sadhana_cron_shared_secret` (the same value as `CRON_SHARED_SECRET`). The migration creates one due-announcement job every minute and reminder jobs at 13:30, 15:30 and 17:00 UTC. If the hosted project does not expose `pg_cron`/`pg_net`, configure the equivalent Supabase scheduled invocations manually and keep the same secret names.

Deploy the workers with:

```powershell
supabase functions deploy send-push --project-ref $env:SUPABASE_PROJECT_REF_TEST --no-verify-jwt
supabase functions deploy send-reminders --project-ref $env:SUPABASE_PROJECT_REF_TEST --no-verify-jwt
```

Schedule `send-push` every minute with `x-cron-secret` and an empty JSON body. Schedule `send-reminders` at 19:00, 21:00 and 22:30 Asia/Kolkata, which are UTC slots `13:30`, `15:30` and `17:00`. The worker rejects every other slot, records `push_runs`, skips completed cards and removes invalid FCM tokens. The Test project must use the same Supabase database for the consumer and admin apps.

The admin dashboard invokes `send-push` with the signed-in staff session after `create_announcement`; the RPC requires an active staff account with verified TOTP (`aal2`). In-charges are restricted to their own center by the database function.
