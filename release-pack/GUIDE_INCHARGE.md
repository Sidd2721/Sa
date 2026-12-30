# Sadhana — In-Charge & Admin One-Page Guide

> [!NOTE]
> Production builds have **no preview/demo mode** and connect directly to live Supabase RPCs. Until official scoring charts and syllabus lists are supplied, score tiles show **"Provisional scores: official chart pending"** and the Syllabus section is hidden.

## 1. Staff Sign-In & Security

1. Open `https://sadhana-admin-delta.vercel.app` and sign in with your invited staff **Email** and **Password**.
2. **TOTP (`aal2`) Required:**
   - **First-time enrollment:** Scan the on-screen QR code (or copy the secret key) into your authenticator app and enter the 6-digit code to finish enrollment.
   - **Returning sign-in:** Enter your 6-digit authenticator code. Sessions lock automatically after 30 minutes of inactivity.
3. **Scope:** **In-charges** see and manage **only their own center**. Creating centers/batches, posting to batches or all centers, editing scoring rules/runtime switches, and re-scoring belong to **admins** only.

## 2. Dashboard Sections

| Section | What You Do | Key Safety Rules |
|---|---|---|
| **Overview & Center scores** | Monitor **Filled today X of Y**, center averages, and weekly **Filled X of Y** with formula-safe CSV export. | Averages hide (`—`) below 5 eligible devotees and exclude marked batches (`Sahadev`). |
| **Devotees & Invites** | Search devotees (50/page, including by **Support code**), invite a single email into your center, or upload/paste a **CSV bulk invite** with dry-run validation and wave submission. | Invites activate only verified pending accounts with no center; never alter active or suspended accounts. |
| **Devotee detail & Access** | Inspect cards, assignments, consents, and login history; approve adults, **confirm under-18 guardian consent**, **unlock a late card date**, move batches/centers, suspend, or set `access_until`. | Under-18 approval is refused until guardian consent is confirmed. Opening a profile logs a `profile_views` audit entry. |
| **Inactive (`>7 days`)** | Follow up with devotees inactive over 7 days. | Private pastoral care list — do not rank or share publicly. |
| **Updates & Compose** | Publish one-way announcements (plain text + `https://` links only), view delivery counts, or delete an announcement. | **Never include names, scores, emails, or phone numbers** in announcements. No media/file uploads in v1. |
| **Audit log & Rules** | Inspect the append-only audit log (`get_staff_audit_log`). Admins can preview, apply, and roll back dated re-scores. | Applied migrations and audit logs are immutable. |
| **Settings & support** | Look up a user's short **Support code**; admins can set the **maintenance banner**, **minimum Android version / APK URL**, and **pause switches** (reminders, announcements, sign-up). | Changes take effect immediately across client apps. |
