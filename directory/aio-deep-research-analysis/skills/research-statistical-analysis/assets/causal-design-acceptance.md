# Causal design acceptance

Check design evidence and uncertainty before using a fitted contrast. An implementation receipt, an assumption screen and an export reconciliation have different acceptance criteria. These examples test refusal and arithmetic on fictional records, not identification in actual data. The [design-bound inference replay](design-bound-inference-replay.md#results) is a separate frozen method-routing and display example.

## Staggered comparators and cutoff support

Start with the frozen [staggered adoption](design-specific-causal-blockers.md#staggered-adoption-workshop-scheduling) and [score cutoff](design-specific-causal-blockers.md#score-cutoff-workshop-badge) examples. Differential pretrends, asymmetric cutoff counts and missing density evidence are distinct: the count screen is not a validated density check. Compute staggered event time from observation period minus the group's adoption period; reconcile labels before estimation. Use a group/time contrast against cohorts still untreated at that time, never already-treated controls. Keep unsupported lags unavailable, even when nearby periods are supported. For cutoff sensitivity, record side counts and fitted jumps across prespecified bandwidths; check sorting/density and other local assumptions separately. In the toy cutoff example a narrow window lacks the support needed for a line on each side. Neither a successful wide-window fit nor an unchanged fitted jump overrides missing cutoff evidence.

The [clock and comparator receipt](causal-receipts-and-measurement-handoffs.md) separately binds planned and implemented time indices and comparator IDs and adoption dates. A wrong clock or ineligible comparison can leave a descriptive implemented contrast but still blocks the planned claim.

## Weak instrument receipts

For an instrument, record the first-stage estimate and uncertainty separately from the substantive argument for exclusion. If the first stage is weak, do not rely on a Wald ratio interval. The fictional invitation example inverts the two-sided t test of the instrument slope in `outcome - beta*treatment` (Anderson–Rubin under the toy linear, homoskedastic independent-error reference model). Keep the complete confidence set, including unbounded or disconnected parts. A possible direct effect of an invitation on the outcome makes the exclusion argument unresolved; report the set only as conditional arithmetic, not as uncertainty about an identified causal effect.

Preserve supported first-stage and reduced-form results even when routine 2SLS is withheld. The [design receipt](causal-receipts-and-measurement-handoffs.md) also treats required covariance as an independent gate: IID cannot stand in for required clustered covariance.

**First stage only.** Difference the two years within each of four firms. Regress the differenced exposure on an intercept and the differenced excluded instrument. The classical one-restriction F is `0.125` with residual df `2`, under the fixture's homoskedastic difference-level convention. This is below the toy threshold `10`, not a universal cutoff. Keep the failed diagnostic and warning attached to the illustrative reduced-form/first-stage ratio of `2`. A first stage alone does not establish exclusion, independence, or a causal conclusion. Duplicate panel keys are separately rejected in the [Check the panel key and uncertainty](survival-grouped-and-panel-replays.md#check-the-panel-key-and-uncertainty).

**Finite paired null grid.** A finite-grid illustration tests the null via paired outcome gaps minus the candidate effect times paired uptake gaps, using the four-block `t(3)` reference. All five grid values are retained for the weak first stage, only `2` for the strong comparison. The grid is not a confidence interval and does not establish instrument validity; its calibration assumes independent, approximately normal block contrasts, alongside the stipulated assignment and exclusion for the toy null.

## Weekly interruption

See the [weekly interruption receipt](causal-receipts-and-measurement-handoffs.md). Read intervention overlap (holiday), unresolved recovery and interval width against the practical margin as separate holds. A flat count does not establish equivalence. The interval is supplied, not fitted from the weekly counts.

## Cohort-time export binding

Freeze never-treated comparators only, matching four independent blocks at baseline `g−1` and the target period. Treated-minus-comparator changes are `[2,4,4,6]` early and `[5,7,9,11]` late. The fixture references are `4` with SE `sqrt(2/3)` and `8` with SE `sqrt(5/3)`; use the two-sided `t(3)` multiplier `3.182446305284263`. Hold late event time `1` because the comparator lacks the target period. Only supported rows feed the plot-point data. Audit point, interval, cohort and event time against each estimate ID; reject substitutions. This replay does not establish parallel trends, independence in a real panel, or causality. This four-block fixture fixes never-treated comparators; it does not replace the still-untreated comparator rule in [Staggered comparators and cutoff support](causal-design-acceptance.md#staggered-comparators-and-cutoff-support).

## Overlap and ATT

Compare means within the two declared strata and weight the gaps by treated counts. The full-support estimate is `8/3`. Removing the high-stratum comparison leaves coverage `2/3`: hold the full ATT and keep `2` only as a supported-strata estimate. The acceptance evaluator commits the receipt, then compares the full estimate to a held-out toy effect; a small error cannot clear an overlap warning. The check illustrates sequencing, not secure concealment or proof of conditional exchangeability. See [Staggered comparators and cutoff support](causal-design-acceptance.md#staggered-comparators-and-cutoff-support) and [Weak instrument receipts](causal-design-acceptance.md#weak-instrument-receipts) for the separate design and covariance screens.
