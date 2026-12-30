# Data rules

- Business dates use `Asia/Kolkata`; a card for date D contains last-night sleep and D's wake-up/activities.
- A devotee may edit today and the previous two days. An explicitly audited unlock may widen that window.
- Cards store the center and batch assignment in force on the card date. Assignments are date-ranged.
- A card becomes complete only when the devotee marks complete and every required field in that dated batch rule is present.
- `last_entry_date` is monotonic and never moves backwards.
- Weeks run Monday through Sunday. Pending quota counts calendar days from `joined_on`; filled means at least one card in the selected week.
- Center averages exclude only batches explicitly marked as excluded; averages are hidden below five eligible devotees.
- Streak is consecutive complete cards ending today or yesterday.
- Score bands, targets, marks, partial-mark behavior, and syllabus items are input data, not code defaults. Until the owner supplies the official chart, all local rules are `TEST_ONLY` and production scoring is BLOCKED.
