# Sadhana Ownership & Monthly Cost Sheet

> [!NOTE]
> This sheet contains **zero secrets**. Credentials live only in the owner's password manager, GitHub Environment Secrets, Vercel Environment Variables, and Supabase Edge Function Secrets.

| Service / Asset | Purpose | Owner / Admin Account | Plan & Estimated Monthly Cost | Operational Notes & Upgrade Triggers |
|---|---|---|---|---|
| **Supabase (TEST)** | Postgres, Auth, Edge Functions (`bejrmaqxujrtezgezqiw`, Mumbai) | Technical owner (transfer/co-own with client org) | Free tier ($0/mo) | **Idle-pause risk:** Free projects pause after 7 days of inactivity. `.github/workflows/uptime.yml` pings health every 6 hours, and `scripts/backup-db.mjs` produces encrypted backups. |
| **Supabase (LIVE)** | Production Postgres, Auth, Edge Functions | Client organization / technical owner | **Pro plan ($25/mo recommended)** | Required before client launch for no auto-pause, daily managed backups, higher DB/egress quotas, and production SLA. |
| **Vercel** | Hosting `apps/mobile` (`sadhana-mobile.vercel.app`) & `apps/admin` (`sadhana-admin-delta.vercel.app`) | Technical owner / client org | Hobby ($0/mo for non-commercial testing) or Pro ($20/member/mo if commercial/team) | Instant deployment rollback; security headers & SPA rewrites configured in `vercel.json`. |
| **Google Cloud** | Android & Web OAuth 2.0 clients for Google Sign-In | Client org / technical owner | $0/mo | Consent screen must be **Published** (not stuck in Testing) before broad user onboarding. |
| **Firebase** | Firebase Cloud Messaging (FCM HTTP v1) Android push only | Client org / technical owner | Spark / Free ($0/mo for FCM) | Store `google-services.json` locally/CI secret and FCM service account JSON only in Supabase Edge Function Secrets. |
| **Custom Domain & DNS** | Custom sender domain (`SPF` / `DKIM`) & optional custom web domain | Client organization | ~$10–$15/yr domain registrar | Required before enabling Resend custom SMTP and public/invited confirmation emails. |
| **Email (Resend)** | Custom SMTP for `token_hash` confirmation & password reset emails | Client organization | Free (up to 3,000 emails/mo, 100/day) or Pro ($20/mo for 50,000/mo) | **Wave limit:** On Free tier (100/day), 2,000-user invites must go in waves (or upgrade to Pro before bulk invite). |
| **GitHub (`Sidd2721/Sa`)** | Private source repository, CI checks, uptime workflow | Technical owner (`Sidd2721`) | Free ($0/mo private repo; 2,000 CI min/mo) | Keep repository private and `main` branch protected. |
| **Android Release Keystore** | App signing key (`C:\dev\Sadhana-keys\sadhana-release.jks`, alias `sadhana-release`) | Client organization + technical owner backup | $0 | **Critical:** Back up `.jks` + passwords in 2 offline locations; enroll in Google Play App Signing before Play Store launch. |
| **Google Play Console** | Android Play Store distribution (`org.sadhana.app`) | Client organization | $25 one-time registration fee | Only needed if distributing via Google Play (optional if distributing signed APK directly for UAT). |
