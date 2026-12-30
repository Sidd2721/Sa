# Sadhana Version 1 Known Limits (Simplified UAT Scope)

Written in plain language for the client team and testers:

1. **Google OAuth or Email + Temporary Password Login (No public self-sign-up in v1):**
   Staff create devotee accounts from the Admin Dashboard and receive a **one-time temporary password**. Devotees may sign in with the deployed Google OAuth flow or with email + temporary password; temporary-password users must change their password immediately on first login. Public sign-up and email self-reset (`token_hash` / Resend SMTP) remain **deferred**. Real Google round-trip and native Android Google checks are still owner verification tasks.
2. **Provisional Scores Only:**
   All screens show **"Provisional scores: official chart pending"** until the official center/batch score chart and 5–10 golden cards per batch are supplied in `docs/inputs/`. Production builds refuse to compile while `TEST_ONLY` scoring rules remain active.
3. **Local Android Reminders Only (No FCM Server Push / No Web Push in v1):**
   - On Android, Sadhana schedules **local daily reminders at 19:00, 21:00, and 22:30 IST** for 30 days ahead (`@capacitor/local-notifications`) and cancels today's reminders once today's card is marked complete.
   - Server FCM push notifications (`send-push` / `send-reminders`) and web push are **not active in v1**. Announcements appear inside the **Updates** tab when opened.
4. **Hidden v1 Screens & Features (Deferred):**
   - **Syllabus** (Camp/Vani), **Media / File Uploads** (announcements support plain text + `https://` links only), **CSV Bulk Invite**, **Scheduled Announcements / Read Acknowledgements UI**, **Scoring Rules UI**, and **Audit Log UI** are hidden in v1.
   - Cloudflare Workers web deployment, Play AAB bundle, R8/ProGuard shrinking (`minifyEnabled false`), k6 load testing, and live DB restore drill are **deferred to production**.
5. **English Only:**
   The interface and guides in v1 are in English only.
6. **Android Battery Saving & Force-Stop Behavior:**
   - If a user **Force-Stops** the Android app in system settings, Android OS cancels or blocks scheduled local alarms until the user opens the app again.
   - Aggressive OEM battery savers (Xiaomi MIUI/HyperOS, Oppo/Realme ColorOS, Vivo FuntouchOS, Samsung sleeping apps) can delay inexact local reminder alarms when the screen is off.
   - If a user declines notification permission on Android 13+, Sadhana continues working normally for cards, history, and in-app updates without crashing.
7. **UAT Test Data Will Be Removed:**
   All `TEST` centers, batches, provisional cards, and tester accounts created during UAT live strictly in the **TEST** environment and will be deleted before or excluded from **LIVE** production launch.
