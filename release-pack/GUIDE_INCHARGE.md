# Sadhana — Version 1 In-Charge & Admin One-Page Guide

> [!NOTE]
> Version 1 connects directly to live Supabase RPCs and Edge Functions with **no preview/demo mode**. Until official scoring charts and syllabus lists are supplied, score tiles show **"Provisional scores: official chart pending"** and Syllabus, Scoring Rules, Audit Log, and CSV bulk invite screens are hidden.

## 1. Staff Sign-In & TOTP (`aal2`)

1. Open `https://sadhana-admin-delta.vercel.app` and sign in with Google or your staff **Email** and **Password**. Staff access still requires **TOTP (`aal2`)** after sign-in.
2. **TOTP (`aal2`) Required:**
   - **First-time enrollment:** Scan the on-screen QR code (or copy the manual secret) into your authenticator app and enter the 6-digit code.
   - **Returning sign-in:** Enter your 6-digit authenticator code. Sessions lock automatically after 30 minutes of inactivity.
3. **Scope:** **In-charges** manage **only their own center** and can create/reset `devotee` accounts there. Creating/renaming centers or batches, posting to batches/all centers, and runtime settings belong to **admins** only.

## 2. Version 1 Dashboard Workflows

| Section | What You Do | Key Safety Rules |
|---|---|---|
| **Overview (`Who filled today`)** | Monitor **Filled today X of Y**, center averages, and the **Who filled today** section showing active devotees who filled vs pending today. | Averages hide (`—`) below 5 eligible devotees and exclude marked batches (`Sahadev`). |
| **Create Devotee Account** | Open **Devotees** -> **Create devotee account**, choose email, center, batch, and role (`devotee` only for in-charges). | Returns a **one-time temporary password** (`temp-password-once`). Copy and share it securely right away — it is shown **only once**, and the devotee must change it on first sign-in. |
| **Reset Temporary Password** | Open **Devotee profile -> Access** and click **Reset temporary password** (with confirmation dialog). | Generates a new **one-time temporary password** (`profile-temp-password-once`) and forces a password change on next login. |
| **Devotees & Card History** | Search devotees (50/page, including by **Support code**), view card history, **unlock a late card date**, move batches (admin), suspend/reactivate, or set `access_until`. | Opening a profile logs a `profile_views` entry. Under-18 approval is refused until guardian consent is confirmed. |
| **Inactive (`>7 days`)** | Follow up with devotees inactive over 7 days. | Private pastoral care list — do not rank or share publicly. |
| **Centers & Batches** | Admins can create centers/batches and rename `TEST*` centers/batches (`admin_rename_center` / `admin_rename_batch`). | Admin + `aal2` only. |
| **Updates & Compose** | Publish immediate one-way announcements (plain text + `https://` links only) or delete an announcement. | **Never include names, scores, emails, or phone numbers** in announcements. No media/file uploads or scheduled posts in v1. |
| **Settings & support** | Look up a user's short **Support code**; admins can set the **maintenance banner**, **minimum Android version / APK URL**, and pause switches. | Changes take effect immediately across client apps. |
