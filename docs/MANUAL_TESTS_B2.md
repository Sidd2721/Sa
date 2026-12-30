# B2 manual real-device checks — NOT RUN

These checks must be run by the owner on a real Android phone and real email
account after TEST credentials are configured. They are intentionally marked
**NOT RUN**.

1. Install the TEST Android build, tap Google sign-in, verify the native account
   picker appears, cancel, retry, and verify the error is clear.
2. Complete Google sign-in and force-close/reopen; verify the session remains.
3. Open the web app in Chrome and verify Google uses redirect sign-in with a nonce.
4. Open the web app inside an embedded browser; verify “Open in Chrome” is shown.
5. Create an invited email/password account with matching confirmation; verify a
   mismatched confirmation is rejected.
6. Request a reset email, open it on the phone, set a new password, and sign in.
7. Verify reset-email retry/error messaging and that reset links deep-link to the
   app or approved web origin only.
8. Verify account linking for a verified email/Google account does not create two
   profiles and that an unverified account cannot link.
9. Turn the phone offline after signing in; reopen the app and verify it is not
   treated as signed out. Save a card and verify “saved on this phone, not yet
   sent”.
10. Test local sign-out and all-devices sign-out separately; confirm the warning
    before all-devices sign-out when queued data exists.
11. Verify consent reappears after increasing the legal document version.
12. Verify under-18, pending, suspended, expired, unlisted-email and staff-without
    TOTP paths on TEST seed data.
