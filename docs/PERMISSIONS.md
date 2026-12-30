# Permission matrix

`—` means no SQL privilege. Reads are still filtered by RLS. Card, consent, device, post-ack,
channel-read, app-open, profile-view, staff-action, unlock, and re-score writes are function-only.
Staff writes require `aal2`, active status, and `access_until`.

| Table | anon S/I/U/D | devotee S/I/U/D | in_charge S/I/U/D | admin S/I/U/D | service_role |
|---|---|---|---|---|---|
| centers | S legal only | S scoped | S own center | S all | all |
| batches | — | S own batch | S own center | S all | all |
| score_rules | — | S own batch | S own center | S all | all |
| profiles | — | S self | S own center | S all | all |
| staff_members | — | — | S self/scoped | S all | all |
| devotee_assignments | — | S self | S own center | S all | all |
| invitations | — | — | S own center | S all | all |
| legal_documents | S published | S published | S published | S published | all |
| consents | — | S self | S own center | S all | all |
| login_events | — | S self | S own center | S all | all |
| user_days | — | S self | — | — | all |
| cards | — | S self; function write | S own center | S all | all |
| entry_revisions | — | S self | S own center | S all | all |
| unlocked_dates | — | S self | S own center | S all | all |
| center_stats | — | S own center | S own center | S all | all |
| syllabus_items | — | S own center | S own center | S all | all |
| syllabus_progress | — | S self | S own center | S all | all |
| channels | — | S assigned scope | S own center | S all | all |
| posts | — | S assigned scope | S own center | S all | all |
| post_ack | — | S self; function write | S self; function write | S self; function write | all |
| channel_read | — | S self; function write | S self; function write | S self; function write | all |
| device_tokens | — | S self; function write | S self; function write | S self; function write | all |
| push_runs | — | — | — | — | all |
| notification_deliveries | — | — | S scoped via `notification_stats` | S all via `notification_stats` | all |
| audit_log | — | — | S aal2 | S aal2 | all |
| profile_views | — | — | S own views | S own views | all |

## Required database-test coverage

The matrix is the contract for every cell. Current local tests prove the structural RLS/grant
baseline and function-only card/profile writes; the live cell-by-cell cases for anonymous access,
aal1 staff denial, cross-center denial, and C1–C9/C14 still require `supabase db reset` and the
local seed. They must be added/run before the database gate can be called complete.
