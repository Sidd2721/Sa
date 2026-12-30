# Sadhana Client Sign-Off & Real Phone Acceptance Sheet

> [!IMPORTANT]
> Owner-only and physical-device checks stay **`NOT VERIFIED`** until the owner/client tester runs them on the final signed release APK and live Vercel URLs and reports the result.

- **Release APK Version:** `1.0.0` (`versionCode 1`)
- **APK SHA-256:** `PENDING (Phase 8 release build)`
- **Mobile URL:** `https://sadhana-mobile.vercel.app`
- **Admin URL:** `https://sadhana-admin-delta.vercel.app`

| # | Test Scenario (Phase 9 & TOP-UP J) | Expected Result | Status | Tester / Date / Notes |
|---:|---|---|---|---|
| 1 | Fresh install | Uninstall any debug build first; release APK installs cleanly without crash | NOT VERIFIED | |
| 2 | Google login | Native Google Sign-In completes, cancel & no-network show clear messages, uninvited email clearly states not invited | NOT VERIFIED | |
| 3 | Email sign-up and reset | Confirmation / password reset `token_hash` links open web confirm/reset page on another browser/device and verify only on button tap | NOT VERIFIED | |
| 4 | Consent and profile | Privacy, Terms, Reminders & Announcements consents save cleanly; profile saves name, birth date, optional phone | NOT VERIFIED | |
| 5 | Invite and approval | Invited pending devotee activates cleanly; under-18 approval blocked until guardian consent confirmed | NOT VERIFIED | |
| 6 | Save a card | Today card saves & marks complete when required fields are filled; shows `"Provisional scores: official chart pending"` | NOT VERIFIED | |
| 7 | See the same card in Vercel admin | Signed-in `aal2` staff sees the devotee's card & `Filled X of Y` in `https://sadhana-admin-delta.vercel.app` | NOT VERIFIED | |
| 8 | Edit it | Editing today/yesterday/2-days-ago updates revision cleanly; stale 2-phone edit shows conflict dialog with both versions | NOT VERIFIED | |
| 9 | Offline save then reconnect | Airplane mode save shows queued state; reconnecting auto-drains without duplicate or crossing accounts | NOT VERIFIED | |
| 10 | Announcement in all 3 app states | Foreground, background, and closed-app notification tap opens `/announcements/:id` and marks seen/ack | NOT VERIFIED | |
| 11 | Reminder, and none after completion | 7:00 PM / 9:00 PM / 10:30 PM IST reminder arrives when incomplete, and skips once today's card is complete | NOT VERIFIED | |
| 12 | Suspend blocks access | Suspending devotee blocks data access immediately while still allowing sign-out & account deletion | NOT VERIFIED | |
| 13 | Reboot keeps login | Phone reboot keeps session signed in via Android Keystore secure storage | NOT VERIFIED | |
| 14 | Sign out | Local sign-out clears auth cleanly (warns if unsent offline cards exist) | NOT VERIFIED | |
| 15 | Delete account | Re-authenticated account deletion removes personal data and keeps account deleted | NOT VERIFIED | |
| 16 | Low-end Android phone (TOP-UP J) | Usable layout at 360 px & 200% font, keyboard does not cover inputs, Android back button behaves properly | NOT VERIFIED | |
| 17 | Android 13+ permission refused (TOP-UP J) | Denying `POST_NOTIFICATIONS` does not crash; card saving and in-app Updates continue working | NOT VERIFIED | |
| 18 | iPhone Safari Add to Home Screen (TOP-UP J) | Opens in Safari, installs to Home Screen, logs in, saves card, and survives reopen/offline | NOT VERIFIED | |
| 19 | Upgrade APK `1.0.0` -> higher `versionCode` (TOP-UP J) | Upgrading over existing release APK preserves login session and queued offline cards | NOT VERIFIED | |
| 20 | Unaided first-time user (TOP-UP J) | One person who did not build it completes first login and saves a card unaided | NOT VERIFIED | |

**Client Sign-Off:**
- Name & Role: ______________________________
- Date: ______________________________
- UAT Decision (`APPROVED FOR NEXT STAGE` / `CHANGES NEEDED`): ______________________________
