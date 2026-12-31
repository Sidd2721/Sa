# Sadhana Release 1 Known Limits

Written in plain language for the client team and testers:

1. **Email + Temporary Password Login Only (No Google Sign-In / Self Sign-Up in Release 1):**
   Staff create devotee accounts from the Admin Dashboard (**Accounts** tab) and share a one-time temporary password. Devotees must set their own password on first login. Google Sign-In, public self-sign-up, and automated email reset links remain disabled in Release 1.
2. **Wake & Chanting Marks Pending Confirmation:**
   Official scoring rules from **28 December 2026** onward score **Sleep**, **Day Rest**, **Morning Program** (`45/day`), **Reading**, **Hearing/Classes**, **Sloka**, and **Seva/Preaching** across the 10 official batches. **Wake** and **Chanting** values are stored and shown, with marks marked `"marks pending"` until confirmed (see [`OPEN_SCORING_QUESTIONS.md`](OPEN_SCORING_QUESTIONS.md)). Cards before `2026-12-28` stay read-only under their historical rule version.
3. **Local Android Reminders Only (No Server FCM Push / No Web Push):**
   On Android, Sadhana schedules local daily reminders at **19:00, 21:00, and 22:30 IST** for 30 days ahead and cancels today's reminders once today's card is marked complete. Legacy server push and reminder cron jobs are unscheduled. Web users check updates inside the **Updates** tab.
4. **No Syllabus Tab & No Media Uploads:**
   Syllabus (Camp/Vani) and image/file uploads are hidden in Release 1. Announcements support plain text and `https://` links only.
5. **English Only:**
   The interface and guides in Release 1 are in English only.
6. **Android Battery Saving & Force-Stop Behavior:**
   - If a user **Force-Stops** the Android app in system settings, Android OS cancels scheduled local alarms until the user reopens the app.
   - Aggressive OEM battery savers (Xiaomi MIUI/HyperOS, Oppo/Realme ColorOS, Vivo FuntouchOS, Samsung sleeping apps) can delay inexact local alarms while the screen is off.
   - If a user refuses notification permission on Android 13+, Sadhana continues working normally for cards, weekly progress, and in-app updates without crashing.
7. **UAT Test Data Will Be Cleaned Before Production:**
   Any `TEST` centers, batches, or test accounts created during UAT live strictly in **TEST** (`bejrmaqxujrtezgezqiw`) and will not move to **LIVE**.
