# Project: Sadhana app + admin dashboard

## Product

Devotees fill a daily sadhana card (sleep, wake, chanting, reading, hearing, morning
program, sloka, day rest, seva). The server scores it into Soul, Body, Seva (plus
Reading and Hearing). In-charges see their own center; admins see all. Staff post
one-way updates. The target is about 2,000 users, India Standard Time
(`Asia/Kolkata`), Android first, and an installable web app for iPhone.

## Stack

Monorepo with npm workspaces: `apps/mobile` (React, TypeScript, Vite, Capacitor),
`apps/admin` (React, TypeScript, Vite), `packages/shared`, and `supabase/`
(migrations, Edge Functions, tests). Supabase provides Postgres, Auth and Edge
Functions. Cloudflare Workers host the web apps and R2 stores media. Firebase
Cloud Messaging is used only for push. Sentry must not receive personal data.

## Read in this order

1. `docs/CORRECTIONS.md` (overrides the blueprint)
2. `docs/BLUEPRINT.md`
3. `docs/HANDOFF.md`
4. `docs/inputs/` (score chart, golden cards and syllabus)

## Rules that are never broken

- RLS is enabled on every public table, with explicit least-privilege grants.
- Clients never write cards, scores, role, status, center, batch or `joined_on`.
- Scores are computed only on the server. The server decides today's date.
- Secret keys never reach a client bundle or the repository.
- Staff data access needs TOTP (`aal2`), checked in the database.
- Never invent score bands, targets, maximum marks or syllabus items. Missing inputs
  must be named `TEST_ONLY`, and the production seed must fail on them.
- If an input or credential is missing, finish what can be finished and list it under
  `BLOCKED`; never fake it or claim it works.

## UI contract

- `apps/*/src/data` hooks return `{ data, status, error, retry }`.
- Read status is `loading | empty | error | offline | ready`.
- Write hooks additionally return `{ run, state, error }`, where state is
  `idle | saving | saved | queued | conflict | failed`.
- Every interactive element and every state has a stable `data-testid`.
- Screens use hooks and never call Supabase directly.

## End of every session

Run lint, typecheck, unit, database and end-to-end tests. Update `docs/HANDOFF.md`
with `DONE`, `COMMANDS RUN`, `NOT DONE`, `BLOCKED`, `CONTRACT CHANGES` and `NEXT`.
Commit on the requested branch when the workspace Git setup permits it.
