# How Client Admins Are Created With TOTP (No Shared Passwords)

Sadhana never seeds admin users in `supabase/seed.sql` and never uses shared passwords. Every admin sets their own password and enrolls their own TOTP authenticator app (`aal2`).

## 1. Create the Admin Account (`scripts/first-admin.mjs`)

Run by an operator with access to the target Supabase project's **service/secret key** (read from environment or prompt — never stored in git):

1. Set environment variables (for TEST only unless explicitly releasing LIVE):
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)
2. Run:
   ```bash
   node scripts/first-admin.mjs
   ```
3. Enter the client admin's **email address**, **full name**, and **center name**.
4. The script creates/promotes the `admin` user and generates a one-time password setup/recovery action **without hardcoding or sharing a permanent password**. The client admin sets their own private password.

## 2. First-Time TOTP Enrollment in Admin Dashboard

1. Open the Admin Dashboard (`https://sadhana-admin-delta.vercel.app`) and sign in with email and personal password.
2. When no verified TOTP factor exists yet, `AdminSignIn` automatically opens the **Set up two-factor authenticator (TOTP)** screen:
   - Scan the displayed **QR code** using Google Authenticator, Authy, 1Password, or Apple Passwords (or copy the manual secret key).
   - Enter the **6-digit code** from the authenticator app and submit.
3. The dashboard calls `mfa.challengeAndVerify(...)` followed by `complete_staff_totp_enrollment()`, setting `staff_members.totp_enrolled_at` and unlocking `aal2` access.
4. No manual SQL edits are required.

## 3. Lost Authenticator Recovery (Second-Admin Rule)

- Maintain **at least two independent admins** (e.g., owner technical backup admin + client primary admin).
- If an admin loses their phone or authenticator app:
  1. Do **not** weaken RLS or bypass `aal2`.
  2. A **second active `aal2` admin** verifies the identity out-of-band, removes/resets the lost MFA factor in Supabase Auth (or via admin recovery procedure), clears/resets enrollment, and the affected admin signs in again to re-enroll a fresh TOTP factor via the UI.
  3. Every role/staff change is recorded in the append-only audit log.
