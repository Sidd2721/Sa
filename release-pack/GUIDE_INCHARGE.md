# Sadhana — Release 1 In-Charge & Admin One-Page Guide

> [!NOTE]
> Release 1 connects directly to server-side Admin RPCs with **Password + TOTP (`aal2`)** authentication, server-paginated lists, and consistent **"Updated at"** dashboard KPIs.

## 1. Staff Sign-In & TOTP (`aal2`)

1. Open `https://sadhana-admin-delta.vercel.app` and sign in with your staff **Email** and **Password**.
2. **TOTP (`aal2`) Required:** Scan the QR code on first login (or enter the 6-digit code from your authenticator app on returning logins). Inactive sessions lock after 30 minutes.
3. **Scope:** **In-charges** manage **only their own center** and create/reset `devotee` accounts there. Creating/renaming centers or batches, moving devotees across centers, and posting to batches/all centers belong to **admins** only.

## 2. Five Dashboard Tabs (`Today` / `Devotees` / `Updates` / `Accounts` / `Settings`)

| Tab | What You Do | Key Rules |
|---|---|---|
| **Today** | Monitor **Filled X of Y**, **Not filled**, **Inactive**, **Follow up** list (names + reason + **Copy** button), **14-day participation**, and **Weakest practice**, with **Updated at** timestamp. | Server-computed totals use the exact same eligible set (`Sahadev` & `Sahadev Working` excluded from averages; averages hide below 5 eligible members). Stats refresh automatically every 5 minutes and immediately on moves/suspensions/approvals. |
| **Devotees** | Server-paginated search & filters across your scope; open any devotee's page showing **4 weeks**, **weekly targets**, **cards**, **scores**, and **activity**; unlock a late date, change batch (moving from old `TEST` batches to the 10 official batches), or suspend via the **row menu** (with confirmation). | Batch/center moves preserve historical cards and assignments per date. Opening a profile logs a `profile_views` audit entry. |
| **Updates** | Publish one-way announcements (plain text + `https://` links) to your center (or batch/all-center for admins). | Ordinary words like `"marks"`, `"phone"`, and `"email"` are allowed; real email addresses, digit phone numbers, and raw HTML are blocked. |
| **Accounts** | **Create devotee account** (copy and share the **one-time temporary password** securely), **Reset temporary password**, approve adults / confirm under-18 guardian consent, or **Suspend / Reactivate** via the row menu. | Temporary passwords are shown **only once** and force a password change on next login. Under-18 approval is refused until guardian consent is confirmed. |
| **Settings** | Manage centers and batches (create/rename), look up a devotee's **Support code**, check app version & commit (`/version.json`), and configure runtime switches/maintenance message. | Admins only for org/runtime switches; `scores being confirmed` badge stays visible where policy items remain open. |
