# Statistical handoff checks

Use the skill's existing checks for analysis unit, dependence, units, missingness, and reproducible results. These patterns add checks for specific estimands and transforms. The examples and references are fictional and validate arithmetic or refusal behavior only. From the repository checkout root, run `node --test test/research-statistical-analysis/assets/design-specific-causal-blockers.test.mjs`. This checkout command is for contributors, not an installed-skill command.

## Observed time series

For cumulative load from discrete readings, declare the window and units of both axes. Reject duplicate or out-of-order times, mixed units, and invalid numbers instead of sorting or silently converting them. Use trapezoids only across consecutive observed readings; never bridge an internal missing reading. Record covered segments and their area separately from the full-window area, which is unavailable if any segment is missing. Do not infer a missing terminal reading or extrapolate a tail. Reject comparison of receipts with different units or target windows. In the toy reading series at 0, 1, and 3 hours, values 2, 4, and 0 task-equivalents/hour give 3 + 4 = 7 task-equivalents. A missing reading at hour 3 leaves only the observed area of 3.

## Directed records

For fictional classroom resource referrals, a tie means one recorded referral from the sender to the recipient within the declared window. Use a separate vertex roster so that no recorded ties does not imply the vertex is absent. For an unweighted directed graph, collapse exact ordered-pair repeats, not reciprocals. Reconcile directed pairs to the original ledger before scoring; a legitimate reciprocal pair would have two source records. In-degree measures distinct recorded senders; out-degree measures distinct recorded recipients. For A→B (twice), A→C, B→C, and isolated D, `(in,out)` is A `(0,2)`, B `(1,1)`, C `(2,0)`, D `(0,0)`. Omitting A→C makes A `(0,1)` and C `(1,0)`; retain both scenarios and do not present the absent record as verified absence of a real tie. Record the layout seed (42 in the toy receipt) before drawing; the replay does not render a layout. These are descriptive degree centralities, not independent-node inference.

## Independent study effects

See [Independent standardized effects](study-effect-ledger-and-meta-analysis-exports.md#independent-standardized-effects).

## Model and transform receipts

- **Count contrast:** See [Balanced Poisson and approximate shrinkage](blocked-count-contrast-handoff.md#balanced-poisson-and-approximate-shrinkage).
- **School nesting:** Separate a student predictor into its deviation from the school mean and the school mean itself. In the balanced fixture, fit the within and between slopes separately, then use an ANOVA moment estimate of the random-intercept variance: between residual mean square minus within residual mean square divided by school size. Report both variance components and conditional ICC (`schoolVariance/(schoolVariance+residualVariance)`), with ICC unavailable if total variance is zero. Flag a nonpositive raw school variance as a boundary fit rather than reporting negative variance. This is a balanced Gaussian reference calculation, not a mixed-model optimizer or a recipe for arbitrary unequal cluster sizes.
- **PCA:** Record row/column order, training means, sample SD scaling, and exclusions before scoring. Exclude constant columns (zero scale), retain the fitted transform for applying scores, and compare both score and loading orientation up to a joint sign flip. The fixture uses a two-column standardized covariance eigendecomposition with an independent one-component reference and a reconstruction check; it does not select a component count for arbitrary data.

## Identification checks by design

See [Staggered comparators and cutoff support](causal-design-acceptance.md#staggered-comparators-and-cutoff-support) and [Weak instrument receipts](causal-design-acceptance.md#weak-instrument-receipts). No test here establishes whether these assumptions hold in actual data. Expression-specific regulatory-network inference remains open: this fixture covers only generic quantitative and fictional administrative or educational records, and its directed-record checks are not evidence for expression inference.
