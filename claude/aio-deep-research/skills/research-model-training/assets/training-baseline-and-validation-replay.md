# Bounded model-training replay

This companion fixture uses invented tile and shape records in memory. From the checkout root, replay it with:

```sh
node --test test/research-model-training/scripts/check-training-baseline-and-validation-replay.test.mjs
```

The command is for acceptance replay; the checks below are proposed, not verified. No provider, native training framework, device switch, distributed strategy, timing measurement, external checkpoint, or third-party teacher output is involved. The fixture does not establish production behavior, authorization, or a general training advantage.

## What to inspect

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
