# Sadhana Version 1 Real Phone UAT Checklist (Android APK + iPhone PWA)

> [!IMPORTANT]
> Run every check against the **TEST** environment (`https://sadhana-mobile.vercel.app`, `https://sadhana-admin-delta.vercel.app`, and `release-pack/sadhana-v1.0.1-code2.apk`, `versionCode 2` / `versionName 1.0.1`). Never mark any item `PASS` until directly observed on a physical phone.

## Before Starting
1. Confirm hosted TEST migrations (`0001`..`202612300007`) and Edge Functions (`save-entry`, `delete-account`, `create-account`) are deployed.
2. Uninstall any older **debug** APK from the Android phone before installing `sadhana-v1.0.1-code2.apk`.
3. Have USB debugging ready if capturing logs (`adb logcat -s Capacitor:V sadhana:V Chromium:E` — never share logs containing passwords, tokens, or personal info).

## A. Version 1 Android Physical Phone Tests

- [ ] **1. Install APK:** Signed release APK (`1.0.1` / `versionCode 2`, `org.sadhana.app`) installs cleanly on Android without crash or debuggable flags.
- [ ] **2. Admin Creates Devotee Account:** Admin signs in at `https://sadhana-admin-delta.vercel.app` (Email + Password + TOTP `aal2`), opens **Devotees -> Create devotee account**, creates a devotee, and copies the one-time temporary password (`temp-password-once`).
- [ ] **3. First Login & Forced Password Change:** On the Android app (`SignInScreen`, Email + Password only), sign in with the email + temporary password -> app immediately gates on **Change password**, enforces `>= 8` chars, updates password + clears `must_change_password`, and advances cleanly.
- [ ] **4. Consent, Profile & Local Reminder Choice:** Accept Privacy & Terms (`consent`), confirm/fill Name + Birth Date (`profile`), and enable daily local reminders (test Android 13+ notification permission both allowed and refused).
- [ ] **5. Save Card & Provisional Scores:** Fill Today's card and tap **Mark complete** -> saves cleanly, shows `"Provisional scores: official chart pending"`, and updates streak.
- [ ] **6. See Card & Who Filled Today in Admin:** Refresh `https://sadhana-admin-delta.vercel.app` -> **Who filled today** and the devotee's card history show the exact saved card.
- [ ] **7. Edit & Reload Card:** Reopen `/card` -> saved values hydrate automatically (not blank); edit and save updates revision cleanly; verify two-device edit triggers 409 conflict showing both versions.
- [ ] **8. Offline Sync (Airplane Mode + App Kill):** Turn on Airplane Mode -> save a card (queued) -> force-close/kill app -> reopen offline (queued card still visible) -> turn network back on -> queued card auto-syncs with no duplicates.
- [ ] **9. Announcement in Updates Tab:** Admin publishes a text + `https://` announcement -> devotee opens **Updates** tab and sees the announcement cleanly (no HTML/media upload).
- [ ] **10. Local Reminder With App Closed & Cancel on Complete:** Keep app closed (not force-stopped) around scheduled test/IST window (`19:00`, `21:00`, `22:30` IST) -> verify local reminder arrives when card is incomplete, and is cancelled once today's card is marked complete.
- [ ] **11. Reboot Persistence:** Reboot the Android phone -> reopen Sadhana -> user remains signed in via Android Keystore secure storage.
- [ ] **12. Suspend Blocks Access & Admin Password Reset:** Admin suspends devotee -> app blocks data while still allowing **Sign out** / **Delete account**. Reactivate & test **Reset temporary password** -> devotee is forced to change password again on next login.
- [ ] **13. 360px / 200% Font / Dark Mode / Keyboard & Back Button:** Verify usable layout at 360 px, 200% font, Dark/Light theme toggle, keyboard not covering inputs, and hardware back button.
- [ ] **14. Sign Out & Delete Account:** Test **Sign out** (with unsent-queue warning if offline), sign back in, and test **Delete my account** (password re-authentication + confirmation dialog) -> user and personal rows are deleted cleanly.
- [ ] **15. `adb logcat` Check:** Inspect `adb logcat` during login, save, and offline error -> zero uncaught crashes and zero passwords/tokens/PII logged.

## B. iPhone Safari Web App (PWA) Checks

- [ ] **iOS-1. Add to Home Screen:** Open `https://sadhana-mobile.vercel.app` in **Safari** -> Share -> **Add to Home Screen**.
- [ ] **iOS-2. Login, Change Password & Save Card:** Sign in with email + temporary password -> set new password -> save today's card -> force-close and reopen -> session and card persist.
- [ ] **iOS-3. Offline Queue & Reconnect:** Switch iPhone to Airplane Mode, save a card edit, reconnect -> queued edit drains cleanly.
