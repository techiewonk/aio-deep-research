# Replay survival, grouped denominators, and a within-entity estimate

From the checkout root, run the compatibility wrapper (or invoke the behavior-named script modules directly). It prints JSON for the built-in fictional fixtures and does not read outside data.

```sh
node skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs
```

Behavior-named script modules:
- [check-survival-risk-sets.mjs](../scripts/check-survival-risk-sets.mjs): `survivalReplay`, `twoStepPHReplay`, and survival/PH fixtures (`tied`, `multiTie`, `ph`, `delayed`, `competing`).
- [check-grouped-denominators.mjs](../scripts/check-grouped-denominators.mjs): `groupedReplay` and the `grouped` fixture.
- [check-within-entity-panel.mjs](../scripts/check-within-entity-panel.mjs): `panelReplay` and the `panel` fixture.

## Check the survival ledger

See [Risk sets ties and delayed entry](survival-risk-sets.md#risk-sets-ties-and-delayed-entry), [Competing incidence and intervals](survival-risk-sets.md#competing-incidence-and-intervals), [Descriptive hazards not Cox diagnostics](survival-risk-sets.md#descriptive-hazards-not-cox-diagnostics).

## Check descriptive denominators

`grouped` preserves an observed zero and treats only explicit `null` as missing. The replay accepts small integer measurements and reports each group's row count and each variable's complete sorted observations, observed N, and missing count. Groups A and B contain four and three records. Pearson correlations use only rows complete for that pair. A's `x:y`, `x:z`, and `y:z` use `2, 3, 2` records respectively; the latter two have constant `z` and return `null` with a warning. B's `x:y` is an observed zero correlation, not undefined. These are exploratory summaries.

## Check the panel key and uncertainty

`panel` rejects duplicate entity-time keys before estimating a single entity-demeaned slope. The clean panel has 12 rows and four entities; the slope is 3. Demeaned predictor sum of squares is 8; entity scores of `−4, −2, 0, 6` give a sandwich numerator of 56. The factor is `G/(G−1) × (N−1)/(N−G−1) = 44/21`, explicitly counting entity effects in residual degrees of freedom. The clustered SE is `sqrt(11/6)`; the IID foil, calculated from residual sum of squares 28 and seven residual degrees of freedom, is `sqrt(1/2)`. Four clusters make this an arithmetic replay, not a basis for reliable small-cluster inference. There is no treatment contrast or difference-in-differences claim.

**Within versus between.** Reuse the entity-demeaned estimator on records `x=10a+t`, `y=−20a+3t` for entity index `a=0..3`, time `t=0..2`. The within slope is `3`, the between-entity slope is `−2`, and the pooled slope is negative. For a within-entity question use the within slope; pooling mixes the two sources of variation, while the stable entity effect is correlated with the predictor and violates standard random-effects exogeneity. Repeated rows cannot be treated as independent. Keep the entity clustering declaration even though this tiny noiseless example provides no credible cluster inference. This is a separate descriptive example, not the [staggered panel fixture](panel-design-replay.md).

## Limits

This replay supplies numerical curve coordinates, not a rendered plot. Unadjusted and covariate-adjusted Cox fits, their separate analysis samples, model-specific PH diagnostics, and reconciliation of a Cox table with rendered intervals are not verified. No native package parity, external reference run, human review, or cross-runtime check is claimed. Biological engineering, exploit and attack reproduction, and weapon operations are excluded.
