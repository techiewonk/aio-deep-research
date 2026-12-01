# research-model-training references

Worked examples and method guides for the research-model-training skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="model-training-lineage-and-holdout-receipts"></a>

## Training receipt checks

From the checkout root, run the shared offline fixture with `node --test test/research-model-training/scripts/check-model-training-lineage-and-holdout.test.mjs`. The checker takes fictional records in memory. It does not launch workers, train or load an external model, or measure throughput.

| Receipt | How to check it | What to keep separate |
| --- | --- | --- |
| Recovery | Check that the declared mesh uses the available slots exactly, the CPU offload estimate fits the host budget, and the parent has one compatible shard per rank including optimizer state. Compare the next update of the restored toy state against the uninterrupted path. For a full second epoch, see [Verify an epoch-boundary restart](#verify-an-epoch-boundary-restart). | Count a metric once per trial and step, retain missing ranks, and reject conflicting replays. A different interconnect is a different throughput condition even when mock rates agree. This does not demonstrate recovery across a changed mesh. |
| Fold-local tuning | [Reuse the fold-local audit](#reuse-the-fold-local-audit). | Keep final holdout scoring separate from tuning and clustering stability. |
| Prediction lineage | Keep the input, preprocessing plan, transformed features, decision rule and prediction digests. Reject old receipts when input or plan changes, and compare the clean result to a majority-label fallback. | The existing nearest-centroid example remains the local centroid baseline. Here a simpler fixture-only threshold rule isolates lineage and preprocessing changes. The group check applies to declared groups, not to undiscovered duplicates. |
| Decoder parity | Reject exact train/holdout sequence overlap. Bind the saved symbolic score table to the ordered vocabulary, split and mask. Compare the same prompt's finite scores under an explicit absolute tolerance, and replay a token sample with the same seed. | Record the mask change before comparing results. A failed comparison is not parity. Table reload is not native model conversion. |
| Preference handoff | Reject identical responses, cross-split groups and stale parent receipts. Score the same frozen held-out pairs against the unchanged baseline; ties do not count as chosen wins. Compute effective batch as per-rank batch times accumulation times rank count. | If objective and effective batch both change, do not attribute the score delta to the objective alone. Supplied scores are fixture inputs, not human preferences. |
| Post-training outcomes | Check the parent, rollout policy and finite loss before comparing outcomes. Use a formatting task in which repeating markers increases reward while the answer becomes incorrect. | Retain the supplied throughput value separately. Neither throughput nor formatting reward substitutes for task correctness. |

### Toy training continuation and receipt checks

From the checkout root, replay the shared offline fixture with `node --test test/research-model-training/scripts/check-epoch-continuation-and-run-receipts.test.mjs`. It accepts no external input, loads no external checkpoints, and does not dispatch jobs or create workers.

#### Verify an epoch-boundary restart

The fixture trains one scalar predictor for two epochs of four seeded examples. It serializes the first epoch's state in memory, then compares the restored and uninterrupted paths at the end of epoch two. The checkpoints carry the weight, momentum, completed epoch, optimizer-update counter, and random generator state. Both recovery replays use the same local shard and optimizer-state validation and momentum update.

- Report each changed condition (seed, worker count, accumulation, or trainer mode) with its saved and requested values. A change is not exact continuation, even with the same weights. Worker count and trainer mode are declared fixture conditions, not native executions.
- Refuse to compare a checkpoint with missing optimizer state, invalid counters or RNG state, or an incompatible parent. An intentionally unchecked weights-only toy restart shows why loading weights is insufficient: it restarts the counters and produces a different final weight.
- Under matching conditions, compare the weights, momentum, epoch, update count, and RNG state against the uninterrupted reference. A comparable checkpoint can still diverge.

#### Reuse the fold-local audit

Replay the matching case from the checkout root with `node --test --test-name-pattern="fold-local" test/research-model-training/scripts/check-model-training-lineage-and-holdout.test.mjs`. No new preprocessing implementation is needed.

- Freeze the development rows before tuning. Verify that every fold partitions those rows without splitting a group; reject a fold containing a final-holdout row. Check the training-only row IDs and recompute imputation, scaling, and category vocabularies from each training partition. Reject a fit that sees all records. An unseen category has code `-1` and cannot expand the fitted vocabulary.
- Choose the threshold from validation folds. Score the final holdout once for the selected plan. Report clustering stability across toy seeds separately from the supervised score: compare pairwise co-membership, not cluster names or holdout accuracy.

#### Inspect run intent without dispatch

Provide a fictional intent, observed mode, and status. A dry-run record never yields training output. A completed start can mark output usable under the fixture rules only when the observed mode matches the intent; a completed resume also needs a confirmed checkpoint whose ID and revision match the expected parent. A timeout produces no usable output, including when a checkpoint is unconfirmed or mismatched. These are classifications of supplied records, not independent evidence that a job launched, a timeout occurred, or a checkpoint exists. A usable-output label does not authorize a downstream action.

A fixture pass covers these record checks only. Native framework recovery, conversion, worker activity, timing, job observations, and scientific outcome claims need separate evidence.

<a id="training-baseline-and-validation-replay"></a>

## Bounded model-training replay

This companion fixture uses invented tile and shape records in memory. From the checkout root, replay it with:

```sh
node --test test/research-model-training/scripts/check-training-baseline-and-validation-replay.test.mjs
```

The command is for acceptance replay; the checks below are proposed, not verified. No provider, native training framework, device switch, distributed strategy, timing measurement, external checkpoint, or third-party teacher output is involved. The fixture does not establish production behavior, authorization, or a general training advantage.

### What to inspect

| Check | Evidence on replay |
| --- | --- |
| Classifier lineage | The same frozen split and plan reproduce the fit, rule, predictions, and score. A swapped split or cross-split group is rejected. Uncentering requires a new plan and receipt; the corrected prediction rows are hashed in their evaluation order. |
| Adapter comparison | A trainable frozen-base slot, wrong base revision, unequal input budget, or bad checkpoint link blocks comparison. A valid serialized delta reproduces fixed-prompt outputs. Report task accuracy and retention separately, with scalar slot updates as the toy compute unit. |
| Retrieval | Preserve authored positives and declared candidate origins. Reject contradictory hard negatives before learning a token-pair preference table. Compare both rankings over the same frozen candidate rows; lexical ranking uses exact token match. Both break ties by candidate ID. |
| Rollout and preference audit | Keep PPO and GRPO records separate and flag missing variant-specific provenance. At update 3 with lag limit 1, reject policy 1 and retain policy 2 with reward and generator revisions. Preserve reward and distinct-output rate side by side. Hold tied preferences, block a wrong parent or rollout policy before evaluation, and score formatting separately from correctness. |
| Stateful replay and checkpoint selection | A serialized mid-run weight, optimizer, scheduler, parent and condition reproduce the uninterrupted state. Reject stale gradients, lost optimizer state, or changed accumulation. The mode-sensitive unit checks evaluation and device labels; two epochs compete only on validation error. Precision and strategy are recorded labels, not native execution evidence. |
| Symptom-led triage | Bad features route to input validation. A nonfinite update, stuck learning rate, and completed flat trace remain distinct; overfit routes to a regularization comparison on validation with test data kept frozen. |
| Expert routing | Two capacity-limited experts receive eight assignments. Preserve per-expert offered and processed counts, and report three drops out of eight offered and five processed. |
| Teacher transfer | Reject an unpinned teacher or unmatched student-only control. Return student accuracy and supplied toy operation counts separately; neither is a measured latency or causal conclusion. |

The fixture reuses the existing split/fit receipt and stale-plan guard, momentum update, and formatting/correctness checker instead of adding parallel implementations. SHA-256 values are fixture lineage over deterministic JSON serialization, not signatures or a general interchange format.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Training receipt checks](#model-training-lineage-and-holdout-receipts)
- [Bounded model-training replay](#training-baseline-and-validation-replay)
- [Toy training continuation and receipt checks](#toy-training-continuation-and-receipt-checks)
