# Replay predictive, sampling, and regression gates

From the checkout root, run these built-in Node replays. The first emits the Bayesian and grouped OLS records. The second is the separate, existing binary diagnostic replay; it is not a comparison between the OLS and binary fits.

```sh
node skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs
node skills/research-statistical-analysis/scripts/check-clustered-binary-separation-replay.mjs
```

Add `--draws` to the first command to include the ordered chains for audit. Keep failed chains as audit inputs, not posterior summaries. Record the run's `version`, `runtime`, `seed`, `inputSha256`, `fitId`, prior and kernel settings with `drawSha256`. The draw digest binds the ordered chains to that metadata (UTF-8 `JSON.stringify` of the ordered object used by the checker). It is a local replay identifier, not analyst attestation or a cross-runtime bitwise guarantee.

## Start with the contrast and independent unit

The fictional scores use a planted B-minus-A contrast of 2, centered arm codes ±0.5, a fixed zero intercept, and known individual variance of 1. The school case has six schools per arm and four children per school, with independent Gaussian school intercepts of variance 1 integrated out. For this balanced design, the observed arm difference has sampling variance `2 * (1 + 1/4) / 6 = 5/12`, not the variance from treating all 48 children as independent. The simple case has twelve independent scores per arm and variance `1/6` for the observed difference. Both estimate a B-minus-A expected score contrast on their own data; the replay blocks across datasets even if the written estimand labels match.

## Read the two checks and the sampling gate separately

- Draw 2,048 prior-predictive contrasts before using outcomes in the fit. Check whether at least 90% fall in the fixture's plausible score-difference range of −6 to 6. This is a deliberately chosen toy tolerance, not a universal test. Keep the count, denominator and empirical interval, including a true count of zero.
- Condition the Gaussian prior on the observed difference using conjugate normal precision weighting. Four seeded chains each retain 512 draws. The `iid` kernel draws directly from this conditional distribution. The deliberately slow Gaussian AR kernel has the same stationary target but starts at alternating ±8 target standard deviations and retains the transient draws to exercise the failure gate. These are not HMC divergences: the diagnostic is not applicable and the count is `null`, not zero.
- Require classical split R-hat ≤1.05 and minimum per-chain estimated ESS ≥100 for this replay. The ESS estimate stops at the first nonpositive sample autocorrelation or 128 lags. This is not rank-normalized R-hat, bulk/tail ESS, or a guarantee of convergence.
- Generate a replicated difference for each posterior draw using the same design variance and a separate seeded noise stream. The observed difference must lie within its central 95% empirical interval. A failed sampling gate leaves this predictive result `diagnostic-only`. This in-sample check uses the observed contrast again; it is not held-out predictive validation or general calibration evidence.
- Check `blockers` before reading `posterior`. A blocked result has no summary, even when raw draws and predictive evidence are retained. The regular and modest priors can be compared on the same simple data and estimand; the emitted mean shift is a Monte Carlo summary, not evidence of a meaningful difference. The extreme prior and slow run retain both failures. The tight contrary prior passes prior prediction and sampling but fails posterior prediction; its record links to the earlier fit and draw digest without replacing the earlier result. Blocked runs are ineligible for ranking; ranking is not evaluated even for eligible runs.

### Separate holdout and influence checks

- **Influence versus nominal score.** Compare the sum of exact leave-one-out Gaussian log scores for two similar location priors on the same nine scores, with observation variance fixed at `1`. The nominal gap is below `0.1`. Dropping `score-8` moves each fitted posterior location by more than `0.5`; identify the case and retain the warning in the ranking receipt. The hand-set case-deletion threshold is not a package influence diagnostic, and the nominal score does not rank the models reliably in this exercise.
- **Prior changes and holdout coverage.** Fit the same conjugate model to twelve seeded training scores under broad and deliberately tight zero-centered priors; use the same 64 separate seeded scores for both predictive checks. Retain the earlier fit and both prior rationales. The tight variant falls below the fixture's minimum coverage of `0.80` for a nominal `0.95` predictive interval, so keep it diagnostic-only. This is one frozen holdout check, not evidence of general calibration.
- **Monte Carlo error.** For 256 seeded reference draws on the equally weighted support `{-1, 1}`, the reference mean's theoretical IID Monte Carlo SE is `1/16`. This formula is for the IID reference, not the constant negative-control chain. Flag that chain, keep the draws separately, and withhold a pooled estimate or convergence claim.

## Keep regression diagnostics separate

For the fictional grouped scores, each of the 16 clusters shares an error term, and `z` is associated with both `x` and the outcome by construction. Compare iid OLS and one-way CR1 on the same 64 rows and pooled fit ID; the coefficient stays 2.25 while the standard error changes from about 0.275 to 0.390. The specification adjusting for `z` has a separate fit ID and a coefficient of 2. The covariance change addresses dependence, not identification; report both coefficients descriptively.

In the binary replay, complete separation means there is no finite maximum-likelihood estimate for the separated fit, so its coefficients and dispersion assessment are withheld. Excess dispersion is instead seen in the finite, grouped intercept-only control (Pearson statistic 20 on 3 residual degrees of freedom). Inspect the recorded fit IDs and left-/right-only row IDs: the two trimmed fits cannot be directly compared even though both keep 11 rows.

These exercises use only local fictional data. A genuine divergent HMC fit, native R/PyMC or other runtime behavior, independent predictive calibration, real-data inference, and general model ranking are outside this replay and remain unverified.
