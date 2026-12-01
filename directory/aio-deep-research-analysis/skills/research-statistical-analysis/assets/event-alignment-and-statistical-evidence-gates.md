# Replay statistical evidence gates

Run from the checkout root. The checker prints receipts for fixed fictional inputs; the test also exercises existing local replays. Neither requires a provider or reads real records.

```sh
node skills/research-statistical-analysis/scripts/check-event-alignment-and-model-diagnostic-gates.mjs
node --test test/research-statistical-analysis/event-alignment-and-model-diagnostic-gates.test.mjs
```

## Eligible rows, contrasts, and assumptions

- **Firm-year events.** See [Firm-year event anchors](event-window-eligibility.md#firm-year-event-anchors).
- **Weak first stage.** See [Weak instrument receipts](causal-design-acceptance.md#weak-instrument-receipts).
- **Subgroup effects.** See [Overlap and leakage are independent](participant-fold-and-subgroup-support.md#overlap-and-leakage-are-independent).
- **Measurement limits.** A `0.20` effect is detectable in the fictional known-variance construction, but its illustrative interval sits below the prespecified `0.50` practical threshold. The shortened score has no validation evidence. Record detectability, practical importance, and measurement validity separately; do not treat the score as validated.

## Predictive and sampling failures

See [Read the two checks and the sampling gate separately](predictive-sampling-and-regression-gates.md#read-the-two-checks-and-the-sampling-gate-separately) and [Keep regression diagnostics separate](predictive-sampling-and-regression-gates.md#keep-regression-diagnostics-separate). These are separate predictive, sampling, and regression checks, not a native HMC-divergence replay.

```sh
node skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs
node skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs
node skills/research-statistical-analysis/scripts/check-clustered-binary-separation-replay.mjs
```

## Model support and comparability

- **Structural demand.** Before evaluating the model, record the identification memo with observed moments, restrictions, and the unresolved extrapolation. Two fixed curvature candidates give the same loss at prices `10` and `11` but predictions of `90` and `70` at price `15`. Keep the separate unstable fixed-point stress run and its exhausted iteration budget visible; it supplies no accepted prediction. The memo permits diagnostic evaluation, not inference. Uncertainty is absent and a unique policy prediction is withheld.
- **Distance and identity.** See [Repeated location visits](ordination-and-distance-lineage.md#repeated-location-visits).
- **Timing under incompatible measurement.** See [Recurrence and delete-one-cycle](temporal-peak-comparability.md#recurrence-and-delete-one-cycle).

These receipts illustrate local arithmetic and decision gates only. They do not establish external observations, native-package behavior, or scientific support.
