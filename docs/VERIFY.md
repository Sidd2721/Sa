# Verification report

Last local run: 2026-12-30.

## PASS

- `npm run lint`
- `npm run typecheck`
- `npm test`: all workspace tests passed, including device-token hashing
- `npm run db:static-check`: 26 public tables detected; all have RLS and explicit grants
- `npm run test:db`: 11 database-contract tests passed, including B5 notification contracts
- `npm run build`: mobile and admin Vite production builds
- `npm run test:e2e`: 2 contract tests for auth-gate ordering and worker security headers
- `npm run secret-scan`: no private-value patterns found
- `npm run android:apk`: debug APK built and verified; installed/launched/restarted on `Sadhana_Test_Device` API 35 with WHPX, then emulator shut down

## NOT VERIFIED

- Empty Supabase reset and pgTAP execution: Docker Linux engine is unavailable.
- Live Supabase RLS behavior: the configured TEST host is not DNS-resolvable from this sandbox,
  and the available Management token does not expose the TEST project.
- Security Advisor/lint on a deployed project.
- Real Google/email/reset, real phone, push, Play Console, Android signing, Cloudflare Pages,
  R2, and measured k6/load tests.
- Admin-to-consumer FCM delivery, foreground/background/closed-app delivery and physical-phone
  notification receipt remain NOT RUN because Firebase backend credentials and a physical phone
  are unavailable. Do not mark B5 notifications complete.
- Golden cards and production scoring: official chart and golden-card inputs are absent.

## Owner-side commands

Run against TEST only, with secrets supplied through the environment:

```text
supabase db reset --local --yes
supabase test db
supabase db push --project-ref <TEST_REF> --password <TEST_DB_PASSWORD> --include-all --include-seed --yes
supabase functions deploy save-entry --project-ref <TEST_REF>
supabase functions deploy send-push --project-ref <TEST_REF> --no-verify-jwt
supabase functions deploy send-reminders --project-ref <TEST_REF> --no-verify-jwt
npm run verify:test
```

Do not substitute the Live project ref. Rotate any credentials previously pasted into chat.
