# Synthetic evaluation contracts

From the checkout root, run `node --test test/research-model-evaluation/scripts/check-attribution-and-time-anchored-evaluation.test.mjs`. The fixture uses fictional records and supplied toy predictions. It does not fit or run a model, validate a real cohort, or establish scientific support.

## Attribution provenance

Use `attributionAudit` for the toy linear logit `intercept + weights · features`. Bind each audit to its masker, output scale, and SHA-256 of the ordered background rows serialized as JSON. For the mean-reference masker, the background mean determines the contributions; the recorded reference determines the baseline. Require the reference to match the background mean and the baseline plus contributions to match each declared logit within `1e-9`. Report mean absolute contributions separately for each background. The fixture reverses the feature ranking by changing the background; the rankings do not imply causality.

## Temporal evaluation

Use `forecastAudit` with a fixed set of `(seriesId, origin, horizon)` keys and exact target timestamps. Check units and reject duplicate, missing, and off-plan predictions. Preprocessing fit records must end by the origin. Observed inputs must have occurred and become available by that origin; a scheduled field can refer to a future time only if explicitly allowlisted and already available. Exclude only outcomes recorded as missing (`null`), and apply the same scorable keys to all arms.

Both forecast quantile bounds must be finite and ordered. Report pooled and category-balanced MAE separately, inclusive interval coverage, empirical CRPS from the supplied samples, and MASE using the mean absolute seasonal-lag difference through the origin. If that scale is zero or unavailable, report unavailable MASE rather than substituting another scale. Compare with training-only persistence, the most recent observation of the target's seasonal phase, and empirical climatology. The toy climatology uses its training mean for the point and its training range for the interval; this is not a nominal-coverage claim. Audit only the supplied lineage fields; do not treat them as proof that preprocessing ran.

For a separate whole-group choice holdout, use `choiceAudit`. Reject trial records that expose events after the cutoff, use labels or predictions outside the offered set, or change predictions when replayed on the visible prefix alone. Provide both replay results from the same scoring rule; the checker compares them but does not call a predictor. Report per-group numerator and denominator as well as the pooled micro accuracy under `choice-exact-v1`. The fixture uses fictional groups, not observations of real people.

## Censored horizon and figure handoff

Use `survivalAudit` to bind the risk rows and figure metadata to one horizon, cohort, model, and run. Check that external-validation IDs do not occur among development IDs. Compare mean predicted risk with the cohort-level Kaplan–Meier estimate of event risk at the declared horizon. Report the Greenwood standard error of the observed risk, not uncertainty of the prediction scores, and count those at risk immediately before the horizon (including records ending at that time). The checker rejects a horizon beyond the cohort's follow-up support unless estimated survival has already fallen to zero. The Greenwood error is unavailable when a risk set is exhausted by events. The fixture checks a metadata handoff; it neither renders nor approves a figure.
