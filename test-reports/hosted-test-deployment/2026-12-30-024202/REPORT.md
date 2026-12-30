# Sadhana hosted Test deployment verification

Date: 2026-12-30 02:42 IST  
Scope: Sadhana Test only. No hosted database reset, migration apply, function deploy, Live access, or real-consumer action was performed.

## Repository and Test identity

- Working directory: `C:\Users\avadu\OneDrive\Desktop\Sadhana`.
- Git root: `C:\Users\avadu\OneDrive\Desktop` (Sadhana is currently an untracked child tree, not a separate Git repository).
- Branch: `main`.
- `supabase/config.toml` project ref: `bejrmaqxujrtezgezqiw`.
- `.github/workflows/deploy-test.yml` uses the same project ref and labels the workflow Test-only.
- Read-only `https://bejrmaqxujrtezgezqiw.supabase.co/auth/v1/health` and `/rest/v1/` returned HTTP 401 with “No API key found”, proving the hosted endpoint is reachable without exposing a key.

## Network

Approved elevated reachability checks passed for:

```text
bejrmaqxujrtezgezqiw.supabase.co  DNS PASS / TCP 443 PASS
github.com                         DNS PASS / TCP 443 PASS
registry.npmjs.org                DNS PASS / TCP 443 PASS
```

## Workflow secret names checked

The workflows reference these names; values were not printed:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_TEST_DB_PASSWORD`
- `CRON_SHARED_SECRET`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

All of those checked environment variables are absent in this session. Static workflow inspection cannot prove whether GitHub Environment secrets exist because this workspace has no authenticated repository remote/secret-management session.

## Migration history and dry-run

Source contains 15 migration files through `202612300004_final_audit_fixes.sql`. The existing local Docker database has 14 migrations applied, through `202612300003_fix_jsonb_object_count`; the final source migration is not recorded in that local migration table because it was applied manually for local runtime verification.

Hosted commands attempted without printing secrets:

```text
supabase migration list --project-ref bejrmaqxujrtezgezqiw
supabase db push --dry-run --project-ref bejrmaqxujrtezgezqiw
```

Both stop before reading hosted migration history with:

```text
LegacyDbConfigIpv6Error: IPv6 is not supported on your current network
Suggestion: Run supabase link --project-ref bejrmaqxujrtezgezqiw to setup IPv4 connection.
```

The exact requested dry-run therefore produced **no migration plan** and made no changes.

## Deployment decision

**BLOCKED — no migrations or Edge Functions were applied.** The approved Test deployment is not ready in this session because:

1. `SUPABASE_ACCESS_TOKEN` and `SUPABASE_TEST_DB_PASSWORD` are absent, so `supabase link` cannot establish the authenticated IPv4 DB configuration.
2. Hosted migration history is therefore unavailable for review.
3. `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are absent, so a hosted-Test-connected Android/admin build cannot be produced safely.

## Required owner action

Provide the named Test-only secrets through the approved GitHub Environment/secret manager, or configure them in the process environment without pasting values into chat. Then rerun:

```text
supabase link --project-ref bejrmaqxujrtezgezqiw --password <Test DB password>
supabase migration list --project-ref bejrmaqxujrtezgezqiw
supabase db push --dry-run --project-ref bejrmaqxujrtezgezqiw --include-all
```

After the dry-run is reviewed, the authorized deploy workflow can apply migrations and deploy `save-entry`, `delete-account`, `send-push`, and `send-reminders`. Only then can the Android/admin build and synthetic same-card/cross-center verification proceed against hosted Test.

No secret values are stored in this report.
