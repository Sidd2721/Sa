# Sadhana Known Limits (v1 / UAT Scope)

Written in plain language for the client team and testers:

1. **Provisional Scores Only:**
   All screens show **"Provisional scores: official chart pending"** until the official center/batch score chart and 5–10 golden cards per batch are supplied in `docs/inputs/`. Production builds refuse to compile while `TEST_ONLY` scoring rules remain active.
2. **No Syllabus Tab Yet:**
   The **Camp** and **Vani** syllabus tabs are hidden in both the devotee app and admin dashboard until the official syllabus lists are supplied.
3. **No Media / File Uploads:**
   Announcements and posts support **plain text and `https://` links only**. Image/audio/video uploads and raw HTML are disabled.
4. **English Only:**
   The interface and guides in v1 are in English only.
5. **No Web Push Notifications:**
   Push notifications (announcements and evening reminders at 7:00 PM, 9:00 PM, and 10:30 PM IST) work on the **Android app** via Firebase Cloud Messaging. iPhone Safari Web App users do not receive web push in v1 (they see updates inside the **Updates** tab).
6. **Android Battery Saving & Force-Stop Behavior:**
   - If a user **Force-Stops** the Android app in system settings, Android OS blocks background FCM wakeups until the user opens the app again.
   - Aggressive OEM battery savers (Xiaomi MIUI/HyperOS, Oppo/Realme ColorOS, Vivo FuntouchOS, Samsung sleeping apps) can delay background notifications until the screen wakes or the app is excluded from battery optimization.
   - If a user declines notification permission on Android 13+, the app continues to work normally for cards, history, and in-app updates without crashing.
7. **UAT Test Data Will Be Removed:**
   All `TEST_ONLY` centers, batches, provisional cards, and tester accounts created during UAT live strictly in the **TEST** environment and will be deleted before or excluded from **LIVE** production launch.
