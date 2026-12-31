FINAL COMPLETION PROMPT. This replaces all earlier prompts. Save it as docs/FINAL_PROMPT.md.
Do the whole job: fix, redesign, test, commit, push, deploy, build the APK, hand over.

=== CONTEXT (verify before changing) ===
Sadhana: devotees fill a daily practice card; in-charges see their center; admins see all.
Folder C:\dev\Sadhana only. Repo github.com/Sidd2721/Sa, main at fbc2d65.
apps/mobile (React + Capacitor, org.sadhana.app), apps/admin, packages/shared, supabase.
Supabase TEST bejrmaqxujrtezgezqiw. Web: sadhana-mobile.vercel.app and
sadhana-admin-delta.vercel.app. Login: email + password accounts created by staff; staff
also use TOTP. Google stays hidden. Reminders are Android local notifications.

=== RULES ===
TEST only; LIVE needs me to type APPROVE LIVE. New migrations only; no hosted reset; no force
push. Never print or commit secrets. Never invent marks or targets. PASS needs test output;
searching source text is not a test. If blocked, finish everything else and say exactly what I
must do. Keep docs/FINAL_STATUS.md current so a new session can resume from this prompt.

=== PHASE 1: PROVEN DEFECTS ===
1 open_test_access lets a new verified account, even under 18, become active. Remove that
  path completely. List hosted accounts without an invitation and ask me about them.
2 save_sadhana_entry accepts 999999 rounds and "banana" as sleep, marked complete. Validate
  in SQL: known keys, real HH:MM, whole non-negative numbers, rounds 0-192, slokas 0-20,
  minute fields 0-960 and 1440 in total, required fields valid. Show errors on the field.
3 Every save refreshes all centers. Remove that. Keep a scheduled refresh, refresh the
  previous week after it locks, and after move, suspend or approval.
4 Unschedule server push and reminder cron jobs.
5 Dashboard builds totals from 50 devotees and limit(5000). Count on the server; paginate.
6 Weekly quota compares one week with all days since joining. Use weekly targets.
7 Validation errors are queued as offline; a failed card load shows a blank form.
8 Announcement filter rejects "marks", "phone", "email". Block real numbers and addresses.
9 Half-made accounts must not be possible.

=== PHASE 2: OFFICIAL SCORING (replaces provisional_v1) ===
Per week. Read/lectures/classes/seva/preaching in minutes, slokas as a count, "-" = hidden.
Batch             Read SPlec SMlec GS/NS BChari Seva Preach Sloka Rest Morning
Sahadev             60   60    -     -     -     60    -      1    -     -
Sahadev Working    120   60    -     -     -    120    -      1    -    yes
Nakula             150   60    -     -     -    120    -      1    A    yes
Nakula Working     180   60    -     -     -    120    -      2    A    yes
Arjuna             210   60   60    60     -    150   60      1    B    yes
Arjuna Working     300   60   60    60     -    150   90      2    B    yes
Bhima              270   60   60    60     -    150   60      2    B    yes
Bhima Working      300   60   60    60     -    150  150      2    B    yes
Yudhishthira       300   90   90    90     -    150  150      2    B    yes
Brahmacharis       420   90   90     -   270    210  360/day  2    B    yes

Daily: Sleep: before 22:30=25, to 22:44=20, to 22:59=15, to 23:14=10, to 23:29=5,
to 23:44=0, then -5 per further 15 min (times before noon are after midnight).
Rest A: <60=25, 60-90=20, >90=0. Rest B: <45=25, 45-60=20, >60=0.
Morning: Mangal 10, Narasimha 5, Tulasi 5, Guru Puja 5, Class 20 (five toggles).
UNCONFIRMED: wake marks (chart repeats the sleep row): record only, "marks pending".
Chanting (row empty): show progress to 16, no marks. Percentages below are proposed.
Week Mon-Sun. Target % = min(done/target,100), labelled "so far this week". Body = marks /
maximum over past days, missed day 0, floor 0. Soul = average of morning, reading, lecture,
class and sloka %. Seva = average of seva and preaching. Hearing = average of lecture and
class %. Missing items are left out. Both Sahadev batches are outside averages.
Rules are data per batch with effective dates; only the server calculates. New chart starts
Monday 28 December 2026; ask me before removing TEST cards from that date. Add a card schema
version, reject old-app cards with "Please update", raise min_android_code, never drop queued
drafts. Create the ten batches per center and a way to move devotees. Seeds must not
overwrite official rules.
Golden tests: sleep 22:29=25, 22:30=20, 23:30=0, 23:45=-5, 00:10=-10. Rest A 59=25, 60=20,
91=0. Rest B 44=25, 45=20, 61=0. Arjuna sleep 22:20 + rest 40 = 50/50. Nakula sleep 22:45 +
rest 60 = 35/50; Mangal + Class = 30/45. Reading 150 of 300 = 50%.

=== PHASE 3: DESIGN (simple, calm, attractive) ===
Tokens: teal #115E67 (hover #0D4B52), gold text #7A5300, gold accent #F1DFAA, page #FBF9F2,
solid white cards (no glass), radius 16, spacing 4/8/12/16/24, Source Sans 3 body at 16px+,
Source Serif 4 headings. One primary button per screen, 44px targets, status always icon +
word + colour. Light and dark.

Devotee app, three tabs: Today, Week, Updates; gear for Settings.
- Sign in: "Use the account your center gave you". "Forgot password? Ask your in-charge."
- Today: greeting, "Thursday, 31 December", "5 of 8 done"; cards in order: Rest (slept, woke,
  day rest chips), Morning program (5 chips with marks), Practice (rounds stepper, reading
  +15/+30), Classes and seva (each "30 of 60 this week"), Sloka. Sticky bar: save state and
  Save. After saving: marks earned and why. "Same as yesterday" copies ONLY sleep, wake, rest.
- Week: seven day dots; a bar per target with time left and per-day amount; Soul, Body, Seva,
  Reading, Hearing bars; calendar; center averages ("needs 5 members").
- Updates: list, detail, unread dot. Settings: change password, reminders, "How marks work"
  (generated from batch rules), sign-in history, privacy, terms, sign out, delete account.
Admin: Today, Devotees, Updates, Accounts, Settings.
- Today: filled X of Y, not filled, inactive, "Follow up" list with reason and copy button,
  14-day participation, weakest practice.
- Devotees: search, filters, row opens person page with 4 weeks, targets and cards.
- Accounts: create, show temporary password once, reset, suspend in a row menu with confirm.
Every screen: skeleton loading, helpful empty, error with Retry, offline. No developer words.
Save a draft on every change. Works at 360px and 200% font; keyboard and screen reader labels.
Home loads with one server call.

=== PHASE 4: SECURITY AND RELIABILITY ===
Test all five Edge Functions (verify_jwt=false) with no, forged and expired token and wrong
roles. Anon may run only pre-login functions. Check hosted sign-up off, Google off, TOTP on,
allowed origins. Suspend and reset end existing access. Test offline, slow network, killed
app, two phones, midnight IST, week and year change, 2,000 devotees. Error reporting without
personal data. Nightly encrypted backup and one local restore. Hide syllabus and uploads.

=== PHASE 5: TEST, COMMIT, DEPLOY ===
1 Real Postgres tests for every golden case and role; browser tests for the full flow.
2 Small commits per phase with the configured GitHub identity; push main; CI and security
  checks green; tag v1.0.0-uat. Never upload the APK to a public release.
3 Deploy using SUPABASE_TEST_POOLER_URL from .env.supabase.local: list, dry run, push, seed,
  functions, settings. Stop only for unknown remote objects or destructive changes.
4 Create my admin and the client admin with their own TOTP.
5 Deploy both Vercel apps; show commit at /version.json and in Settings; confirm they match.
6 Build the signed release APK from that commit with a higher versionCode, keystore
  C:\dev\Sadhana-keys\sadhana-release.jks. Verify signature and TEST URL only.
7 Repeat the full loop per role on the live web and the APK.

=== PHASE 6: HANDOVER ===
release-pack/: APK + SHA-256, both links, install steps, one-page devotee and admin guides,
known limits, unconfirmed scoring questions, numbered phone checklist, client sign-off sheet.

FINAL REPORT: each item PASS / FAIL / NOT TESTED with proof; commit, links, APK path and
hash; my actions. Say READY FOR CLIENT TRIAL only if nothing is FAIL or NOT TESTED except my
phone checks. Do not say production ready.
