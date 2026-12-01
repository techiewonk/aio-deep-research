# Pinned readiness policy

## Criteria pin and hard veto

Join the result table to both the criteria revision and its SHA-256. In the seeded result, the gain of 8 percentage points clears the floor of 5, but the 3% error rate breaches the 2% hard ceiling. Report `not-ready` / `no-adopt` while retaining the effect, the interval of −4 to 20 percentage points, and both reasons for caution. A missing required metric makes the result `indeterminate` unless a known hard failure already vetoes it. Use metric locators and both input pins in the receipt.

Use the pinned `rules-v2` criteria and `result-v3` metric rows. Here the 24 percentage-point interval width exceeds the allowed 10, independently of the hard error veto. Keep `result-v3#/metrics/0` for gain and `result-v3#/metrics/1` for error; a missing metric has no locator. A narrower [6, 10] interval still does not clear a missing error measurement. With that narrow interval and error at the inclusive 2% ceiling, the result is `fixture-ready` only. Reject stale criteria, changed bytes and repeated metric IDs; none of these checks establishes an actual adoption decision.
