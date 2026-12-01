# Design checks for statistical fixtures

Use these examples to check that identifiers, design constraints, and numerical results survive into a table or plot. All records are fictional classroom, administrative, or mathematical examples. They check local arithmetic and rejection rules; they do not establish scientific support, software parity, or validity for a real study.

From the checkout root, print the fixture outputs or replay the assertions:

```sh
node skills/research-statistical-analysis/scripts/check-ordination-and-design-based-estimate-replays.mjs
node --test test/research-statistical-analysis/ordination-risk-sets-and-design-based-estimates.test.mjs
```

## Distances and repeated inventory snapshots

See [Paired inventory snapshots](ordination-and-distance-lineage.md#paired-inventory-snapshots).

## Estimates, intervals, and result tables

See [Binary zero-cell forest](study-effect-ledger-and-meta-analysis-exports.md#binary-zero-cell-forest).

## Spatial comparison and participant folds

- **Service districts:** On a cycle of six unit-weight cells, enumerate every unlabeled partition into two connected districts of three cells. Reject a disconnected proposal before ranking. With boundary weights `1` through `6` around the cycle, admissible scores are `5, 7, 9` and reference `{0,1,5}` ranks second (lowest boundary sum first, with ties sharing rank). Swapping district names does not change the result. The rank is conditional on the graph, constraints and declared score, not a fairness judgment.
- **Tutoring:** See [Participant held-out predictions](participant-fold-and-subgroup-support.md#participant-held-out-predictions).
- **Panel:** See [Check the panel key and uncertainty](survival-grouped-and-panel-replays.md#check-the-panel-key-and-uncertainty).

## Weighted means and interactions

See [Taylor with-replacement variance](survey-design-and-response-audits.md#taylor-with-replacement-variance).

## Topological stability

Record seed, jitter, perturbation, distance, filtration, field and threshold. The two eight-point clouds are a noisy unit ring and a scatter with a small planted nuisance loop. Compare their Euclidean Vietoris–Rips degree-one intervals before and after the seeded coordinate perturbation. The ring clears lifetime `0.5` in both runs; the small loop is detected but below threshold. The threshold and perturbation belong to this fixture, not a significance test.

Separately build the Mapper nerve graph using the x coordinate, `25%` interval overlap and single-link distance cutoff `0.85`. With two intervals the ring fixture has two nodes and one shared-membership edge; with three it has four nodes and no edges. Inspect node memberships before interpreting a change: Mapper cover sensitivity does not negate or confirm the separate persistence calculation.

## Existing event-ledger coverage and remaining gap

Run `node skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs` for the event-ledger receipts. See [Descriptive hazards not Cox diagnostics](survival-risk-sets.md#descriptive-hazards-not-cox-diagnostics).
