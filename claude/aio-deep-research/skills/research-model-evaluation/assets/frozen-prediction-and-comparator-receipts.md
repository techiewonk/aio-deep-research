# Frozen model-evaluation receipts

From the checkout root, replay the single shared fixture:

```sh
node --test test/research-model-evaluation/scripts/check-frozen-prediction-and-comparator-receipts.test.mjs
```

The fixture holds fictional input records, injected faults, and expected values. The checker evaluates those records in memory. The expectations below are pending replay; they are not observed results. No model fitting, provider inference, timing measurement, or human assessment is part of this check.

| Receipt | What to check |
| --- | --- |
| Activation dictionaries | Both frozen encoders apply a rectified projection, then reconstruct from the same feature vectors. Require the declared fit rows to be development-only. Held-out mean squared reconstruction error should be `0` and `5/6`; the two dictionaries should use two and one nonzero codes per held-out row, respectively. The `depth` feature has no positive code in either split, so it is dead on this fixture only. |
| Vision integrity and quality | The boxes use half-open pixel coordinates. For a horizontal flip of width `W`, the new x-interval is `[W-x1, W-x0)`. Reject the stale box and out-of-frame box, and check augmentation lineage before scoring. A correct flip can still leak across splits even after the image gets a new ID and scene. On the clean disjoint scenes, a displaced defect mask gives pixel intersection-over-union `0` despite a correct image label. |
| Survival calibration | Reuse the single-horizon survival audit for each horizon against the same fictional event ledger. Reject transposed observed risks even if the column labels did not move, and reject overlap with development IDs. Report `1−S(t)` (Kaplan–Meier), Greenwood standard error, predicted mean risk, and risk set just before each horizon. Early right censoring removes a record from later risk sets, rather than counting it as a non-event. |
| Dialogue deferral | Reject participant overlap before applying an ambiguity rubric. Score withheld conclusions and escalation to review independently. The confident assertion is a placeholder, not clinical content. Review is a scored response category, not reviewer participation or clinical readiness. |
| Image-text grounding | Check swapped caption pairs against the geometric raster. The same grammatical answer fits the template twice but is grounded only on the blue square. For retrieval, sort saved caption scores with a stable ID tie break and recompute the matching caption rank for each of the two pinned phrasings. This does not test model inference. |
| Multimodal repeats | Key each pair by raster and question, exclude cross-split duplicates, and compute repeat variation only for matching clean pairs. The two disagreeing binary answers should yield population variance `0.25`. Clinician utility remains unsupported without separate reader-study evidence. |
| Tabular trees | Treat the stump predictions and gains as saved toy records. Classification uses accuracy and regression uses MAE. Sort feature gains within each fit and split; reject imported gains with a different fit or split. Report the missing minority out-of-bag outcome as missing, not zero errors. |
| Metric incentives | Clip coverage before weighting it, and retain the weighted coverage and accuracy contributions. The padded answer improves the initial total despite lower accuracy. A lower cap or lower coverage weight reverses the gain. |
| Threshold utility | At each cutoff count selections with `risk ≥ cutoff`. Recompute `(TP − FP × cutoff/(1−cutoff))/N` using the same four fictional records for the candidate, treat-none, and treat-all. The result is hypothetical and nonclinical. |
| Seasonal forecast | Reuse the rolling-origin input-availability and seasonal-naive checks. Reject a feature released after its origin before reporting metrics. Compute inclusive interval coverage separately by horizon; the fixed baseline is the most recent matching season available at origin, with a degenerate point interval. |
| Dated returns | Reject positional matching of equal-length ledgers with a shifted date. Use the ordered date intersection for both means, and reject strategy signals unavailable before their return date. These are arithmetic checks on synthetic returns, not a performance claim. |

**Open:** The out-of-frame-box check does not resolve the precision-comparison case. There are no two precision settings observed on a matched target runtime, so no latency or detection tradeoff is reported.
