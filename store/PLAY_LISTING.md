# Google Play Store Listing — Sadhana (Draft)

> [!IMPORTANT]
> **Pre-Release / Test-Only Status:** Sadhana is NOT ready for Play production. Release signing, official scoring inputs (`docs/inputs/`), native Android Google Sign-In, Firebase Cloud Messaging (`google-services.json`), and lawyer-reviewed Privacy/Terms text are currently **BLOCKED** pending owner inputs.

## App Identity

- **App name:** `Sadhana`
- **Android package ID:** `org.sadhana.app`
- **Target SDK / Min SDK:** `targetSdk 37` / `minSdk 26`
- **Visual design:** Peacock Dawn v4 light theme (`#FFFDF8` ivory canvas, `#115E67` peacock teal, `#E8B23A` saffron gold, `#B3362B` kumkum accents).
- **Distribution model:** Invitation-only account access managed by center in-charges and administrators (no public sign-up).

## Short Description (70 / 80 characters)

Daily sadhana card tracker, progress view, and center updates.

## Full Description (Draft)

Sadhana helps devotees record their daily spiritual practice cleanly and consistently, even on low-cost phones or intermittent mobile connections.

**What you can do:**
- **Home & Daily Sadhana Card (`Home` / `Card` tabs):** View your Monday–Sunday week strip, tap **Fill today's card** / **Edit today's card** from the Home hero, and log sleep, wake time, chanting, reading, hearing, morning program, sloka, day rest, and seva in India Standard Time (`Asia/Kolkata`). Cards can be filled for today and the previous two days (or an unlocked date granted by your center in-charge).
- **Offline-First Drafts:** When your phone is offline, saved cards stay safely on your device ("Saved on this phone, not yet sent") and can be retried once connected. Queued items are isolated per signed-in account.
- **Progress & Calendar:** Track consecutive complete-card streaks (when > 0), weekly totals, and past entries in a calm, non-shaming calendar with a quick day sheet.
- **Center Scores, Updates & Syllabus:** View center participation averages (shown only when 5 or more eligible devotees belong to the center), read one-way center/batch announcements under **Updates**, and check **Camp** / **Vani** syllabus progress (awaiting official syllabus items).
- **Account & Consent Controls (`You` tab):** Review privacy and terms, manage reminder preferences, inspect your 12-month sign-in history, sign out on one device or all devices, or permanently delete your account.

**Note on Access:**
New accounts require an invitation from a registered center. Under-18 devotees remain pending until a center in-charge confirms guardian consent.

## Store Assets Status

| Asset | Path / Spec | Status |
|---|---|---|
| App icon (`512x512` PNG) | `apps/mobile/public/icon-512.png` | Created (Peacock Dawn v4 lotus emblem) |
| Adaptive launcher icons | `apps/mobile/android/app/src/main/res/mipmap-*/` | Created (Peacock Teal `#115E67` + gold/kumkum lotus) |
| Splash screen drawables | `apps/mobile/android/app/src/main/res/drawable*/splash.png` | Created (Ivory `#FFFDF8`–`#FBF6EA` + kumkum top line) |
| Feature graphic (`1024x500` PNG) | Required by Google Play Console | **NOT CREATED** (owner/designer input needed) |
| Phone screenshots (360px / 1080p) | Browser captures (`docs/screens/`) vs real device | Headless browser screenshots pending `@verifier`; real-device screenshots **NOT RUN** |
| Release AAB & signing keystore | Play Console closed test | **BLOCKED** (debug APK only; owner keystore/Play secrets required) |

## Known Limitations in Current Build (Must Resolve Before Production)

1. **Scoring rules (`TEST_ONLY`):** Official score chart, batch targets, and syllabus lists are missing from `docs/inputs/`; scoring is visibly marked **BLOCKED** in the app.
2. **Native Android Google Sign-In:** Currently throws `NATIVE_GOOGLE_NOT_CONFIGURED` until the Android OAuth client and native adapter are added.
3. **Push Notifications (FCM):** `google-services.json` and backend Firebase service account are not configured; real-device push is **NOT RUN**.
4. **Legal pages (`/privacy`, `/terms`):** Awaiting owner organization name, grievance email, and lawyer review.
