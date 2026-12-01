# Offline announcement event windows

From the repository root, run `node --test test/research-data-preparation/scripts/check-held-event-window.test.mjs`. The test checks six invented announcements against a frozen calendar and hand-calculated expected rows. It uses no market feed, exchange calendar, or options model.

The [checker](../scripts/check-held-event-window.mjs) exports the frozen `events` and `sessions` and the function `eventWindows(events, sessions)`. Each session has a unique `session` label, UTC `closeAt`, a `basis` label for the close, and a positive `close` (or `null`). The calendar is for a single series and must be in strictly increasing close-time order. Each event has a unique `id`, UTC `announcedAt`, finite `actual`, `consensus`, and a nonnegative `suppliedOptionsImpliedMove` expressed as a fraction. Use `null` for a missing consensus or implied move; use UTC timestamps with second precision and a `Z` suffix.

Use the first scheduled close strictly after the announcement as the event session, and the preceding scheduled close as the baseline. An announcement at the close rolls forward just like one after the close. Reject an event if the calendar cannot provide both sessions; do not shift the window to skip missing prices. Surprise is `actual − consensus` in the original units; with no consensus it is undefined, represented as `null`. Realized return is `(event close − baseline close) / baseline close`; it is `null` with a `returnIssue` when either close is missing or their basis labels differ. The supplied options-implied move is copied into its own column, never used to compute or fill the realized return.

| Event | Baseline session | Event session | Surprise | Realized return | Supplied options-implied move |
| --- | --- | --- | ---: | ---: | ---: |
| A | June 3 | June 4 | 2 | 0.10 | 0.07 |
| B | June 4 | June 5 | -3 | -0.10 | 0.05 |
| C | June 5 | June 6 | `null` | 0 | 0.04 |
| D | June 7 | June 10 | 4 | -1/6 | 0.09 |
| E | June 10 | June 11 | 0 | 0.25 | `null` |
| F | June 11 | June 12 | 4 | -0.20 | 0 |

D is announced at 18:00 UTC on June 7, one hour after the shortened session closes. The next scheduled close in the fixture is June 10; the return uses the June 7 close of 120 and June 10 close of 100. The fixture checks this convention only. The checker does not establish that a supplied calendar is complete or that matching basis labels describe genuinely comparable prices.
