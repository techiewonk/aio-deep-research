# Structural analogy transfer record

Use this synthetic R12 exercise to check whether a proposed mapping preserves the source relations and constraints in a named target regime. A match gives you a candidate for a fit test, not evidence that the mechanism works in the target. Check each regime separately rather than pooling compatible and incompatible conditions.

## Record both spaces before comparing them

For each space, list `roles`, `goals`, `constraints`, `dynamics`, `projectionCandidates`, `relations`, and `omittedFeatures`. Keep the source and target inventories separate so someone can reconstruct either without looking at the correspondence. A relation is a directed `{ from, to, kind, invariant }` record; `constraints` maps keys to exact string values. List required source relations and constraints, not incidental similarities. Use `omittedFeatures` to say what the abstraction intentionally leaves out (for example, token color).

In a version 1 input, supply `regime`, `source`, `target`, and a `correspondence` from source roles to target roles. Add `alternatives` as an array of other candidate correspondences if there are plausible alternatives. The checker compares only the candidates supplied. It keeps both the required and expected target relations and any forward or reversed target matches, even for rejected candidates. `structure` is the selected candidate if exactly one is compatible, or the primary candidate for inspection otherwise. `selection` distinguishes selection, ambiguity, and no compatible candidate.

Add `requirements` for capabilities, such as paired calibration records, and a target `capabilities` map of booleans. An absent key stays open; `false` documents unavailability. For relation absence, set `target.relationInventoryComplete: true` only when the synthetic target inventory is complete for the named regime. Otherwise an unlisted interface stays open. For a source `sampling: independent-draws` requirement, optional target `draws` rows (`id`, `origin`) expose reused underlying draws in the toy record. Repeated origins block unadjusted transfer; distinct origins and equal values do not establish independence. This is not a general correlation estimator.

## Keep the prediction separate from the result

Write `mechanismLimits` to delimit where the rule is expected to apply. A `contrast` records `condition`, `observable`, `transferPrediction`, `rivalPrediction`, and `invalidatingOutcome`. In this two-outcome toy format, the latter matches the rival prediction and differs from the transfer prediction. For example, for a token handoff, keep arrivals fixed and compare the predicted handoff round when the desk closes early: arrival round versus next round. A next-round result would count against extending the same-round rule to that regime. Record a `competingAnalogue` and `nextFitTest` when helpful (for example, compare a calibration-free rank method against a synthetic reference table). Neither field triggers outreach or execution.

`functionalTransfer` is `blocked` if all supplied mappings have a known incompatibility or a required capability is unavailable; it is `open` if the mapping is unresolved or a needed declaration is missing. A unique compatible mapping with all declared requirements available is still `unverified`. Missing proposals stay null, proposed tests stay `unperformed`, and observations stay `open`. The record does not establish causality, evidence in humans, clinical validity, authorization, or tool execution.

## Replay the examples

From the repository root:

```sh
node --test test/research-theory-mapping/scripts/check-structural-analogy-transfer.test.mjs
```

The suite supplies the version 1 toy records to `assessTransfer` in `scripts/check-structural-analogy-transfer.mjs`. It checks the original cases (regime, timing, capacity, calibration, sampling, alternative mappings, missing interface, and explicit omissions) separately from each unit's shared direction-reversal check.
