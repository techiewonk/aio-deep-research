# research-model-development references

Worked examples and method guides for the research-model-development skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="cohort-timing-and-architecture-conformance"></a>

## Model-design checks before comparison

Use these checks after freezing the comparison and split, but before evaluating held-out records. The examples use fictional program records, inventory groups, and small numeric arrays. The fixture checks design decisions, not actual clinical performance, transport, treatment effects, or deployment readiness.

From the checkout root:

```sh
node --test test/research-model-development/cohort-timing-and-architecture-conformance.test.mjs
```

### Prediction time and validation tier

Record the prediction index, endpoint horizon, and feature cutoff. For each feature, retain the source revision, time of occurrence, and time when it became available. A disjoint split does not fix a feature that occurred after the cutoff or was published late. Reuse `prepareCohort` from model evaluation to screen and fingerprint the permitted inputs; add the source and cutoff to each rejection before evaluating held-out predictions.

Plan internal, temporal, and external validation separately. In the fixture, only a disjoint internal partition is attainable. A temporal upgrade needs a later disjoint cohort, adequate follow-up and observed outcomes. An external upgrade also needs an independent cohort with harmonized eligibility and endpoints; the proposed eligibility is shifted and no such cohort is available. Freeze the evaluation, including separate discrimination and calibration checks. Selecting a tier is not evidence that it ran.

Reuse `fixedHorizonRoc` for the fixture's binary outcome: an earlier event that prevents the target event is a known non-case, not a censoring event. Early censoring leaves the horizon outcome unknown. The requested day-12 result is withheld; the shorter day-4 control only checks toy rank arithmetic. Neither supports clinical readiness, transport, or an inference about treatment effects.

### Cohort and figure provenance

Record cohort roles and case definitions before pooling. Here the definitions differ and batch determines group within the eligible development records. Block pooled inference and reserve the independent cohort for one evaluation after freezing the plan. The minimum plan limits work to exploratory association within a comparable cohort. The expanded plan first reconciles definitions and addresses the batch/group overlap, then validates independently. Neither a discovery association nor predictive performance is mechanism evidence.

Bind each figure input list to its filter revision. In the fixture, replaying `all-development/v1` explains how excluded sample `a2` reached the preview. Replaying `eligible-development/v2` removes it but does not fix the pooling problems. An ID list that does not reproduce under its declared filter is unbound, not proven to come from that filter.

### Component changes and merges

For a component replacement, record the parent, variant, operator, intended change, and the downstream consumer's expected shape and dtype. The score head expects two `Float32` values. The replacement produces two `Float64` values, so the comparison is blocked until the variant restores the interface.

For the two-parent toy merge, compare the token at each index, not just vocabulary membership. An index permutation blocks mixing. With aligned indices, record the coefficients and SHA-256 digests of the exact parent records, pin the held-out rows, and report both parent outputs beside the merge. The fixture uses weighted scalar lookups only; it makes no claim about compatibility or quality of real checkpoints.

### Architecture conformance

`attention/v1#prefix-mean` permits position `i` to see only positions `0..i`, with uniform weights in this toy. Compare fixed outputs and verify that changing a suffix does not alter outputs for the identical prefix. An unmasked mean changes those outputs. `residual/v1#center-branch-before-add` subtracts the branch mean before adding the skip vector; the omitted step produces `[3, 7]` rather than `[0, 4]`. These two checks localize independent deviations; passing them does not certify a general attention implementation.

<a id="model-design-preflight"></a>

## Model design preflight

See [Model-design checks before comparison](#cohort-timing-and-architecture-conformance) for the pinned fixture, its assumptions, and the checkout test command. The [model design preflight module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-model-development/scripts/model-design-preflight.mjs) re-exports the pinned checker, which imports the cohort ledger and fixed-horizon ROC implementations from this same skill.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Model-design checks before comparison](#model-design-preflight)
