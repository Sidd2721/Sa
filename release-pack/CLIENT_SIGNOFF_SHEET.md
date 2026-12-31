# Sadhana Release 1 Client Sign-Off & Real Phone Acceptance Sheet

> [!IMPORTANT]
> Owner-only and physical-device checks stay **`NOT VERIFIED`** until the owner/client tester runs them on **`release-pack/sadhana-v1.0.7-code8.apk`** and the live Vercel URLs (`BUILD_SHA = 72903f1`, tag `v1.0.3-uat`) and reports the result.

- **Release 1 APK:** `release-pack/sadhana-v1.0.7-code8.apk` (`versionName 1.0.7`, `versionCode 8`, commit `72903f1`)
- **APK SHA-256:** `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951`
- **Mobile URL:** `https://sadhana-mobile.vercel.app` (`/version.json` commit `72903f1`, `1.0.7`, `androidCode 8`)
- **Admin URL:** `https://sadhana-admin-delta.vercel.app` (`/version.json` commit `72903f1`)

| # | Release 1 Acceptance Scenario | Expected Result | Status | Tester / Date / Notes |
|---:|---|---|---|---|
| 1 | Fresh install & `/version.json` | Uninstall debug APK first; `sadhana-v1.0.7-code8.apk` installs cleanly (`debuggable=false`) and matches `/version.json` (`72903f1`) | NOT VERIFIED | |
| 2 | Admin creates account (`Accounts` tab) | Admin (`aal2`) creates devotee in one of 10 official batches; one-time temporary password shown once | NOT VERIFIED | |
| 3 | Forced password change | Devotee signs in with Email + Temp Password, sets new password (`>= 8` chars), `must_change_password` cleared | NOT VERIFIED | |
| 4 | Consent, profile & reminder perm | Privacy/Terms/Profile save cleanly; Android 13+ notification refusal does not crash | NOT VERIFIED | |
| 5 | Batch fields & "Same as yesterday" | Only batch fields shown; "Same as yesterday" copies ONLY `sleep`, `wake`, `day_rest` | NOT VERIFIED | |
| 6 | Strict validation & earned marks | Field validation errors stay on field (not queued); valid save shows earned marks & why | NOT VERIFIED | |
| 7 | Week tab & 10-batch scoring | 7 dots, weekly bars (`"so far this week"`), Soul/Body/Seva/Reading/Hearing, calendar, `Sahadev` excluded | NOT VERIFIED | |
| 8 | Admin 5-tab match & Follow up | `Today` (`Filled X of Y`, `Updated at`, Follow up + Copy, 14-day, weakest practice) & `Devotees` 4-week view match | NOT VERIFIED | |
| 9 | Offline draft, kill & reconnect | Draft survives kill; `"Waiting to send"` drains on reconnect; 2-phone edit shows 409 conflict | NOT VERIFIED | |
| 10 | Updates & relaxed filter | Announcements allow `"marks"`/`"phone"`/`"email"` + `https://`; block real email/phone digits/HTML | NOT VERIFIED | |
| 11 | Local Android IST reminders | Fires at `19:00`/`21:00`/`22:30` IST with app closed; cancels today when card marked complete | NOT VERIFIED | |
| 12 | Reboot & schema version guard | Reboot keeps Keystore login; mismatched `schema_version` fails with `"Please update the app"` | NOT VERIFIED | |
| 13 | Suspend & reset on signed-in phone | Suspended/reset user loses access cleanly on signed-in phone; can still sign out or delete | NOT VERIFIED | |
| 14 | 360px / 200% / Dark / Back / Keyboard | Usable light & dark layouts, 44px+ targets, keyboard safe, hardware back works cleanly | NOT VERIFIED | |
| 15 | Sign out, Delete & `adb logcat` | Password-reauth delete removes account; `adb logcat` has zero crashes and zero PII | NOT VERIFIED | |
| 16 | iPhone Safari PWA | Installs via Safari Add to Home Screen; login, save, reopen, and offline drain work | NOT VERIFIED | |
| 17 | Encrypted backup & restore drill | Nightly AES-256-GCM backup (`auth` + `public`) restores to isolated TEST; deleted user stays deleted | NOT VERIFIED | |
| 18 | Unaided first-time tester | One person who did not build it completes first login and saves a card unaided | NOT VERIFIED | |

**Client Sign-Off:**
- Name & Role: ______________________________
- Date: ______________________________
- Open Scoring Policy Questions Confirmed (`OPEN_SCORING_QUESTIONS.md`): `YES / NO`
- UAT Decision (`APPROVED FOR NEXT STAGE` / `CHANGES NEEDED`): ______________________________
