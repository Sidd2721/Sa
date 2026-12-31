# Open Unconfirmed Scoring Questions (For Client Decision Before Production)

> [!IMPORTANT]
> These 5 scoring policy items remain open for client confirmation. Release 1 stores Wake and Chanting inputs without marks (`"marks pending"`) and flags unconfirmed totals with a subtle `"scores being confirmed"` badge until the client confirms each choice below.

| # | Question | Current Release 1 Behavior | Decision Needed From Client | Confirmed Choice / Date |
|---:|---|---|---|---|
| 1 | **Wake marks** | Wake `HH:MM` is validated and stored; shown as `"marks pending"` (0 weight in Body). | Should Wake time award/deduct marks? If yes, provide exact time cutoffs and positive/negative mark bands per batch. | `OPEN` |
| 2 | **Chanting marks** | Chanting rounds (`0..192`, target `16`) are validated and stored; shown as `"marks pending"` (not scored yet). | Should Chanting rounds award marks (e.g., proportional or threshold toward 16 rounds), or remain tracked without marks? | `OPEN` |
| 3 | **Equal vs weighted categories** | **Hearing** = avg of lecture/class `%`; **Soul** = avg of morning, reading, lectures/classes present, sloka `%`; **Seva** = avg of seva & preaching `%`; omitted (`-`) items excluded. | Should Soul, Body, and Seva contribute **equally** or with **custom weights** toward an overall score (if an overall score is displayed)? | `OPEN` |
| 4 | **Excused criteria** | `Sahadev` & `Sahadev Working` have `exclude_from_averages = true`; under-5 eligible members hide center averages (`"needs 5 members"`). | Beyond `Sahadev` / `Sahadev Working` and inactive/suspended accounts, what medical, travel, or exam leave rules qualify a devotee/day as **excused**? | `OPEN` |
| 5 | **Automatic vs manual re-score** | Changing dated `score_rules` does not alter old cards until an admin runs **Preview -> Apply re-score** (reversible via `rollback_rescore`). | When confirmed Wake/Chanting or updated batch rules take effect, should historical cards from `2026-12-28` onward be re-scored **automatically** or **manually** per batch after preview? | `OPEN` |
