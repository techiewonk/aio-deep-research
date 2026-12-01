# Frozen evaluation checks on toy records

Use these fixtures to replay acceptance checks on invented inputs. They run locally with Node's standard library; they do not execute upstream code, train or run a learned model, contact a service, or provide scientific or clinical evidence. The fixture assertions define expected outcomes, not observations from a completed run.

From the checkout root:

```sh
node --test test/research-model-evaluation/frozen-reference-and-handoff-checks.test.mjs
```

## Gate the evaluation inputs

- **Image cohort (`20d36999`):** Pin size, coordinate frame and the entire affine matrix before evaluating. Reject a flipped affine, a patient appearing in two splits, and a refit request on the new-domain probe. On the clean path, score the four held-out pixels only; three match.
- **Rule bank (`0a6d5bfc`, `3b738f6a`, `5594c52a`, `93dd959a`):** Refine the threshold using development-label errors only. Reject duplicate candidate IDs, but group distinct IDs with identical thresholds into one rule without losing either candidate's lineage or evidence locators. Freeze the bank revision and held-out records separately by SHA-256 of compact UTF-8 JSON in fixture order. Bind a score receipt to both digests, reject a stale receipt, and recompute predictions keyed to held-out IDs. The canonical revised rule scores 3/3; the rival scores 2/3.
- **Composition shift (`7b98bae9`):** Normalize reordered element/count pairs by element name. Reject a target in the wrong unit before aggregating residuals; keep separate mean absolute errors for the pinned held-out family (4) and in-distribution rows (1). This is a sorted-pair fixture, not a general mineral formula parser.

## Compare with a declared reference

- **Text pairs (`24aa52b6`):** Compare side and visibility using a closed grammar. Reordering a recognized statement is a paraphrase; changing negation or side is an inconsistency. Unrecognized prose is unresolved. No clinical correctness verdict follows.
- **Prompted mask (`e45176ac`):** Seed a foreground point and an inclusive box on a top-left-origin toy image. Export the binary result with the source dimensions and frame. Check these before computing intersection over union against the supplied reference. The aligned mask has IoU 1; a one-column shift has IoU 1/3 and is a mismatch.
- **Fictional citations (`265a02d5`):** Score exact half-open citation spans and jurisdiction-scoped case IDs; leave the unscoped citation unresolved. Score a designated clause missing from the excerpt as `not present in excerpt` with no span. That is not a retrieval failure, a statement about the full contract, or legal advice.
- **Metric audit (`cf34a56a`):** Recompute both accuracy scores; reproducibility alone does not make either reference independent. Compare the supplied reference-parent record with the eligible IDs, and carry the metric and claim IDs into the finding. Here one reference reuses the predictions and counts only one of the three eligible records. The check is limited to explicit parent records, not hidden or unrecorded provenance.

## Keep evaluation outputs separate

- **Attribution sensitivity (`acbee09d`):** For a fixed two-feature equation, use `weight × (input − reference)` for each of two declared backgrounds. The second-minus-first differences are `[-4, 1]`. Flag explicit causal wording as a review cue, not as a general claim classifier.
- **Cluster stability (`32931237`):** Recompute two centroid assignments from fixed anchor resamples. The modal assignment fraction is 1 for the four anchors and 1/2 for boundary sample U. Use the same explicit sample order for the per-ID scores and both axes of the consensus matrix and text plot. Plot legend: `#` always coassigned, `.` never, `~` mixed. The numeric matrix is the exact-value companion.
- **Intervention (`1cdc0bc4`):** Substitute clean activations at one named site at a time in a handwritten arithmetic graph, starting from the same corrupted state. Use the same substitution path with the corrupted value for the no-op and compare it with the corrupted score within the declared tolerance. Report the post-substitution score and change by exact layer and site. The result describes only this graph and intervention.
- **Batch handoff (`178ad058`, `adbe30fe`):** Round-trip the raw and corrected toy layers through JSON and join rows by ID. Require exact layer content and feature order before scoring. Label error uses only rows with reference labels; a transfer without a reference label is unverified, not an error or success. Report group preservation as agreement of the fixed group labels. Keep the toy corrected-feature contrast under a separate descriptive field.
- **Blinded rating routing (`1e9eec7e`, open):** Twelve scripted task records with two synthetic rating IDs exercise the routing calculation. Compare exact agreement separately by rubric dimension; with a threshold of 3/4, only clarity routes to the arm-free adjudication payload. This fixture contains no ratings from actual blinded judges and does not establish adjudication or blinding in practice.
