# FCM manual test checklist — NOT RUN

This checklist must be run against Sadhana Test with a dedicated synthetic account and a physical Android debug APK. It is intentionally not marked complete until a real phone receives an announcement from the Test admin dashboard.

1. Install the Test debug APK on a physical Android phone with Google Play Services.
2. Sign in as a synthetic active consumer, accept reminders consent, and confirm Android notification permission is granted.
3. Verify one `device_tokens` row exists for the consumer in Test; the stored hash is never the raw token in logs or UI.
4. Sign out locally and verify the device row is removed; sign in again and verify a new/updated registration.
5. From the Test admin dashboard, sign in with an active admin or in-charge account at `aal2`.
6. Preview and publish a generic announcement to all, a center and a batch. Use no names, scores, emails, phone numbers or personal data.
7. Verify foreground receipt, background receipt, closed-app receipt and tap navigation to `/announcements?postId=...`.
8. Verify the dashboard statistics distinguish FCM accepted/reached evidence from seen and acknowledged evidence.
9. Repeat the same due worker call and verify `push_runs` prevents a duplicate send.
10. Complete the daily card and verify each reminder slot skips that consumer.

Status: **NOT RUN** — physical phone and Firebase service-account configuration are still owner-controlled inputs.
