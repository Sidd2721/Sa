# Sadhana Final Release Status Ledger

> Historical ledger imported from `release/final` for traceability during the merge to
> `main`. Its path and branch references describe that earlier worktree; the current
> authoritative status is in `docs/HANDOFF.md` and the latest audit report.

Active working copy: `C:\dev\Sadhana` (branch `release/final`, remote `github.com/Sidd2721/Sa`).
Original `C:\Users\avadu\OneDrive\Desktop\Sadhana` is untouched.
Order of execution (TOP-UP A): Phase 0 → Phase 1 → Phase 1B → Early Vercel deploy → Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6 → Finish Phase 7 → Phase 8 → Phase 9 → Phase 10 → (Production only after official inputs + `APPROVE LIVE`).

| Phase | Item | Status | Evidence | Next Step |
|---|---|---|---|---|
| Phase 0 | Copy project to `C:\dev\Sadhana`, keep OneDrive copy untouched | PASS | `robocopy` to `C:\dev\Sadhana` succeeded | Complete Phase 0 baseline checks |
| Phase 0 | Ignore env, keystores, `google-services.json`, service account JSON, build outputs | PASS | `.gitignore` updated in `C:\dev\Sadhana` | Verify `git status` excludes ignored files |
| Phase 0 | Inspect GitHub `Sidd2721/Sa`, clone/reconcile on `release/final`, confirm private | PASS | Cloned `ea16eba`; `gh repo edit --visibility private` confirmed `isPrivate: true`; branch `release/final` | Commit & push after secret scan + baseline |
| Phase 0 | Secret-scan (`gitleaks` + `secret-scan`) before first commit | PASS | `gitleaks protect --staged --verbose` (no leaks found, 1.13 MB) & `npm run secret-scan` PASS; cleaned `supabase/.temp` | Commit & push `release/final` |
| Phase 0 | Run `npm ci`, `npm run verify`, `npm run test:e2e` baseline | PASS | `npm ci` (0 vulns), `npm run verify` PASS (lint, typecheck, 29 unit tests, 26-table RLS check, 19 DB tests, admin+mobile builds), `npm run test:e2e` PASS (2/2) | Start Phase 1 & Phase 3–6 fixes |
| Phase 1 | Rotate exposed DB password & access token; supply IPv4 Session pooler URL | BLOCKED | Owner action required (previous values exposed in prior sessions) | Ask owner in OWNER ACTION |
| Phase 1 | Inspect remote migration history & `db push --dry-run --include-all` | BLOCKED | Waiting on rotated Test DB password / Session pooler `--db-url` | Run dry-run and show plan to owner before pushing |
| Phase 1 | Deploy Edge Functions (`save-entry`, `delete-account`, `send-push`, `send-reminders`), secrets, Vault cron | BLOCKED | Waiting on Phase 1 DB push + rotated `SUPABASE_ACCESS_TOKEN` | Deploy functions & verify 3 cron jobs |
| Phase 1 | Edge Function preflight/CORS allow-list (`https://localhost` + 2 Vercel URLs) & save test | FAIL | Current functions use permissive/missing allow-list; early Vercel URLs pending | Update CORS allow-list after early Vercel deploy & test |
| Phase 1 | No seeded accounts with known passwords on hosted; live RLS/role/advisor tests | FAIL | `supabase/seed.sql` still inserts `TEST_ONLY_password` users | Separate hosted seed (Phase 1B) & run live tests with temp random-password users |
| Phase 1 | Verify `first-admin.mjs` & TOTP enrollment UI screen | FAIL | Admin app lacks TOTP enrollment screen | Build/verify TOTP enrollment screen & test `first-admin.mjs` |
| Phase 1B | Idempotent hosted seed (no users/passwords: centers, batches, channels, `TEST_ONLY` rules, legal, min version, switches) | FAIL | Not written yet; waiting on `MY VALUES` for org/centers/batches/email | Write migration/seed & test after Phase 1 |
| Phase 7 (Early) | Early Vercel deploy of `apps/admin` & `apps/mobile` to permanent URLs (no preview wall) | FAIL | `vercel.json` & Vercel projects not yet created | Create `vercel.json` in both apps, deploy early to fix permanent URLs |
| Phase 2 | Native Google Sign-In (`@capgo/capacitor-social-login`, nonce SHA-256) & web PKCE / token_hash auth | FAIL | `apps/mobile/src/auth/client.ts` throws `NATIVE_GOOGLE_NOT_CONFIGURED` | Implement Capacitor SocialLogin + web OAuth/token_hash flows + tests |
| Phase 2 | Debug & release SHA-1/SHA-256 + Google Cloud / Supabase OAuth config | BLOCKED | Debug fingerprints known; release keystore & Google OAuth clients needed | Print debug+release fingerprints once keystore created; OWNER ACTION for Google Cloud |
| Phase 3 | F-04 Android Keystore-backed secure session storage + migration + exclude backup | FAIL | `MemorySecureStorage` only | Implement Keystore-backed Capacitor Preferences/SecureStorage + tests |
| Phase 3 | F-05 Offline queue drain on start/resume/reconnect/restore, backoff, conflict, user isolation | FAIL | Queue exists; automatic drain/backoff/outside-window reason incomplete | Implement drain engine + failing tests first |
| Phase 3 | F-06 Fetch announcement by ID, per-user cache, seen/ack, closed-app tap listener, list sync | FAIL | AnnouncementScreen reads local cache only | Implement hooks, startup tap listener, delta sync + tests |
| Phase 3 | F-07 Public routes & pending/suspended sign-out/delete; full gate elsewhere | FAIL | Deletion route / public routes incomplete | Wire public routes + gate tests |
| Phase 3 | F-08 Connect login history | FAIL | Screen stubbed | Wire `login_events` hook + UI + test |
| Phase 3 | F-09 Complete admin controls (single/CSV invite, approve, guardian, suspend, move, history, inactive, scores, announcements, audit); no preview in prod | FAIL | Most admin tabs use `EMPTY_DATASET` outside `?test_only_preview=1` | Wire live Supabase RPCs/queries + remove preview in prod + tests |
| Phase 3 | F-10 Separate consent & toggles for Reminders and Announcements | FAIL | Single/incomplete notification consent UI | Split consents/toggles in DB/UI + tests |
| Phase 3 | F-14 Split large bundles (<500 kB chunk warning) | FAIL | Vite builds emit >500 kB chunk warnings | Configure manualChunks / lazy routes |
| Phase 3 | Minimum-version screen with APK link; invariant tests | FAIL | Missing minimum-version gate & full invariant suite | Implement minimum-version gate + tests |
| Phase 4 | Hide Syllabus & media upload; `Provisional scores: official chart pending`; fail prod build if `TEST_ONLY` | FAIL | Syllabus UI visible / build check missing | Enforce client scope, build guard & UI polish (360px/200%/dark/back/keyboard) |
| Phase 5 | Resend SMTP & `token_hash` email verification / reset + 2,000-user wave plan | BLOCKED | Needs verified domain from owner | Remove sign-up link if unverified; otherwise configure SMTP & test |
| Phase 5 | Android FCM push (`google-services.json`, chunked resumable `send-push`/`send-reminders`, backoff, channel, small icon, Android 13+ perm) | FAIL | `send-push`/`send-reminders` lack chunking/resume/backoff; `google-services.json` missing | Fix chunked resumable workers & channel/icon; OWNER ACTION for `google-services.json` & FCM SA |
| Phase 6 | Hosted attack suite, DB limits/rate limits, tight CORS/CSP, release security checks, `npm audit`, k6 Free-tier load test, encrypted nightly backup & local restore | FAIL | Attack suite, k6 safe load test, backup/restore drill incomplete | Build & run hardening tests, audit, backup/restore script |
| Phase 7 (Final) | Final `vercel.json` headers/CSP, disable Cloudflare deploy, verify deep links/headers/Google/TOTP/PWA on live Vercel URLs | FAIL | Cloudflare worker still primary in workflows | Switch CI/headers test to `vercel.json`, verify live URLs |
| Phase 8 | Release keystore (outside repo), signed APK & AAB (`1.0.0` / code `1`), `apksigner` & bundle checks, release SHA-1 Google retest | FAIL | Only debug APK exists; `versionName` is `"1.0"` | Create release keystore outside repo, configure build, verify APK/AAB |
| Phase 9 & J | Real phone acceptance tests 1–20 | BLOCKED | Requires physical devices (owner + testers) after Phase 8 | Guide owner step by step once Phase 8 APK & Vercel URLs are ready |
| Phase 10 & K | `release-pack/` deliverables, ownership/cost sheet, UAT vs Production separate verdicts | FAIL | Not generated yet | Generate after Phases 0–9 & fresh-clone self-check |
