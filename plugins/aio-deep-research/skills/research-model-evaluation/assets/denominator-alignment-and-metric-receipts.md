# Offline evaluation receipts

From the checkout root, run the shared acceptance fixture:

```sh
node --test test/research-model-evaluation/scripts/check-denominator-alignment-and-metric-receipts.test.mjs
```

The fixture uses frozen, invented records. It exercises comparison and receipt logic, not model, tokenizer, checkpoint, annotation, clinical, chemistry, or service performance. It does not run a model, contact a service, change a deployment, retrain, or roll back. The fixture prints a receipt and SHA-256 of its compact UTF-8 JSON for each accepted comparison. Rejected inputs are asserted separately; they do not produce accepted receipts.

## Compare without changing denominators

- **Baseline shift.** Compare observed windows in schedule order, using the same queries, relevance IDs, and rank cutoff. Count distinct canonical hits against the original relevant IDs within each subgroup. A duplicate record still occupies a rank slot but cannot earn a second hit. Record release, corpus, and index lineage alongside corpus growth, duplicate count, and extra query count. Do not use extra queries to change the comparable denominator. The later toy window is cheaper yet breaches the special subgroup's recall floor; the missing window is a separate monitoring gap, not zero recall. Escalate for manual re-evaluation and review of the earlier service revision as a rollback candidate, without taking either action. The replay compares windows; it does not establish the cause of the shift.
- **Scenario guardrail.** Use equal weights on the same bounded scale for all three members. Preserve the increased mean and report the member below its frozen floor; an improving mean does not clear the member-level gate.
- **Family-disjoint regression.** Use fictional sample families and abstract solubility-like outcomes, not real compounds or structures. Reject shared family IDs before scoring. Keep exact row-to-family split membership, hash that record, and report held-out MAE for both supplied predictions and the training-only mean. Do not refit on either holdout family.

## Keep alignment and uncertainty visible

- **Batch receipt.** Match the pinned tokenizer revision to the revision required by the pinned model record. For the supplied dummy outputs, preserve ordered row IDs, shape, original token counts, and counts kept and truncated for each row. This checks a batch receipt; no actual tokenization or inference is implied.
- **Embedding receipt.** Use generic sample rows and a dummy vocabulary and checkpoint. Check exact row order, uniqueness, finite output dimensions, and matching digests. Retain the ambiguous label as unverified; the receipt establishes no annotation performance.
- **Applicability.** Pin the descriptor revision and the inclusive range independently of model provenance. Record an out-of-range toy prediction as extrapolative and a different, in-range prediction without a model revision as unverified. Neither receives a validation label.
- **Structured prediction.** Align token IDs, require one root and reject cycles or unknown heads before scoring. Exclude flagged punctuation only from scoring, not from tree validation. The acyclic fixture preserves both heads in scope but mislabels one attachment, yielding UAS 1 and LAS 0.5.

## Pin metric conventions

- **Binary scores.** Reject duplicate row IDs. Include tied scores together at each threshold and compute area by trapezoids over the resulting false-positive and true-positive rates. Compare with independent positive–negative pair counting, awarding half credit for ties. This fixture yields AUC 0.875 by both routes.
- **Hierarchical masks.** Reject split overlap, wrong geometry, and child pixels outside their parent under the pinned label map. For this one-instance-per-class panoptic fixture, require IoU strictly above 0.5 for a match, omit jointly empty classes, and weight the remaining classes equally. The fixture yields 5/9. This is not a general multi-instance benchmark implementation.
- **Synthetic volumes.** Reject group overlap and shifted label coordinates before computing Dice. Report rank discrimination (AUC 1) separately from squared probability error (Brier score 0.40905) and calibration (mean probability 0.095 versus observed rate 0.5 in the fixed bin below 0.25). None of these values is external evidence. An unchanged explanation array after the supplied dummy randomization is a failed sanity check, not evidence that the explanation is valid. Independent validation is unavailable.
