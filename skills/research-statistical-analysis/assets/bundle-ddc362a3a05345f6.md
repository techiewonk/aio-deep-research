# Temporal validation and conditional effects

From the checkout root, run:

```sh
node skills/research-statistical-analysis/scripts/check-bundle-ddc362a3a05345f6.mjs
node --test test/bundle-ddc362a3a05345f6.test.mjs
```

The first command emits two independent sets of receipts from fictional data; the second also checks rejection cases. No input files, external runtime or provider are required.

## Holdout rules

Declare the forecast target, route, origin and horizons before scoring. The replay uses a regular integer time index and assumes an observation is available at its timestamp. For delayed or revised feeds, you need an as-of history at each origin; do not substitute the final revised series. The replay rejects out-of-order rows and origins, non-future or gapped holdouts, missing outcomes and covariates with late or unknown availability. Covariate declarations are checked but not fitted. The known-spread route uses paired values from training only. Mutating held-out outcomes changes scoring, not the fitted points, bounds or naive baseline for that origin.

Keep the forecast and its last-value baseline on the original outcome scale. Use only earlier in-regime forecast errors at the same horizon to construct empirical bounds. Record nominal coverage as upper quantile level minus lower quantile level; record observed coverage as hits divided by eligible scored targets. Flag crossed bounds without swapping them or treating them as a miss; all-crossed coverage is unavailable, unlike zero hits among eligible targets. Report by horizon, not as a pooled precision claim. The bounds are illustrative, sometimes degenerate, and are not calibrated guarantees. The lag-one statistic uses consecutive origins within each horizon and regime; the absolute `0.5` flag is descriptive, not a hypothesis test. Short, gapped or constant segments do not imply zero autocorrelation.

## First replay

- **Recurring peaks.** The declaration fixes a four-step period, phase `2`, minimum base `2`, minimum absolute rise `5`, and at least two consecutive qualifying cycles. Peaks at `2, 6, 10` qualify; the rival rises by `19.99` at `6` from base `0.01` and does not qualify. The window `[12,15]` is held out; changing its peak cannot change the recurrence receipt. A separate persistence forecast over that window scores `1/1` at each of horizons 1–4 versus nominal `0.80`. One target per horizon is too little to judge calibration or forecast utility.
- **Known break.** The slope is `2` and a documented counter revision adds `20` from time `10`. The first origin uses `[0,7]`; later origins start their training at `10`. A break record not yet available is rejected if it would be needed for the fit. A held-out deviation at time `20` produces a miss at both horizons. Observed coverage is `3/4` versus nominal `0.80` at each horizon. The lag-one diagnostic for post-break horizon 1 is `−1/6`; there is too little pre-break residual history to estimate it.
- **Conditional decomposition.** On fictional education records, compare `X=1` with `X=0` separately at observed moderator levels `0` and `1` (32 rows in each level-by-exposure stratum). Fit the exposure contrast in mediator `a` and the within-exposure mediator slope `b` in the outcome model. Preserve indirect `a×b`, direct, and total outcome contrasts separately. The 95% marginal percentile intervals replay 400 row-resamples within the declared strata (seed `42`). They are neither exact nor simultaneous. An unsupported level or singular mediator fit is refused. Challenging confounding assumptions leaves the numbers intact but limits wording to descriptive decomposition; the model does not establish identification even in the unchallenged receipt.

| Moderator | `a` | `b` | Indirect | Direct | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 | 1 [0.500, 1.500] | 3 [2.726, 3.250] | 3 [1.365, 4.484] | 2 [1.431, 2.555] | 5 [3.313, 6.625] |
| 1 | 2 [1.500, 2.438] | 2 [1.759, 2.250] | 4 [2.913, 5.060] | 3 [2.211, 3.720] | 7 [5.875, 8.063] |

## Second replay

- **Known stationary and integrated constructions.** Seed `1776` generates a stationary moving sum of eight shocks and a shared random-walk pair with `Y−2X` equal to a stationary shock by construction. Use the training level mean for the stationary series. For the pair, add the training spread mean to twice the latest training `X`; the fixed coefficient comes from the generator, not a fit to held-out data. Both predict outcome levels, not a switch from levels to differences as the score target. At origin `37`, horizon 1 residuals are approximately `2.947` and `−3.105`, respectively. The stationary level-mean route flags residual autocorrelation at both horizons; the known-spread route does not cross the flag threshold. Each route scores `15/20` at horizon 1 and `14/20` at horizon 2 versus nominal `0.75`. This is not a stationarity or cointegration test, a general route selector, or a fitted error-correction model.
- **Measurement revision.** A separate series has slope `3` and a documented `+15` revision at time `9`. Origin `19` trains on `[9,19]` and forecasts `75` at horizon 1 and `78` at horizon 2, against `73` and `78`. Across four origins, each horizon scores `3/4` versus nominal `0.75`.
- **Persistence baseline.** With horizons 1 and 2, the point equals the last observed outcome at the origin. Each horizon scores `4/4` versus nominal `0.75`. The held-out score distinguishes a missing outcome (rejected) from an observed zero (residual `−4` in the test). Crossed quantiles in the negative control have no coverage score and do not shrink the nominal level.

External product validation, native forecasting checkpoints or runtimes, external mediation packages and any biological application are outside this replay and were not verified. The receipts are scoped synthetic evidence, not ledger closures.
