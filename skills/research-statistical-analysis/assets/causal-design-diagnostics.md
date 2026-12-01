# Causal design diagnostics

For observational and quasi-experimental estimates, the estimate is only as credible as the design's identifying assumption. Before reporting an effect, run the diagnostics for the design and report them with the estimate. These checks are tool-neutral; they apply whether the analysis runs in Python, R, or Stata.

| Design | Identifying assumption | Required diagnostics | Report |
|---|---|---|---|
| Difference-in-differences (two periods) | Treated and control groups would have followed parallel paths without treatment | Pre-period trends by group; placebo test on a pre-period "treatment" | Estimate with clustered uncertainty at the treatment-assignment level; pre-trend plot |
| Staggered adoption | Same as above, for each adoption cohort; no bias from comparing late to early adopters | An estimator robust to heterogeneous timing; event-study leads and lags; share of comparisons that use already-treated units | Event-study plot with leads; aggregation method stated |
| Event study | No anticipation; parallel trends | Lead coefficients jointly near zero; sensitivity to plausible trend violations | Leads and lags with intervals; reference period stated |
| Regression discontinuity | Units cannot precisely manipulate the running variable; other factors are continuous at the cutoff | Density test at the cutoff; covariate balance at the cutoff; bandwidth sensitivity; placebo cutoffs | Estimate with bandwidth, kernel, and polynomial order; plot of binned outcomes |
| Instrumental variables | The instrument affects the outcome only through the treatment and is as good as random | First-stage strength with a weak-instrument-robust test; argument for exclusion; over-identification test when there are several instruments | First stage, reduced form, and the IV estimate; the population whose effect is estimated (compliers) |
| Synthetic control | A weighted combination of donor units reproduces the treated unit before treatment | Pre-period fit; donor weights; placebo runs on each donor; leave-one-out donors | Gap plot; placebo distribution; inference from placebo rank |
| Matching or weighting | No unmeasured confounding; overlap between groups | Covariate balance after matching or weighting; overlap of propensity scores; trimming rule | Balance table; effective sample size; sensitivity to unmeasured confounding |
| Double or debiased machine learning | No unmeasured confounding; nuisance models good enough | Cross-fitting with stated folds; nuisance-model performance; stability across seeds and learners | Estimate with interval; learners used; variation across seeds |
| Panel fixed effects | Time-invariant unobserved confounders only | Which variation identifies the effect; within-unit variance of the treatment; clustered errors | Fixed effects included; cluster level; number of units contributing variation |

## Rules

- Choose the design before seeing outcome estimates, and record the choice with the analysis plan.
- A failed diagnostic is a result. Report it and narrow or withdraw the causal claim; do not drop the diagnostic.
- Report every specification run for the headline estimate, or say how specifications were selected.
- State the population the estimate applies to (all treated units, compliers, units near the cutoff) in the claim itself.
