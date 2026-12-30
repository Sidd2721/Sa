# Sadhana — One-Page In-Charge Guide

> [!NOTE]
> The dashboard uses the **Peacock Dawn light theme** (`#FFFDF8` ivory canvas, `#115E67` peacock teal, `#E8B23A` gold). Current builds support `TEST_ONLY` preview mode (`?test_only_preview=1`); live Supabase staff data hooks, FCM push delivery, official score charts, and syllabus lists remain **BLOCKED / NOT RUN** until owner inputs and Test deployment are completed.

## 1. Staff Sign-In, Navigation & Search

- **No public sign-up:** Open the **Sadhana Dashboard** (`apps/admin`) and sign in with your invited staff **Email** and **Password**.
- **TOTP (`aal2`) & 30-minute idle lock:** Complete the **Authenticator code** step. Both the UI and Postgres RLS block staff data unless your session is at `aal2`, your account is `active`, and today (IST) is within `access_until`. Inactive sessions lock after 30 minutes.
- **Responsive layout:** On desktop (`1200px+`) a `232px` sidebar shows icons, labels, and your signed-in account block at the bottom; on tablet (`900–1199px`) a `72px` icon rail; on phones (`< 900px`) a menu drawer, with dense tables switching to mobile cards below `640px`.
- **Command Search (`Ctrl+K`):** Press `Ctrl+K` (or tap the top-bar Search button) to jump directly to devotees, centers, sections, or announcements **within your own center scope**.
- **Center scope:** As an **in-charge**, you see and manage **only your own center**. (Batch/all-center posts, creating centers/batches, appointing in-charges, and editing syllabus items are **admin-only**.) You can still fill your own daily card in the devotee app.

## 2. Dashboard Sections & Rules

| Section | What You Do Here | Key Rules |
|---|---|---|
| **Overview** | Check the **Filled today X of Y** hero + **View devotees** button, five-bar **Center averages** (Soul, Body, Seva, Reading, Hearing — `—` when blocked), **Not filled for 7 days**, **Pending approvals**, and quick devotees table. | Averages hide (`—`) below 5 eligible devotees and exclude `Sahadev` / `Sahadev-Working`. |
| **Center scores** | Switch Monday–Sunday IST weeks and export formula-safe CSV. | **Filled X of Y** counts devotees with at least 1 card in that week. |
| **Devotees** | Search/filter by status or batch (50 per page); invite devotees into your center; preview CSV bulk-invite errors. | Invites activate only verified pending accounts with no center (`T10`); never change active/suspended accounts. |
| **Devotee profile** | Inspect **Cards**, **Scores**, **Syllabus**, **Updates**, **Activity** (login history), and **Access** tabs. | Opening a profile logs one profile-view entry per staff, devotee, and day. |
| **Access** | Approve pending adults, **confirm guardian consent** for under-18s, **unlock a late card date**, move batches, or suspend/set `access_until`. | Under-18 approval is refused until guardian consent is confirmed. Dangerous actions open a confirmation dialog naming what changes. |
| **Inactive** | Follow up with devotees inactive **over 7 days** (from `joined_on` for new accounts). | **Private staff care list only:** keep neutral and never share or rank publicly. |
| **Updates & Compose** | Review announcements and compose updates to **your center channel** with live side-by-side preview and IST schedule. | **Never include names, scores, emails, phone numbers, or birth dates** in push announcements (`send-push` rejects them). Deleting a post requires confirmation and clears its content. |
| **Syllabus** | Switch **Camp** and **Vani** tabs and mark progress for devotees in your center. | Only in-charges/admins mark progress; official items await `docs/inputs/`. |
| **Scoring rules & Audit log** | Review dated batch rules, re-score preview/confirmation, and append-only audit log. | Rules remain **BLOCKED / TEST_ONLY** until official score charts are supplied. |
