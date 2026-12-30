# Sadhana Final Release Prompt & Top-Up

Saved verbatim per TOP-UP rule: "Save both prompts to docs/FINAL_PROMPT.md and reread them after any restart or context loss."
Where the main prompt and TOP-UP differ, the TOP-UP wins.

---

## MAIN PROMPT

You are the lead engineer finishing the Sadhana app and admin dashboard for a real client.
Complete it, fix it, harden it, deploy it and produce a signed APK. Work until every item below
is PASS with evidence, or is BLOCKED on something only I can provide.

CURRENT FACTS (verify them; do not trust them blindly)
- Folder: C:\Users\avadu\OneDrive\Desktop\Sadhana. Git root is wrongly the Desktop parent.
- GitHub: github.com/Sidd2721/Sa
- Monorepo: apps/mobile, apps/admin, packages/shared, supabase. Android package org.sadhana.app,
  min SDK 26, target SDK 36.
- Supabase TEST ref: bejrmaqxujrtezgezqiw (Mumbai). Local checks pass (verify, e2e, secret scan).
- Hosted TEST is not deployed: db push fails with LegacyDbConfigIpv6Error.
- Android native Google sign-in throws NATIVE_GOOGLE_NOT_CONFIGURED.
- The last audit (30 Dec 2026, findings F-01 to F-15, 30-row matrix) says NO-GO.

RULES
1. Read AGENTS.md, docs/CORRECTIONS.md, docs/HANDOFF.md and the latest audit report first.
2. Create docs/FINAL_STATUS.md: phase, item, PASS / FAIL / BLOCKED, evidence, next step.
   Update it after every item. On restart, read it and continue.
3. Never claim PASS without a command, test or screenshot that shows it. Code existing is not
   proof. Never weaken or delete a test to pass.
4. Never print, log or commit a secret. I put secrets in ignored env files, GitHub secrets or
   the Supabase dashboard, never in chat.
5. TEST only. Do not touch LIVE until I type APPROVE LIVE. Never force push, never reset a
   hosted database, never edit an applied migration.
6. Check current official docs before using any platform API or CLI flag.
7. When you need me, print OWNER ACTION with exact clicks and values, then continue other work.

PHASE 0: MAKE THE REPOSITORY SAFE (F-13)
- Copy the project to C:\dev\Sadhana, outside OneDrive. Keep the original untouched.
- Ignore env files, keystores, google-services.json, service account JSON, build output.
- Secret-scan before the first commit. Inspect the GitHub repo first; if it has content, clone
  it and reconcile on branch release/final. Confirm it is private.
- Run npm ci, npm run verify, npm run test:e2e. Record the baseline.

PHASE 1: HOSTED TEST BACKEND (F-01, F-15)
- Ask me to rotate the exposed database password and access token.
- Fix the IPv6 error with the IPv4 Session pooler connection string (Dashboard > Connect, port
  5432, user postgres.<ref>) passed as --db-url from an environment variable.
- List migration history, run db push --dry-run --include-all, show me the plan. If the remote
  has objects the migrations do not know, stop and ask. Then push.
- Deploy save-entry, delete-account, send-push, send-reminders. Set secrets and the Vault cron
  secret. Confirm all three reminder jobs exist and run successfully.
- Edge Functions must answer preflight and allow only https://localhost (Capacitor Android) and
  our two web addresses. Test a card save from all three.
- No seeded account with a known password may exist on hosted. Test with temporary users with
  random passwords and remove them. Run RLS and role tests and the security advisor on hosted.
- Verify the first-admin script and that TOTP ENROLMENT (not only verification) has a screen.

PHASE 2: GOOGLE SIGN-IN (F-03)
First reproduce on web and Android and record the exact error text. Then fix the matching cause:
- NATIVE_GOOGLE_NOT_CONFIGURED: implement native sign-in with a maintained Capacitor plugin
  (for example @capgo/capacitor-social-login, version matching our Capacitor).
- webClientId is the WEB client ID, never the Android one. Send the SHA-256 hex of a random
  nonce to Google and the raw nonce to supabase.auth.signInWithIdToken. Do not pass extra
  scopes unless the plugin's Android setup for them is done.
- "Developer console is not set up correctly", code 10 or 28444: package name or SHA-1 mismatch.
- "Unacceptable audience": add the client IDs to the Supabase Google provider, web ID first.
- redirect_uri_mismatch: the Web client redirect URI must be
  https://bejrmaqxujrtezgezqiw.supabase.co/auth/v1/callback
- Returns to localhost: fix Supabase Site URL and Redirect URLs.
- "Access blocked": consent screen is in testing; I add testers or publish it.
- Lands on pending: not a Google fault; email is not invited. Say so clearly on screen.
- Web uses signInWithOAuth with PKCE and a callback route. Admin keeps password plus TOTP.
- If Turnstile is on in Supabase, every password, sign-up and reset call must send a captcha
  token, and the widget must allow localhost and both web hosts.
Print the debug and release SHA-1 and SHA-256 for me. Each signing key needs its own Android
OAuth client. Test sign-in, sign-out, a second account, cancel, and no network.

PHASE 3: FIX THE AUDIT FINDINGS, each with a failing test first
- F-04: store the Supabase session on Android in Keystore-backed secure storage, migrate any
  existing session, exclude it from Android backup.
- F-05: drain the offline queue on start, resume, reconnect and session restore, with backoff,
  version conflict screen and no crossing between users.
- F-06: fetch an announcement by id when not cached; cache per user; seen and acknowledge; test
  a notification tap with the app closed. Finish the list sync.
- F-07: public = privacy, terms, deletion request page. Any signed-in user, even pending or
  suspended, may sign out and delete their account. Every other route passes the full gate.
- F-08: connect login history.
- F-09: list every preview or blocked admin control. Wire it or remove it. Required: single and
  CSV invite, approve, guardian confirm, suspend, move batch or center, devotee history,
  inactive list, center scores, announcements, audit log. No preview mode in production builds.
- F-10: separate consent and toggles for Reminders and Announcements.
- F-14: split large bundles.
- Also prove: stale save cannot overwrite; an invite cannot claim an assigned account;
  in-charges cannot cross centers or raise roles; last card date never moves backwards; cards
  keep their batch and center; bulk invite works; minimum-version screen with an APK link.

PHASE 4: CLIENT SCOPE (no half-working screens)
- Hide Syllabus until official lists exist. Hide media upload; posts are text and https links.
- While scoring is TEST_ONLY, show "Provisional scores: official chart pending". The production
  build must fail if TEST_ONLY rules are present.
- No developer wording, placeholder legal text or dead button anywhere.
- Polish every screen: loading, empty, error, offline; 360 px; 200% font; dark mode; keyboard
  not covering inputs; Android back button.

PHASE 5: EMAIL AND NOTIFICATIONS
- Once I verify the domain, configure Resend SMTP in Supabase. Keep Confirm email ON. Test
  sign-up and reset with an address that is not mine. Without a domain, report email as BLOCKED
  and remove the sign-up link from the client build.
- Android push: google-services.json locally and as a CI secret; service account only in Edge
  Function secrets. FCM HTTP v1 sends one token per request: chunk, save progress, resume,
  back off, delete dead tokens. Test foreground, background, closed and tap on my phone.

PHASE 6: HARDEN
- Attack tests on hosted TEST for every table, function and role, including swapped ids, forged
  scores, self-approval and calling cron functions.
- Input size limits and rate limits. CORS and CSP tight. No secret in repo, history, web bundle
  or APK. Release build not debuggable, no cleartext traffic. Dependency audit clean.
- Load test card saves at a level safe for the Free plan. Set up an encrypted nightly backup
  and prove one restore locally, including sign-in accounts.

PHASE 7: VERCEL
- Two projects from the same repo: apps/admin and apps/mobile, building packages/shared.
- vercel.json in each: SPA rewrite and security headers matching the CSP we need. Move the
  header test from Cloudflare to these files and disable the unused Cloudflare deploy.
- Only VITE_ publishable values, pointing to TEST. Add both addresses to Supabase redirect
  URLs, Turnstile hosts and the CORS list.
- Verify on the deployed URLs: refresh on a deep link, /privacy and /terms, headers, Google
  login, admin TOTP login, installable web app.

PHASE 8: SIGNED APK
- Create the release keystore once, outside the repo. Tell me to back it up in two places; a
  lost key means users must uninstall to update.
- Build a signed release APK (and AAB). versionName 1.0.0, versionCode 1.
- Prove: apksigner verify passes, package and target SDK correct, not debuggable, bundle points
  to hosted TEST with no localhost, 127.0.0.1 or 10.0.2.2. Record SHA-256.
- Register the release SHA-1 for Google sign-in and retest with THIS APK.

PHASE 9: ACCEPTANCE ON A REAL PHONE (guide me step by step)
1 fresh install  2 Google login  3 email sign-up and reset  4 consent and profile
5 invite and approval  6 save a card  7 see the same card in the Vercel admin
8 edit it  9 offline save then reconnect  10 announcement in all three app states
11 reminder, and none after completion  12 suspend blocks access  13 reboot keeps login
14 sign out  15 delete account
Fix every failure and rerun the whole list on the final APK.

PHASE 10: HANDOVER
Deliver in release-pack/: APK and SHA-256, both URLs, install steps, devotee and in-charge
quick guides, how the client creates their own admin with TOTP (no shared passwords), known
limits, rollback steps, the refreshed 30-row matrix.
End with two separate verdicts: CLIENT UAT (READY or NOT READY) and PRODUCTION (READY or NOT
READY), each with every open item. Never merge them.

PRODUCTION (only after my official inputs and APPROVE LIVE)
Load the chart and pass every golden card exactly; enable syllabus; migrate LIVE with no test
data; backups or Supabase Pro in place; point Vercel and a new APK (higher versionCode) to
LIVE; repeat Phases 6 to 9.

---

## TOP-UP TO THE MAIN PROMPT (WINS WHERE THE TWO DIFFER)

TOP-UP TO THE MAIN PROMPT. Where the two differ, this wins.
Save both prompts to docs/FINAL_PROMPT.md and reread them after any restart or context loss.
If work has started, check each item below against what exists and fix the gaps.

MY VALUES (ask me for any left blank; never invent them)
- Client organization: [ ]
- App name shown on phone: [ ]
- Support and grievance email: [ ]
- Client admin email(s): [ ]
- Center names and batch names: [ ]
- Client testers' common phone brands: [ ]

A. CORRECTED ORDER
Phase 0, 1, 1B (below), then an early Vercel deploy of both apps to fix their permanent
addresses, then 2, 3, 4, 5, 6, finish 7, 8, 9, 10. Google redirects, consent screen, email
links, Turnstile and CORS all depend on those addresses. Use only the stable production
addresses, never preview URLs, and no Vercel login wall on the client's pages.

B. PHASE 1B: STARTING DATA ON HOSTED TEST
Write an idempotent seed with NO users or passwords: centers, batches, channels, TEST_ONLY
score rules for every batch, privacy and terms versions, minimum app version, feature
switches. Then create my admin and the client's admin through the first-admin script, each
setting their own password and TOTP. Prove: invite > sign in > consent > save card > see it
in admin, with no manual database edits.

C. HOSTED SETTINGS (migrations do not set these)
Compare and report: email confirmation, Site URL, redirect list, Google provider, TOTP,
rate limits, refresh token rotation, CAPTCHA, per-function verify_jwt. Never run config push
without showing me the difference first. No workflow may deploy to LIVE without my manual
approval, although LIVE secrets already exist in GitHub.

D. SIGN-IN AND EMAIL
- Public routes: sign in, sign up, Google callback, email confirm, forgot and new password,
  privacy, terms, deletion request. Everything else follows the F-07 rule.
- Confirmation and reset links must work when opened on a different browser or device. Use
  token_hash email links to a web page that verifies only after the user taps a button, so
  mail scanners cannot use up the link. Do not depend on a PKCE verifier stored in the app.
- One invited email using Google and then password, or the reverse, stays ONE profile.
- After SMTP setup, set the Supabase email rate limit and check the provider's daily cap
  against the number of testers. Give me an invite-wave plan for 2,000 users.

E. DATA AND OFFLINE
- A queued card outside the edit window is kept and shown with the reason; the in-charge can
  unlock that date. Never delete it silently.
- Unreadable secure storage signs the user out cleanly; it never crashes or loses the queue.
- Test 11:59 PM and 12:00 AM IST, wrong phone clock, and one account on two phones.
- Every card records its rule version. TEST_ONLY cards and accounts never move to LIVE.

F. NOTIFICATIONS
Create the Android notification channel and a proper small icon. Ask permission on Android
13+, and work if refused. Register the tap listener at startup. A deleted or inaccessible
post shows a clear message. Test on the client's phone brands with battery saving on, and
write down what force-stop and battery limits prevent. Web push is out of scope for v1.

G. SUPPORT AFTER HANDOVER
- Error reporting for web, Android and functions, with no personal data.
- In Settings: app version and a short support code the admin can match.
- Alerts for failed reminders and function errors.
- A maintenance message and switches to pause reminders, announcements and sign-up.
- The free Supabase project can pause when idle: monitor it and tell me what to upgrade
  before the client depends on it.

H. WEB DEPLOY
index.html and the service worker are not cached; hashed assets are cached long. Show an
"update available" prompt and prove an old installed web app picks up a new deploy. The admin
site is not indexed and stores no devotee data offline. Changing a VITE_ value needs a rebuild.

I. APK
- Confirm now that package org.sadhana.app is free to use on Play; it is permanent. Ask me
  before changing it.
- Final icon, splash and app name. No TEST_ONLY preview controls.
- The release build FAILS if google-services.json or any required build value is missing.
- If code shrinking is on, retest login, storage and push on the release APK.
- Explain how to keep the same signing key if we later publish on Play, so testers do not
  have to uninstall.
- Uninstall any debug build before installing the release APK.

J. EXTRA ACCEPTANCE TESTS
16 low-end Android phone  17 Android 13+ permission refused  18 iPhone web app added to home
screen: login, save, reopen  19 upgrade APK 1.0.0 to a higher versionCode without losing login
or queued cards  20 one person who did not build it completes first login and a card unaided.
Owner-only checks stay NOT VERIFIED until I report the result.

K. HANDOVER EXTRAS
- One page listing who owns Supabase, Vercel, Google Cloud, Firebase, domain, email, GitHub
  and keystore, with monthly costs. No secrets in it.
- Known limits in plain words: provisional scores, no syllabus, no media upload, English only,
  no web push, test data will be removed.
- A client sign-off sheet with the phone tests, and a plan to delete test data after UAT.

FINAL SELF-CHECK
Start from a fresh clone, rebuild, redeploy and rerun all checks. List everything you did NOT
test. Do not write READY while any required item is FAIL, BLOCKED or NOT VERIFIED.
