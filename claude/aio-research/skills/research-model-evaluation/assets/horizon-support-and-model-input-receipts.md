# Offline model-evaluation checks

These checks consume fictional records in the checkout. They do not run a model, contact a provider, extract embeddings, analyze sequences, use real patient data, or establish scientific support. Run the shared fixture from the checkout root:

```sh
node --test test/research-model-evaluation/horizon-support-and-model-input-receipts.test.mjs
```

## Censoring and horizon support

`evaluateEventHorizons` uses the local survival-risk helper (`scripts/survival-risk-ledger.mjs`), which implements the shared survival-ledger and cumulative-incidence contract. Use one explicitly declared enrollment origin and no delayed entry. Code `0` is right censoring, `1` is the event of interest, and `2` is the competing event. An invalid event code or mixed origin rejects the input. For this cumulative/dynamic ROC example, cases have a specified event at or before the horizon and controls are followed beyond it and event-free at the horizon. A competing event is neither a case nor a control in the event-of-interest ROC; it is a case in the all-event ROC. Early censors are not controls in either report.

The ROC uses inverse censoring-survival weights: estimate censoring survival `G` by reverse Kaplan–Meier, removing observed events before censors at a tied time. Use `1/G(exit−)` for cases and `1/G(horizon)` for controls. These pooled weights are an illustrative independent-censoring design, not a claim that the assumption holds in real data. The fixture withholds results if follow-up or censoring survival does not support the horizon, or if no target cases are observed. There is no extrapolation and no alternative competing-event control definition in this checker.

At day 5, the fixture has event-of-interest cases `A` and `D`, competing event `B`, early censor `C` and controls `E` and `F`. The expected AUCs are `13/18` (event of interest) and `23/28` (all events), checked against weighted pair comparisons. Day 8 has no usable follow-up. Observed cumulative incidences are `3/8` and `5/24` at day 5; their sum is `7/12`. Separate frozen forecast columns represent the two events and sum to the all-event forecast per record. They are not inferred from rank scores. The ROC uses ranks only and does not supply a probability calibration report.

## Frozen token receipts and catalog labels

- `auditTokenPair` compares the proposed tokenizer and model revision pair to a pinned local contract before processing toy text. The example trims, splits on whitespace, keeps the first three tokens, and does not pad. It records the number discarded and checks the saved outputs against row IDs, processed-input digests and the expected width. A reversed output list must still map to the right input rows. The saved values are hand-authored; no native tokenizer or inference run is evidenced.
- `auditCommunityLabels` rejects a fictional study present in both splits before scoring coverage. A label absent from the declared vocabulary is unmatched; a known label with a different declared rank is a separate error. This is a catalog record check only.
- The owner-reviewed inference replay remains open: there is no separately obtained scoped authorization or authorized replay evidence. This fixture does not invent either, attest a timeout, or infer a served revision from a requested revision.

## Held-out calibration and retrieval

- `prepareCohort` rejects a patient ID crossing the train/held-out boundary, even across different encounter IDs. In the synthetic cohort, accept only features whose occurrence and availability are no later than the prediction cutoff and whose mapping cache matches the current mapping release. Retain discarded feature IDs and reasons. `scoreHeldOutCohort` requires the corrected input digest for every held-out prediction. It excludes train rows, summarizes the two fixed probability bins `[0, 0.5)` and `[0.5, 1]`, and recalculates the Brier score. This recomputes metrics from frozen predictions; it does not refit an estimator or establish calibration on any real cohort.
- The existing clause retrieval replay (`check-subgroup-leakage-and-retrieval-evaluation-replays.mjs`) already shows a missed source separately from an unsupported answer whose correct source was retrieved. `evaluateExtraction` reuses that ranking and adds a required-field check on frozen extraction rows. The lantern's separately declared highest-relevance clause `L2` is outside the top two, while a toy tray extraction independently lacks `day`. Passing the field check does not imply grounding, and passing grounding does not imply complete retrieval.

## Precomputed vectors and neighborhood comparison

`auditEmbedding` checks numeric shape and the vector IDs against the frozen order before fitting. Extractor revision and pooling are declarations: a missing declaration is unknown, a conflicting declaration rejects the artifact, and a match is not execution evidence. Fit the coordinate means and population scales on the training IDs only; any held-out fit ID blocks the receipt.

Compare each held-out point's nearest neighbors in standardized input space to its neighbors under a one-coordinate baseline and a toy one-dimensional projection. Use squared Euclidean distance and resolve ties by ID. In this fixture the two projection settings are `x ± 0.25y` and `x ± 2y` in standardized coordinates; declared seeds `20` and `11` deterministically choose the signs. Preservation is the shared-ID count divided by `k` times the number of held-out rows; use the same measure for agreement between seeds at each setting. The fixture expects baseline preservation `4/5`, projection preservation `[4/5, 4/5]` and `[1/5, 2/5]`, and seed agreement `4/5` and `0`. These are neighborhood checks on toy points, not a nonlinear embedding benchmark or independent validation of clusters.
