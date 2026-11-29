# Financial series comparability receipt

Before joining series or computing a return, record the cutoff, period grid, series definitions, session alignment, and corporate-action reference. A missing or incomparable input should produce a reason, not a numeric result.

## Offline example

From the repository root, run `node --test test/fragment-0021a9d96cd12aec.test.mjs`. This example is self-contained and uses only invented releases, outcomes, sessions, and prices.

- **Monthly vintages:** At the inclusive cutoff `2024-07-15`, select the latest available release per month and left-join the month grid to the corresponding calendar-quarter outcomes. March uses `31`, not the post-cutoff revision `99`. April's release is on the cutoff and is included. May has no release, and June has only a later release; both months retain their Q2 outcome but have a null monthly value.
- **Daily observations:** Keep the series identifier, interval, units, close time basis, and raw or split-adjusted definition with each observation. The throttled session stays in the receipt as `unobserved` with a null close and reason `throttled`; the subsequent return is also unobserved.
- **Event and return:** The Saturday event has no session without an explicit alignment rule. The fixture's `next-session` rule maps it to Monday, the synthetic split session. Retain the recorded action ID on the split-day observations, and block the Friday raw to Monday adjusted comparison. The adjusted-to-adjusted control gives `0.10`.

The test checks these observations separately and checks them together in one receipt. It does not validate a live feed, infer an exchange calendar, derive adjustment factors, or handle real release timestamps, ties, or data corrections. Its quarter mapping and date-only cutoff are fixture conventions, not defaults for external data.
