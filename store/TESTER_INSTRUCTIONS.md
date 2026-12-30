# Sadhana Closed / Internal Tester Instructions (TEST Build Only)

> [!CAUTION]
> **DO NOT TEST AGAINST PRODUCTION / LIVE.** Every build currently targets the **Test** environment (`VITE_SADHANA_ENV=test`, Supabase ref `bejrmaqxujrtezgezqiw`). Never enter real personal passwords or production devotee data.

## 1. Prerequisites (Owner Setup Required Before Live Test)

Before testers can sign in to a hosted Test environment, the owner must complete these **BLOCKED** steps (see `docs/HANDOFF.md` & `docs/VERIFY.md`):
1. Deploy Supabase migrations & Edge Functions to the **Test** project (`bejrmaqxujrtezgezqiw`) and load `supabase/seed.sql` (`TEST_ONLY` data).
2. Configure custom SMTP / Resend domain if testing email invitations or password reset emails.
3. Supply `VITE_TURNSTILE_SITE_KEY` / server `TURNSTILE_SECRET_KEY` if testing Turnstile CAPTCHA.

## 2. How to Install & Sign In

### A. Android Debug Build
1. Install the Test debug APK (`org.sadhana.app`) via USB (`npm run android:install`) or sideloading.
2. Disconnect USB and launch **Sadhana** from the phone launcher to verify standalone startup (Peacock Dawn v4 light ivory splash + peacock teal icon).
3. **Sign in using Email & Password** (or `?invite=1` for an invited account) with a `TEST_ONLY` seed account (e.g., `devotee@test.invalid`).
   - **Do NOT expect Native Google Sign-In to work:** On Android, **Continue with Google** currently fails with `NATIVE_GOOGLE_NOT_CONFIGURED` until the Android OAuth client and native adapter are supplied.

### B. iPhone Web App ("Add to Home Screen")
1. Open the hosted Test web URL in **Safari** on iPhone (do not open inside WhatsApp or an in-app browser; embedded browsers show **Open in Chrome** / external browser prompt).
2. Tap **Share** (square with upward arrow) -> **Add to Home Screen** -> **Add**.
3. Open **Sadhana** from the iPhone home screen and verify standalone launch and offline shell loading.

## 3. Core Flows to Test (When Test Backend Is Live)

1. **Auth Gates Order:** Sign in -> Review terms (`consent`) -> Your profile (`profile`) -> Guardian confirmation (if under 18) -> Waiting for approval (`pending`) / Account unavailable (`blocked`) -> Reminder choice (`reminders`) -> **Home** (`/`).
2. **Home & Daily Card (`/card`):** Use the floating bottom tab bar (**Home / Card / Updates / You** on mobile, side rail on tablet/desktop) or tap **Fill today's card** on the Home hero. Fill a card for today or up to 2 previous days. Scoring uses `TEST_ONLY` rules and displays **BLOCKED** (`—`) until official charts are added to `docs/inputs/`.
3. **Offline Queue:** Enable Airplane Mode, save a card, verify `"Saved on this phone, not yet sent"` appears, reconnect, and retry. Verify queued items are not lost and warn before **Sign out all devices**.
4. **Progress, Calendar, Center, Updates & Syllabus:** Check **Progress** (`/progress`), **Calendar** (`/calendar`, tap a day to open the bottom sheet), **Center** (`/center-scores`), **Updates** (`/announcements`), and **Syllabus** (`/syllabus`, **Camp** / **Vani** tabs).
5. **You (`Settings`) & Account Deletion:** Check **Login history**, **Permissions**, **Install Sadhana on your phone**, and **Delete account** (use a disposable synthetic test account only).
6. **In-Charge / Admin Dashboard:** Sign in to the Admin web app with a staff account (`inchargetest1@test.invalid` or `admin1@test.invalid`), complete **TOTP (`aal2`)**, verify 30-minute idle lock, `Ctrl+K` own-scope command search, center scoping, mobile card view (`< 640px`), and dangerous-action confirmation dialogs.

## 4. Explicitly NOT RUN / BLOCKED Items (Record Honestly)

Testers and reviewers must **NOT** mark the following as verified until owner credentials and real devices are tested:
- **Google Sign-In (Android native & real web OAuth redirect):** **BLOCKED / NOT RUN** (`docs/MANUAL_TESTS_B2.md`).
- **Real Email / Password Reset / Bulk Invite Emails:** **BLOCKED / NOT RUN** (SMTP domain pending).
- **FCM Push Notifications & Scheduled Reminders:** **NOT RUN** (`google-services.json` and `FIREBASE_SERVICE_ACCOUNT_JSON` absent; `docs/MANUAL_TESTS_FCM.md`).
- **Official Score Chart, Golden Cards & Syllabus:** **BLOCKED** (`docs/inputs/` missing; `TEST_ONLY` placeholders only).
- **Physical Android Phone & Physical iPhone Testing:** **NOT RUN**.
- **Play Console Closed Test (12 testers / 14 days) & Release AAB Signing:** **BLOCKED / NOT RUN**.
