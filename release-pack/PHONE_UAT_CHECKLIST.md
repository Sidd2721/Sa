# Sadhana Release 1 Real Phone UAT Checklist (Android APK + iPhone PWA)

> [!IMPORTANT]
> Run every check against **TEST** (`https://sadhana-mobile.vercel.app`, `https://sadhana-admin-delta.vercel.app`, and `release-pack/sadhana-v1.0.7-code8.apk`). Never mark any item `PASS` until directly observed on a physical phone.

## Before Starting
1. Confirm hosted TEST (`bejrmaqxujrtezgezqiw`) Release 1 migrations (`27/27` through `202612310002`), seed (10 official batches, `effective_from='2026-12-28'`), and Edge Functions (`save-entry`, `delete-account`, `create-account`, `send-push`, `send-reminders`) match commit `72903f1` (`v1.0.3-uat`).
2. Uninstall any older **debug** APK before installing **`release-pack/sadhana-v1.0.7-code8.apk`** (`versionName='1.0.7'`, `versionCode='8'`, SHA-256 `29A23EA87F24CB8D1A3F136CDB6EA662AF4C05A07FCBC954E26FE2754C39F951`).
3. Have USB debugging ready for log checks (`adb logcat -s Capacitor:V sadhana:V Chromium:E` — never share tokens, passwords, or PII).

## A. Android Physical Phone Tests

- [ ] **1. Install APK & Version Check:** `sadhana-v1.0.7-code8.apk` (`org.sadhana.app`) installs cleanly (`debuggable=false`), and Settings displays version `1.0.7` (`72903f1`) matching `/version.json`.
- [ ] **2. Admin Creates Devotee Account:** Admin signs in at `https://sadhana-admin-delta.vercel.app` (Password + TOTP `aal2`), opens **Accounts -> Create devotee account**, assigns one of the **10 official batches**, and copies the one-time temporary password.
- [ ] **3. First Login & Forced Password Change:** Sign in on Android with Email + Temporary Password -> forced **Change password** gate completes cleanly (`>= 8` chars) and advances to onboarding.
- [ ] **4. Consent, Profile & Reminders Choice:** Accept Privacy/Terms, save profile, and test Android 13+ notification permission both allowed and refused (no crash if refused).
- [ ] **5. Today Tab, Batch Fields & Same as Yesterday:** Verify only your batch's fields appear across **Rest** (Wake `"marks not set yet"`), **Morning program**, **Practice** (Rounds `"marks not set yet"`), **Classes & Seva** (`"X of Y this week"`), and **Sloka** (weekly count); tap **Same as yesterday** -> copies ONLY Sleep, Wake, and Day rest.
- [ ] **6. Save Card, Marks Breakdown & Strict Validation:** Enter invalid time/out-of-range value -> validation error appears on the field and is **NOT** queued offline. Save a valid card -> sticky bar confirms save and displays earned marks & why.
- [ ] **7. Week Tab & 10-Batch Scoring:** Verify 7-day dots, weekly target bars (`"X of Y min (P%)"`), Soul/Body/Seva/Reading/Hearing bars with `"how this is worked out"` explanations, accessible calendar grid, `"needs 5 members"` / `"Being confirmed"` badge, unfilled TODAY excluded from denominators, and `Sahadev` / `Sahadev Working` exclusion.
- [ ] **8. Admin 5-Tab Dashboard Match:** Refresh `https://sadhana-admin-delta.vercel.app` -> **Today** shows matching `Filled X of Y`, **Updated at**, **Follow up** list + **Copy**, **14-day participation**, and **Weakest practice**; **Devotees** shows 4 weeks, targets, cards, and batch-move control.
- [ ] **9. Offline Auto-Draft, App Kill & Network Reconnect:** Turn on Airplane Mode -> change fields (auto-saved draft survives app kill/reopen) -> save card (bar shows `"Waiting to send"`) -> reconnect -> queued card drains cleanly with zero duplicates; verify two-phone edit triggers 409 conflict.
- [ ] **10. Updates & Relaxed Filter:** Admin publishes an announcement containing `"marks"`, `"phone"`, `"email"` + an `https://` link -> succeeds; admin tries real email/phone digits/HTML -> blocked. Devotee sees unread dot and reads announcement in **Updates**.
- [ ] **11. Local Reminder With App Closed & Cancel on Complete:** Verify local Android reminder fires (`19:00` / `21:00` / `22:30` IST) with app closed (not force-stopped), and is cancelled once today's card is marked complete.
- [ ] **12. Reboot Persistence & Unreadable Storage Recovery:** Reboot phone -> session stays signed in via Keystore. (Also verify schema update prompt `"Please update the app"` on mismatched `schema_version`.)
- [ ] **13. Suspend & Password Reset on Already Signed-In Phone:** Admin suspends devotee -> already signed-in phone loses access cleanly while keeping Sign out & Delete account; admin resets temp password -> devotee must change password on next login.
- [ ] **14. 360px / 200% Font / Dark Mode / Keyboard & Back Button:** Verify usable light & dark layouts at `360px` & `200%` font, 44px+ targets, keyboard not covering inputs, and Android hardware back button.
- [ ] **15. Sign Out, Delete Account & `adb logcat`:** Verify Sign out (with unsent queue warning), password-reauthenticated Delete my account, and zero crashes/PII in `adb logcat`.

## B. iPhone Safari Web App (PWA) Checks

- [ ] **iOS-1. Add to Home Screen:** Open `https://sadhana-mobile.vercel.app` in **Safari** -> Share -> **Add to Home Screen**.
- [ ] **iOS-2. Login, Change Password & Save Card:** Sign in with email + temporary password -> change password -> save card -> force-close & reopen -> session and card persist.
- [ ] **iOS-3. Offline Draft & Reconnect:** Airplane Mode save -> `"Waiting to send"` -> reconnect -> drains cleanly.
