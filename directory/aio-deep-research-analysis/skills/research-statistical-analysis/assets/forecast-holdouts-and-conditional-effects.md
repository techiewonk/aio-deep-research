# Temporal validation and conditional effects

From the checkout root, run:

```sh
node skills/research-statistical-analysis/scripts/check-forecast-holdouts-and-conditional-effects.mjs
node --test test/research-statistical-analysis/scripts/check-forecast-holdouts-and-conditional-effects.test.mjs
```

The first command emits two independent sets of receipts from fictional data; the second also checks rejection cases. No input files, external runtime or provider are required.

## Holdout rules

See [Method and observables](forecast-holdout-audit.md#method-and-observables). The rolling receipt has separate [coverage and crossed-bound rules](forecast-holdout-audit.md#rolling-multi-horizon-replays).

## First replay

For recurring peaks and the known break, see [Rolling multi-horizon replays](forecast-holdout-audit.md#rolling-multi-horizon-replays).

- **Conditional decomposition.** On fictional education records, compare `X=1` with `X=0` separately at observed moderator levels `0` and `1` (32 rows in each level-by-exposure stratum). Fit the exposure contrast in mediator `a` and the within-exposure mediator slope `b` in the outcome model. Preserve indirect `a×b`, direct, and total outcome contrasts separately. The 95% marginal percentile intervals replay 400 row-resamples within the declared strata (seed `42`). They are neither exact nor simultaneous. An unsupported level or singular mediator fit is refused. Challenging confounding assumptions leaves the numbers intact but limits wording to descriptive decomposition; the model does not establish identification even in the unchallenged receipt.

| Moderator | `a` | `b` | Indirect | Direct | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 | 1 [0.500, 1.500] | 3 [2.726, 3.250] | 3 [1.365, 4.484] | 2 [1.431, 2.555] | 5 [3.313, 6.625] |
| 1 | 2 [1.500, 2.438] | 2 [1.759, 2.250] | 4 [2.913, 5.060] | 3 [2.211, 3.720] | 7 [5.875, 8.063] |

## Second replay

See [Rolling multi-horizon replays](forecast-holdout-audit.md#rolling-multi-horizon-replays).
