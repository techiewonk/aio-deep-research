# Synthetic experiment receipts

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/synthetic-experiment-receipts.test.mjs
```

The fixtures use fictional tile counts, sorting records, and inert frame records. They check what follows from the supplied records, not whether the records are authentic or complete outside the fixture. The helpers do not run experiments, simulate systems, fit models, or grant permission.

## Capped campaign

Reuse `replayCampaign` in `scripts/check-campaign-and-attempt-retrospective.mjs`. Freeze a comparison key, proposed configurations and an attempt cap before reconciling dispositions. An infeasible proposal or duplicate consumes no attempt; a failed attempt does. Keep all dispositions. Rank completed feasible observations only when they match the frozen comparison key. At the cap, the first observed rank is the best *observed* candidate, not proof of an optimum. A score of zero is a valid observation.

## Plan-to-result receipt

The additional checks live in `scripts/check-synthetic-experiment-receipts.mjs`. Pass `reconcileResults` three arrays: `plan`, `runs`, and draft `claims`. Use a common test ID for each plan/run pair. Record the metric, exclusion IDs, fitted terms, covariates, allowed seed strings, and plan locator. A completed run records its actual fields, integer seed, output locator, value and outcome; include an amendment locator if there is one. Give the label reference a kind (`direct` or `proxy`) and locator. Record an independent check's status and locator when performed; do not mark a missing check as passed. Claim rows point to the test ID and exact output, metric, value and outcome.

Review the whole receipt, not just the claims. A completed null at zero, an unrun plan, a failed run, and a positive unplanned result are different rows. Check the planned and actual comparison fields and follow the blocker locators. A value can remain useful descriptively without supporting confirmation. `confirmed-in-fixture` means only that the structured claim matches a completed, unchanged planned row with direct labels and a passing independent check in the supplied records.

## Frame completeness and drift

`checkToyFrames` consumes a prewritten, nonreactive toy trajectory: zero-based frame indices with inert numeric energy values, expected frame count, and declared integrator label, seed, timestep and absolute drift tolerance. The digest covers the ordered `[index, energy]` pairs actually received. The checker lists absent indices and calculates the largest absolute difference from frame zero among captured frames. A known breach rejects the receipt even if other frames are missing. Without frame zero, drift is unknown. Missing frames prevent acceptance even if observed drift is within tolerance; a complete unchanged sequence can verify zero drift in the fixture.

## Deviation impact and iteration

`deviationRegister` retains clerical and assignment rows, including the source locator, reason, owner, next action and affected analysis IDs. An unresolved row blocks its affected IDs. A resolution record names the same owner, a decision (`no-impact` or `resolved-impact`) and a locator. A separate unresolved row can still block the same analysis.

`iterationReceipt` distinguishes a valid held-out null from a technical failure. A defect is reproducible in the fixture only when a distinct recorded observation matches the comparison and failure signature. An architecture change stays pending until the reviewed design amendment, scope decision and planned ablation (with checks) all point to the same revision, and the ablation refers to the held-out comparison. Even then the receipt only marks the record ready for owner review; it does not authorize a change.
