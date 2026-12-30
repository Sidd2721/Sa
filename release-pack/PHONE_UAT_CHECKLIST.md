# Sadhana Real Phone UAT Checklist (Android APK + iPhone PWA)

> [!IMPORTANT]
> Run every check on the **TEST** environment (`https://sadhana-mobile.vercel.app`, `https://sadhana-admin-delta.vercel.app`, and the signed TEST release APK `org.sadhana.app`). Never mark any item `PASS` until directly observed on a physical phone.

## Before Starting
1. Confirm hosted TEST migrations & Edge Functions (`save-entry`, `delete-account`, `send-push`, `send-reminders`) are deployed.
2. Uninstall any older **debug** APK from the Android phone before installing the signed **release** APK.
3. Have USB debugging ready if capturing logs (`adb logcat -s Capacitor:V sadhana:V Chromium:E` — never share logs containing tokens or personal info).

## A. Android Physical Phone Tests (1–20 + UAT Auth/Offline/Push Checks)

- [ ] **1. Fresh Install:** Release APK (`1.0.0` / `versionCode 1`) installs cleanly on Android without crash or debuggable flags.
- [ ] **2. Google Account Picker & Login:** Tap **Continue with Google** -> system account picker appears, sign-in succeeds cleanly (`SignInScreen` -> onboarding gate).
- [ ] **3. Google Cancel & Retry:** Cancel the Google picker or toggle Airplane Mode during sign-in -> plain-English error/cancel notice appears, no spinner lock, retry succeeds once online.
- [ ] **4. Uninvited Pending Account:** Sign in with an uninvited Google email -> Pending screen clearly explains the email is not invited yet and **Sign out & try another account** works cleanly.
- [ ] **5. Consent & Profile Gates:** Accept Privacy & Terms (`consent`), enter Name + Birth Date + optional Phone (`profile`), and test under-18 guardian refusal (`guardian` blocks admin approval until guardian consent is confirmed).
- [ ] **6. Admin Approval & TOTP (`aal2`):** Admin signs in at `https://sadhana-admin-delta.vercel.app` with Google + TOTP (or enrolls TOTP via QR on first login), invites/approves the devotee, and tests center/batch rename (`TEST*` -> real test name).
- [ ] **7. Notification Toggles & Android 13+ Permission:** Choose Reminders & Announcements separately; test both allowing and **refusing** `POST_NOTIFICATIONS` on Android 13+ (app keeps working cleanly without crash).
- [ ] **8. Save Daily Card & Provisional Scores:** Fill Today's card and tap **Mark complete** -> saves cleanly, shows `"Provisional scores: official chart pending"`, and streak updates.
- [ ] **9. Same Card Visible in Vercel Admin:** Refresh `https://sadhana-admin-delta.vercel.app` -> devotee's card and `Filled X of Y` match.
- [ ] **10. Edit & Reload Card:** Reopen `/card` and refresh/re-enter -> existing values hydrate (never blank), editing updates revision cleanly.
- [ ] **11. Two-Phone Conflict (409):** Open the same account on two phones/tabs, save an edit on Phone A, then save a stale edit on Phone B -> conflict screen shows both versions without silent overwrite.
- [ ] **12. Offline Queue Across App Kill / Reopen / Reconnect:** Turn on Airplane Mode -> save a card (shows queued state) -> **force-close / swipe kill** the app -> reopen offline (queued card still visible) -> turn network back on -> card auto-syncs cleanly with no duplicate.
- [ ] **13. Locked Outside-Window Draft:** Attempt or hold a queued draft for a locked older date -> stays visible with `lockedReason` until in-charge unlocks that date.
- [ ] **14. Push Announcement (Foreground, Background, Closed + Tap):** Admin sends an announcement -> verify notification arrives in foreground, background, and app-closed states, and tapping the notification opens `/announcements/:id`.
- [ ] **15. Daily Reminder & Skip After Complete:** Verify reminder arrives when today's card is incomplete, and is skipped once today's card is marked complete.
- [ ] **16. Suspend Blocks Access:** Admin suspends devotee -> devotee app blocks data immediately while still allowing **Sign out** and **Delete account**.
- [ ] **17. Reboot Persistence:** Reboot the Android phone -> reopen Sadhana -> user remains signed in via Android Keystore secure storage.
- [ ] **18. 360px / 200% Font / Dark Mode / Keyboard & Back Button:** Check narrow 360 px screen, 200% font size, Dark/Light theme toggle, input focus (`scrollIntoView` not covered by keyboard), and Android hardware back button.
- [ ] **19. `adb logcat` Error Check:** Reproduce a handled error (e.g., offline save or cancelled Google picker) while watching `adb logcat` -> confirm zero crashes and zero PII/tokens logged.
- [ ] **20. Sign Out & Account Deletion:** Test **Sign out**, sign back in with Google, then run **Delete my account** (fresh Google re-auth + confirmation dialog) -> account and personal rows are deleted.
- [ ] **21. Upgrade APK (`1.0.0` -> higher `versionCode`):** Install a higher `versionCode` release build signed with the same keystore over `1.0.0` -> session and queued offline cards remain intact.
- [ ] **22. Unaided First-Time Tester:** One tester who did not build Sadhana completes first Google login and saves a card unaided.

## B. iPhone Safari Web App (PWA) Checks

- [ ] **iOS-1. Add to Home Screen:** Open `https://sadhana-mobile.vercel.app` in **Safari** (not an in-app browser) -> Share -> **Add to Home Screen**.
- [ ] **iOS-2. Google Login & Card Save:** Launch from Home Screen icon -> complete **Continue with Google** -> save today's card -> force-close and reopen -> session and saved card persist.
- [ ] **iOS-3. Offline Queue & Reconnect:** Switch iPhone to Airplane Mode, save a card edit, reconnect -> queued edit drains cleanly without error.
