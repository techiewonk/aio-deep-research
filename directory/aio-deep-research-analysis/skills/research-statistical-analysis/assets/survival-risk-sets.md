# Survival risk sets and event ledgers

These checks share a validated fictional event ledger. The [compatibility replay](survival-grouped-and-panel-replays.md) gives the checkout command and modular entry points.

## Risk sets ties and delayed entry

- The origin is a declared common enrollment day zero. Use integer days and distinct subject IDs. Codes `0`, `1`, and `2` designate right censoring, the event of interest, and the competing event. Reject missing, string, or other codes instead of recoding them. A subject is at risk at `t` if `entry < t <= exit`. Count same-time censors in the pre-step denominator; remove them after the step. The replay blocks disconnected delayed-entry support rather than carrying a curve across a gap.
- Read curve coordinates and the companion risk table from the same report, with one canonical ledger SHA-256. For `tied`, times are `2, 3, 5`, pre-step risks are `4, 2, 1`, and KM steps are `3/4, 3/8, 3/8`. For the separate `multiTie` replay, times are `1, 3, 4`, risks are `6, 3, 1`, and steps are `2/3, 4/9, 4/9`. Reordering inputs does not change the digest; moving an event changes the digest and both outputs.

## Competing incidence and intervals

- The `competing` report accumulates `S(t−) × events_of_cause / pre_step_risk` for each cause and updates all-event survival with all events. At day 3 each cause has cumulative incidence `2/5`; the naive cause-1 KM complement would give `3/5`. The checker rejects requests to use a cause-specific KM complement as incidence. All-event KM is a separate output, not an estimate for either cause.
- KM intervals are approximate 95% pointwise log-log Greenwood intervals, not simultaneous bands or exact limits. The cumulative Greenwood terms for `multiTie` are `1/12, 1/4, 1/4`. The interval is `null` at `S=0` or `S=1` (not a zero-width assertion). Cumulative-incidence intervals are outside this replay.

## Descriptive hazards not Cox diagnostics

- The prespecified `ph` model fits two discrete event steps separately by group, using event count divided by pre-step risk. Hazards are A `3/6` vs B `1/6` on day 1, then A `1/3` vs B `3/5` on day 2. This reversal triggers a descriptive nonproportionality warning and withholds a constant hazard-ratio interpretation. No crossing is inconclusive, not confirmation of proportionality. This is not a general PH test, and no Cox model is fitted.
- In `delayed`, a B subject enters on day 1 and joins the risk set by day 2, not on day 1. The pooled pre-step counts are `12, 9, 5`; B counts are `6, 6, 3`. Keep the model revision with both the risk sets and the warning. It fingerprints the model specification version, diagnostic times, and pooled and stratum ledger digests. To verify a saved revision, pass its digest as the third argument to `twoStepPHReplay`; a changed entry or group invalidates it. This verifies local replay inputs, not executable provenance or an externally accepted model.

Separate unadjusted and adjusted Cox models, eligible samples, model-specific diagnostics, and table-to-rendered-interval reconciliation are not verified. Outputs here are numerical coordinates and warnings, not a rendered plot.

## Completion events and log-rank inputs

For independent completion durations, declare the common clock and event/censor codes as in [Risk sets ties and delayed entry](survival-risk-sets.md#risk-sets-ties-and-delayed-entry). `logRankInputs` adds the two-group, single-event observed and expected counts and tie-adjusted variance at each pooled event time. A group without an exit at a given time can still contribute to that risk set. The fixture checks that stratified curves, log-rank inputs, and the warning trace back to the same ledger. It does not fit a proportional-hazards model or report a constant hazard ratio. See [Competing incidence and intervals](survival-risk-sets.md#competing-incidence-and-intervals) for the distinct competing-event estimand.
