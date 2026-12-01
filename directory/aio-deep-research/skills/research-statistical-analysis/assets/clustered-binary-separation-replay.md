# Clustered binary separation replay

This offline example uses invented tile checks on trays. The analysis row is one tile. The declared clustering unit is the tray: tiles on the same tray would not count as independent for uncertainty, and the planned covariance is one-way cluster-robust by `tray`. This is a declaration, not a claim of adequate independent clusters. No covariance or inference is computed.

## Frozen inputs

Start with seed 29. For each tile in ID order, advance `state = (11 * state + 7) mod 37`; `pattern` is 1 when `state >= 18`, otherwise 0. Deliberately set `passed = pattern` to build the failure example. Fit plans mark the IDs to omit before fitting; `none` retains all eligible rows. The two trimmed plans omit different tiles but have the same retained count. In a separate control scenario, each `bin` line is a grouped binomial observation (successes, trials) on a different invented tray.

```clustered-binary-separation-v1
seed|29
cluster|tray|one-way-cluster-robust
fit|tile-all|none
fit|tile-trim-a|t02
fit|tile-trim-b|t03
fit|tray-control|none
row|t01|tray-1|1|1
row|t02|tray-1|0|0
row|t03|tray-1|0|0
row|t04|tray-2|0|0
row|t05|tray-2|0|0
row|t06|tray-2|1|1
row|t07|tray-3|1|1
row|t08|tray-3|0|0
row|t09|tray-3|0|0
row|t10|tray-4|0|0
row|t11|tray-4|0|0
row|t12|tray-4|1|1
bin|bin-1|0|8
bin|bin-2|2|8
bin|bin-3|6|8
bin|bin-4|8|8
```

## Fit and comparison decisions

- **Tile fits (`tile-all`, `tile-trim-a`, `tile-trim-b`):** Attempt the fixed unpenalized binomial-logit fit `passed ~ 1 + pattern`. Both predictor levels are present, and the negative log-likelihood along `eta = t * (2 * pattern - 1)` is `n * log(1 + exp(-t))`. It decreases toward zero as `t` grows, but no finite `t` attains zero. The replay checks only `t = 0, 1, 2, 4` and uses the ray, not a convergence tolerance, to diagnose complete separation. Withhold the coefficient and its uncertainty; leave dispersion unevaluated rather than computing it from the failed fit.
- **Grouped control (`tray-control`):** Fit an intercept-only binomial logit with a finite fitted probability of `16/32 = 1/2`. Mixed outcomes rule out separation in this intercept-only design. Against the working grouped-binomial variance of `8(1/2)(1/2) = 2` per row, the Pearson statistic is `20` on `4 - 1 = 3` residual degrees of freedom. The exact ratio `20/3` flags excess variation relative to this working variance, not separation. This is a descriptive flag on the fixed control, not a calibrated test or a recommendation to use a specific correction.
- **Comparison gate:** Keep both fit IDs and the eligible row sets. Block `tile-all` vs. `tile-trim-a` and `tile-trim-a` vs. `tile-trim-b` on unequal eligible IDs, even when counts match. Equal eligible IDs alone would not make a failed fit interpretable. Do not compare the grouped control with the tile fits as if they were alternatives for the same design.

## Run

From the skill directory:

```sh
node scripts/check-clustered-binary-separation-replay.mjs
```

The checker pins the exact bytes between the fixture fences, including the final LF. It does not verify the surrounding prose or fit arbitrary data. This replay provides no general regression solver, cluster-adjusted inference, automated model choice, or remedy for separation or excess dispersion.
