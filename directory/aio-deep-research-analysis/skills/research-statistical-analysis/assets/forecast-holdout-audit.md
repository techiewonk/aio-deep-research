# Forecast holdout audit

Use this replay to check chronological expanding-window holdout scoring, feature availability timestamps, baseline comparison, and quantile-interval ordering on a fictional time series.

## Method and observables

Declare the outcome scale, forecasting route, origin and horizons before scoring. Use only as-of inputs: when observations are delayed or revised, keep the data visible at each origin, not the final revised series. A held-out target can change scoring, not fitted points, bounds or a last-value baseline for that origin.

- Freeze expanding, contiguous training windows by origin (`w.train` equals `0..w.origin`), a fixed integer forecast horizon (`w.target === w.origin + horizon`), and the held-out targets before scoring.
- Record each feature's availability time (`availableAt`) separately from its target time: a future calendar entry known at or before origin (`availableAt <= origin`) may be usable; a future observed response is not.
- Score the baseline on the same windows (`baselineMAE = 1.5` across origins `1` and `3` at horizon `1` on `[10, 12, 11, 13, 15]`).
- Record nominal central coverage as `upper − lower` quantile level (`0.9 − 0.1 = 0.8`) and observed coverage as inclusive hits over eligible held-out windows (`1` hit out of `2` windows, `observed = 0.5`).

## Negative controls and limits

- Reject out-of-order origins, nonchronological or shuffled training splits (such as `[0, 2]` or `[1, 0]`), and any feature or training label available after the forecast origin (`availableAt > origin`).
- Check quantile ordering (`lower <= upper`) before scoring; reject crossed quantiles rather than sorting them and silently calling them valid.
- Small replay coverage is not calibration evidence.

## Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, scientific support, or a production fit, and it does not validate a package-specific forecasting implementation.

## Rolling multi-horizon replays

In this separate [rolling replay](forecast-holdouts-and-conditional-effects.md), use a regular integer index, allow observations at their stated timestamps, and reject unordered rows or origins, non-future or gapped holdouts, missing outcomes and covariates with late or unknown availability. Covariates are checked but not fitted; paired spread inputs are training-only.

Keep the forecast and its last-value baseline on the original outcome scale. Use only earlier in-regime forecast errors at the same horizon to construct empirical bounds. Record nominal coverage as upper quantile level minus lower quantile level; record observed coverage as hits divided by eligible scored targets. Unlike the expanding-window rejection control, retain a crossed-bound status without swapping the bounds or treating them as a miss; all-crossed coverage is unavailable, unlike zero hits among eligible targets. Report by horizon, not as a pooled precision claim. The bounds are illustrative, sometimes degenerate, and are not calibrated guarantees. The lag-one statistic uses consecutive origins within each horizon and regime; the absolute `0.5` flag is descriptive, not a hypothesis test. Short, gapped or constant segments do not imply zero autocorrelation.

- **Recurring peaks.** The declaration fixes a four-step period, phase `2`, minimum base `2`, minimum absolute rise `5`, and at least two consecutive qualifying cycles. Peaks at `2, 6, 10` qualify; the rival rises by `19.99` at `6` from base `0.01` and does not qualify. The window `[12,15]` is held out; changing its peak cannot change the recurrence receipt. A separate persistence forecast over that window scores `1/1` at each of horizons 1–4 versus nominal `0.80`. One target per horizon is too little to judge calibration or forecast utility.
- **Known break.** The slope is `2` and a documented counter revision adds `20` from time `10`. The first origin uses `[0,7]`; later origins start their training at `10`. A break record not yet available is rejected if it would be needed for the fit. A held-out deviation at time `20` produces a miss at both horizons. Observed coverage is `3/4` versus nominal `0.80` at each horizon. The lag-one diagnostic for post-break horizon 1 is `−1/6`; there is too little pre-break residual history to estimate it.
- **Known stationary and integrated constructions.** Seed `1776` generates a stationary moving sum of eight shocks and a shared random-walk pair with `Y−2X` equal to a stationary shock by construction. Use the training level mean for the stationary series. For the pair, add the training spread mean to twice the latest training `X`; the fixed coefficient comes from the generator, not a fit to held-out data. Both predict outcome levels, not a switch from levels to differences as the score target. At origin `37`, horizon 1 residuals are approximately `2.947` and `−3.105`, respectively. The stationary level-mean route flags residual autocorrelation at both horizons; the known-spread route does not cross the flag threshold. Each route scores `15/20` at horizon 1 and `14/20` at horizon 2 versus nominal `0.75`. This is not a stationarity or cointegration test, a general route selector, or a fitted error-correction model.
- **Measurement revision.** A separate series has slope `3` and a documented `+15` revision at time `9`. Origin `19` trains on `[9,19]` and forecasts `75` at horizon 1 and `78` at horizon 2, against `73` and `78`. Across four origins, each horizon scores `3/4` versus nominal `0.75`.
- **Persistence baseline.** With horizons 1 and 2, the point equals the last observed outcome at the origin. Each horizon scores `4/4` versus nominal `0.75`. The held-out score distinguishes a missing outcome (rejected) from an observed zero (residual `−4` in the test). Crossed quantiles in the negative control have no coverage score and do not shrink the nominal level.

External product validation, native forecasting checkpoints or runtimes, external mediation packages and any biological application are outside this replay and were not verified. The receipts are scoped synthetic evidence, not ledger closures.

## Dated probability forecasts

Score a probability forecast only if it was dated before the deadline, the matching target and revision matured, and the outcome was available at evaluation. Distinguish no forecast, mismatch, and unresolved outcome from a scored miss. Report the number scored, mean forecast and event fraction by forecaster and band; an empty band has no event fraction, and a one-record band does not establish reliability. A toy shared probability offset is fit on the early matched records, clipped to `[0,1]`, and scored only on the later eligible forecast. Keep training IDs and the fit cutoff; never count fitting records as validation.
