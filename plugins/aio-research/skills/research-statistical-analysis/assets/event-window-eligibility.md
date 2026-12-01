# Event window eligibility

Declare clocks, windows, units and eligible records before computing the comparison. Keep the denominator and exclusion reasons beside the estimate. The firm, matched-close and workshop examples use different units and are not evidence of effects on real records.

## Firm-year event anchors

Align each record on its own event or comparison anchor date. Block a missing contiguous prior-year reference and a conflicting event in the inclusive offset window `[-1, 1]`; then require at least one eligible event firm and comparison firm in the same industry and year. A comparison from the previous year does not fill an empty cell. The descriptive coefficient is the difference between groups in mean post-minus-pre change of the daily outcome net of its prior-year reference. Day zero enters neither mean; the reference is constant within a firm-year and cancels in the change. The primary `[-2, 2]` coefficient is `4`, and the prespecified `[-1, 1]` sensitivity is `3`, both on `A:2031` and `B:2031`. Keep the row IDs, window, and declared firm cluster on each table row. No clustered SE or causal effect is inferred from two firms. This is not an accrual estimator or a native accounting-package replay.

## Matched return edges

In the fictitious split event, halve the pre-event prices: the apparent `−49%` raw break becomes a `+2%` adjusted return. Compare the focal and benchmark returns only over the same two close endpoints. A closed benchmark day invalidates both adjacent edges; it is not a zero and the replay does not bridge it. Report the sum of matched-edge excess returns, the actual edges, and the closure reasons for both benchmarks and windows. The short window isolates the benchmark difference on a common set of edges; the wider comparison also reflects unequal coverage. This is a market-adjusted arithmetic example, not a causal market study.

## Mature retention denominators

For the two workshop-entry cohorts, count each entrant once if they return in `(entry, entry + 30 days]`. Require complete follow-up through day 30 for the denominator, even if an incomplete entrant has already returned. The mature rates are `2/4` and `1/2`; using all entrants as the denominator while holding the mature numerators fixed produces `2/4` and `1/4`. The latter difference of `−25` percentage points illustrates denominator sensitivity; it is not an estimate of complete follow-up retention.
