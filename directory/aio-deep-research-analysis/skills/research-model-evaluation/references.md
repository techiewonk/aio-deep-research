# research-model-evaluation references

Worked examples and method guides for the research-model-evaluation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="attribution-and-time-anchored-evaluation"></a>

## Synthetic evaluation contracts

From the checkout root, run `node --test test/research-model-evaluation/scripts/check-attribution-and-time-anchored-evaluation.test.mjs`. The fixture uses fictional records and supplied toy predictions. It does not fit or run a model, validate a real cohort, or establish scientific support.

### Attribution provenance

Use `attributionAudit` for the toy linear logit `intercept + weights · features`. Bind each audit to its masker, output scale, and SHA-256 of the ordered background rows serialized as JSON. For the mean-reference masker, the background mean determines the contributions; the recorded reference determines the baseline. Require the reference to match the background mean and the baseline plus contributions to match each declared logit within `1e-9`. Report mean absolute contributions separately for each background. The fixture reverses the feature ranking by changing the background; the rankings do not imply causality.

### Temporal evaluation

Use `forecastAudit` with a fixed set of `(seriesId, origin, horizon)` keys and exact target timestamps. Check units and reject duplicate, missing, and off-plan predictions. Preprocessing fit records must end by the origin. Observed inputs must have occurred and become available by that origin; a scheduled field can refer to a future time only if explicitly allowlisted and already available. Exclude only outcomes recorded as missing (`null`), and apply the same scorable keys to all arms.

Both forecast quantile bounds must be finite and ordered. Report pooled and category-balanced MAE separately, inclusive interval coverage, empirical CRPS from the supplied samples, and MASE using the mean absolute seasonal-lag difference through the origin. If that scale is zero or unavailable, report unavailable MASE rather than substituting another scale. Compare with training-only persistence, the most recent observation of the target's seasonal phase, and empirical climatology. The toy climatology uses its training mean for the point and its training range for the interval; this is not a nominal-coverage claim. Audit only the supplied lineage fields; do not treat them as proof that preprocessing ran.

For a separate whole-group choice holdout, use `choiceAudit`. Reject trial records that expose events after the cutoff, use labels or predictions outside the offered set, or change predictions when replayed on the visible prefix alone. Provide both replay results from the same scoring rule; the checker compares them but does not call a predictor. Report per-group numerator and denominator as well as the pooled micro accuracy under `choice-exact-v1`. The fixture uses fictional groups, not observations of real people.

### Censored horizon and figure handoff

Use `survivalAudit` to bind the risk rows and figure metadata to one horizon, cohort, model, and run. Check that external-validation IDs do not occur among development IDs. Compare mean predicted risk with the cohort-level Kaplan–Meier estimate of event risk at the declared horizon. Report the Greenwood standard error of the observed risk, not uncertainty of the prediction scores, and count those at risk immediately before the horizon (including records ending at that time). The checker rejects a horizon beyond the cohort's follow-up support unless estimated survival has already fallen to zero. The Greenwood error is unavailable when a risk set is exhausted by events. The fixture checks a metadata handoff; it neither renders nor approves a figure.

<a id="benchmark-exposure-and-staged-validation-receipts"></a>

## Local model-evaluation receipts

From the repository root, run the shared fixture with Node.js. It uses only fictional classroom, library, and administrative records.

```sh
node --test test/research-model-evaluation/scripts/check-benchmark-exposure-and-staged-validation-receipts.test.mjs
```

| Receipt | What the fixture checks |
| --- | --- |
| Benchmark exposure | Compare normalized exact matches and token Jaccard overlaps of at least `0.6` against toy training and release snapshots. Preserve candidate source, similarity, and review disposition. A confirmed match establishes fixture exposure; `clean` requires both snapshots checked and no unresolved candidate. Report exposed, clean, and unknown accuracy separately with their denominators. Here the three scores are `1`, `0.5`, and `0`. |
| Segmentation | Reuse the local geometry, hierarchy, split, and matching checks for each subject. Reject an axis transpose, unknown class key, nonbinary entry, child outside its parent, and development overlap. Dice omits jointly empty class masks and scores one-sided empty masks zero; average classes within each scored subject, then subjects equally. The pinned aggregate is `5/12`. The existing strict `IoU > 0.5` matching score is separate from Dice. |
| Spatial handoff | Keep display-slide region coordinates with both predicted counts and the independent count. Carry the toy model and license revisions in the manifest and on the predictions only. Keep the declared label for audit, but identify model-origin values as predicted and flag contradictory labels. |
| Staged validation | Record development and disjoint discrimination evidence for a fictional room queue. Identify external calibration as missing, specify the next evidence step, and withhold validated use. Cohort IDs detect explicit overlap; they do not establish independence outside the supplied ledger. |
| Tabular diagnostics | Reuse the local tree receipt for held-out classification accuracy, regression MAE, gain ranks, lineage checks, and minority OOB counts. The toy stumps use fixed splits with fitted leaves. Verify the supplied plotted-rank data against the same-fit table. Report minority and majority denominators at each frozen tree count; report `null` rather than zero when no errors can be estimated. Gain is not causal evidence, especially with correlated inputs. |
| Two-stage moderation | Score prompt and output labels separately on redacted placeholders. Report observed and eligible denominators, and retain `unavailable` for an absent screen instead of assigning `clear`. |

These receipts do not inspect real training data, run a spatial predictor, verify a license, validate a live model, render a chart, train a production forest, run a moderation service, or establish human review or operational approval.

<a id="denominator-alignment-and-metric-receipts"></a>

## Offline evaluation receipts

From the checkout root, run the shared acceptance fixture:

```sh
node --test test/research-model-evaluation/scripts/check-denominator-alignment-and-metric-receipts.test.mjs
```

The fixture uses frozen, invented records. It exercises comparison and receipt logic, not model, tokenizer, checkpoint, annotation, clinical, chemistry, or service performance. It does not run a model, contact a service, change a deployment, retrain, or roll back. The fixture prints a receipt and SHA-256 of its compact UTF-8 JSON for each accepted comparison. Rejected inputs are asserted separately; they do not produce accepted receipts.

### Compare without changing denominators

- **Baseline shift.** Compare observed windows in schedule order, using the same queries, relevance IDs, and rank cutoff. Count distinct canonical hits against the original relevant IDs within each subgroup. A duplicate record still occupies a rank slot but cannot earn a second hit. Record release, corpus, and index lineage alongside corpus growth, duplicate count, and extra query count. Do not use extra queries to change the comparable denominator. The later toy window is cheaper yet breaches the special subgroup's recall floor; the missing window is a separate monitoring gap, not zero recall. Escalate for manual re-evaluation and review of the earlier service revision as a rollback candidate, without taking either action. The replay compares windows; it does not establish the cause of the shift.
- **Scenario guardrail.** Use equal weights on the same bounded scale for all three members. Preserve the increased mean and report the member below its frozen floor; an improving mean does not clear the member-level gate.
- **Family-disjoint regression.** Use fictional sample families and abstract solubility-like outcomes, not real compounds or structures. Reject shared family IDs before scoring. Keep exact row-to-family split membership, hash that record, and report held-out MAE for both supplied predictions and the training-only mean. Do not refit on either holdout family.

### Keep alignment and uncertainty visible

- **Batch receipt.** Match the pinned tokenizer revision to the revision required by the pinned model record. For the supplied dummy outputs, preserve ordered row IDs, shape, original token counts, and counts kept and truncated for each row. This checks a batch receipt; no actual tokenization or inference is implied.
- **Embedding receipt.** Use generic sample rows and a dummy vocabulary and checkpoint. Check exact row order, uniqueness, finite output dimensions, and matching digests. Retain the ambiguous label as unverified; the receipt establishes no annotation performance.
- **Applicability.** Pin the descriptor revision and the inclusive range independently of model provenance. Record an out-of-range toy prediction as extrapolative and a different, in-range prediction without a model revision as unverified. Neither receives a validation label.
- **Structured prediction.** Align token IDs, require one root and reject cycles or unknown heads before scoring. Exclude flagged punctuation only from scoring, not from tree validation. The acyclic fixture preserves both heads in scope but mislabels one attachment, yielding UAS 1 and LAS 0.5.

### Pin metric conventions

- **Binary scores.** Reject duplicate row IDs. Include tied scores together at each threshold and compute area by trapezoids over the resulting false-positive and true-positive rates. Compare with independent positive–negative pair counting, awarding half credit for ties. This fixture yields AUC 0.875 by both routes.
- **Hierarchical masks.** Reject split overlap, wrong geometry, and child pixels outside their parent under the pinned label map. For this one-instance-per-class panoptic fixture, require IoU strictly above 0.5 for a match, omit jointly empty classes, and weight the remaining classes equally. The fixture yields 5/9. This is not a general multi-instance benchmark implementation.
- **Synthetic volumes.** Reject group overlap and shifted label coordinates before computing Dice. Report rank discrimination (AUC 1) separately from squared probability error (Brier score 0.40905) and calibration (mean probability 0.095 versus observed rate 0.5 in the fixed bin below 0.25). None of these values is external evidence. An unchanged explanation array after the supplied dummy randomization is a failed sanity check, not evidence that the explanation is valid. Independent validation is unavailable.

<a id="frozen-output-comparability-and-claim-checks"></a>

## Offline model-evaluation checks

Use the checkout fixture to test how evaluation reports handle missing inputs, mismatched revisions, and unsupported claims. All records are invented. This is a replay of supplied inputs, not a model run, a human-rater study, an external validation, or evidence of scientific support.

From the checkout root:

```sh
node --test test/research-model-evaluation/scripts/check-frozen-output-comparability-and-claim-checks.test.mjs
```

| Check | How to read the result |
| --- | --- |
| Applicability | Compare required score components against the external schema without substituting a missing component. Keep the exploratory milestone. A complete schema still does not establish independent validation. |
| OCR | Compute Levenshtein distance over Unicode code points. Divide the sum of edit counts by the total reference length, not by the number of pages; a zero denominator yields no rate. Three pages give raw `4/17` and corrected `1/17`. A rejected proposal leaves the raw transcription unchanged. |
| Figure retrieval | Pin the toy image, model, and processor revisions; replay stored scores in descending order with candidate ID as the tie-breaker. Target ranks are 1 and 2. Inspect the unsupported color claim separately: retrieval rank is not caption support. |
| Trace linkage | Project only allowlisted fields from synthetic records. Drop the fake secret in payload fields, keep the valid failing span, and report correlation and example-revision gaps. The projection is not a general secret scanner; only use it on controlled toy IDs and payloads. |
| Trace claims | Record the supplied edit receipt separately from a claimed pass. A matching invocation and result must identify the same artifact digest; missing or stale receipts leave the pass unverified. A proposed cause remains an inference. |
| Generative comparison | Freeze task, split, exact prompt, prompt and rubric revisions, and decoding settings before comparing records. Keep token overlap separate from labeled facts: the fluent contradiction overlaps the reference but reverses its color. Keep calibration apart from held-out judgments and preserve both sides of a dispute. The judgments are seeded annotations, not observations of raters. |
| Longitudinal endpoint | Reject a repeated subject before scoring. At the toy horizon, keep a competing event distinct but treat it as a known control for this binary endpoint. Withhold ROC/AUC when any endpoint is unknown due to early censoring. The supported toy AUC is `0.625`, with ties handled at one threshold; no probability calibration or general survival estimator is provided. |
| Repeated answers | Score against each window's reference and retain unsupported extra claims separately. Of three comparable answers, two omit a required caveat and one reverses direction. A fourth uses a changed prompt and does not enter the denominator. No causal attribution follows. |
| Frozen artifacts | Hash the exact reference and low-bit buffers and compare supplied predictions on identical case IDs. Report exact stored payload sizes (4 and 1 bytes) separately from runtime memory, which was not measured. An unavailable backend has neither measured runtime memory nor a quality score. |

These checks supplement the existing frozen retrieval and subgroup replays. Do not use their outputs as authorization, as a deployment decision, or as evidence that a real tool, model, human, or backend ran.

<a id="frozen-prediction-and-comparator-receipts"></a>

## Frozen model-evaluation receipts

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

<a id="frozen-reference-and-handoff-checks"></a>

## Frozen evaluation checks on toy records

Use these fixtures to replay acceptance checks on invented inputs. They run locally with Node's standard library; they do not execute upstream code, train or run a learned model, contact a service, or provide scientific or clinical evidence. The fixture assertions define expected outcomes, not observations from a completed run.

From the checkout root:

```sh
node --test test/research-model-evaluation/frozen-reference-and-handoff-checks.test.mjs
```

### Gate the evaluation inputs

- **Image cohort (`20d36999`):** Pin size, coordinate frame and the entire affine matrix before evaluating. Reject a flipped affine, a patient appearing in two splits, and a refit request on the new-domain probe. On the clean path, score the four held-out pixels only; three match.
- **Rule bank (`0a6d5bfc`, `3b738f6a`, `5594c52a`, `93dd959a`):** Refine the threshold using development-label errors only. Reject duplicate candidate IDs, but group distinct IDs with identical thresholds into one rule without losing either candidate's lineage or evidence locators. Freeze the bank revision and held-out records separately by SHA-256 of compact UTF-8 JSON in fixture order. Bind a score receipt to both digests, reject a stale receipt, and recompute predictions keyed to held-out IDs. The canonical revised rule scores 3/3; the rival scores 2/3.
- **Composition shift (`7b98bae9`):** Normalize reordered element/count pairs by element name. Reject a target in the wrong unit before aggregating residuals; keep separate mean absolute errors for the pinned held-out family (4) and in-distribution rows (1). This is a sorted-pair fixture, not a general mineral formula parser.

### Compare with a declared reference

- **Text pairs (`24aa52b6`):** Compare side and visibility using a closed grammar. Reordering a recognized statement is a paraphrase; changing negation or side is an inconsistency. Unrecognized prose is unresolved. No clinical correctness verdict follows.
- **Prompted mask (`e45176ac`):** Seed a foreground point and an inclusive box on a top-left-origin toy image. Export the binary result with the source dimensions and frame. Check these before computing intersection over union against the supplied reference. The aligned mask has IoU 1; a one-column shift has IoU 1/3 and is a mismatch.
- **Fictional citations (`265a02d5`):** Score exact half-open citation spans and jurisdiction-scoped case IDs; leave the unscoped citation unresolved. Score a designated clause missing from the excerpt as `not present in excerpt` with no span. That is not a retrieval failure, a statement about the full contract, or legal advice.
- **Metric audit (`cf34a56a`):** Recompute both accuracy scores; reproducibility alone does not make either reference independent. Compare the supplied reference-parent record with the eligible IDs, and carry the metric and claim IDs into the finding. Here one reference reuses the predictions and counts only one of the three eligible records. The check is limited to explicit parent records, not hidden or unrecorded provenance.

### Keep evaluation outputs separate

- **Attribution sensitivity (`acbee09d`):** For a fixed two-feature equation, use `weight × (input − reference)` for each of two declared backgrounds. The second-minus-first differences are `[-4, 1]`. Flag explicit causal wording as a review cue, not as a general claim classifier.
- **Cluster stability (`32931237`):** Recompute two centroid assignments from fixed anchor resamples. The modal assignment fraction is 1 for the four anchors and 1/2 for boundary sample U. Use the same explicit sample order for the per-ID scores and both axes of the consensus matrix and text plot. Plot legend: `#` always coassigned, `.` never, `~` mixed. The numeric matrix is the exact-value companion.
- **Intervention (`1cdc0bc4`):** Substitute clean activations at one named site at a time in a handwritten arithmetic graph, starting from the same corrupted state. Use the same substitution path with the corrupted value for the no-op and compare it with the corrupted score within the declared tolerance. Report the post-substitution score and change by exact layer and site. The result describes only this graph and intervention.
- **Batch handoff (`178ad058`, `adbe30fe`):** Round-trip the raw and corrected toy layers through JSON and join rows by ID. Require exact layer content and feature order before scoring. Label error uses only rows with reference labels; a transfer without a reference label is unverified, not an error or success. Report group preservation as agreement of the fixed group labels. Keep the toy corrected-feature contrast under a separate descriptive field.
- **Blinded rating routing (`1e9eec7e`, open):** Twelve scripted task records with two synthetic rating IDs exercise the routing calculation. Compare exact agreement separately by rubric dimension; with a threshold of 3/4, only clarity routes to the arm-free adjudication payload. This fixture contains no ratings from actual blinded judges and does not establish adjudication or blinding in practice.

<a id="frozen-retrieval-ranking-replay"></a>

## Frozen retrieval ranking replay

Compare two saved rankings over the same toy corpus and held queries. The configuration labels identify hand-authored rankings; no retriever or model generated them. The fixture says nothing about live retrieval quality or answer grounding.

From the repository root, run this offline check with Node.js:

```sh
node skills/research-model-evaluation/scripts/check-frozen-retrieval-ranking-replay.mjs
```

### Frozen inputs

The JSON block pins the corpus, query texts, complete relevance judgments, configuration IDs, ordered results, and shared cutoff together. The checker verifies SHA-256 over the block's UTF-8 contents (CRLF normalized to LF; fence lines and the newline before the closing fence excluded).

```json
{
  "id": "toy-held-rankings-v1",
  "k": 3,
  "corpus": {
    "d-oak": "Oak lamp with a dimmer",
    "d-blue": "Blue desk lamp",
    "d-green": "Green lamp with a dimmer",
    "d-tray": "Blue desk tray"
  },
  "heldQueries": {
    "q-dimmer": "Dimmable desk lamp",
    "q-tray": "Blue desk tray"
  },
  "grades": {
    "q-dimmer": {"d-oak": 3, "d-blue": 1, "d-green": 2, "d-tray": 0},
    "q-tray": {"d-oak": 0, "d-blue": 0, "d-green": 0, "d-tray": 3}
  },
  "rankings": {
    "toy-baseline-v1": {
      "q-dimmer": ["d-oak", "d-green", "d-blue"],
      "q-tray": ["d-tray", "d-blue", "d-oak"]
    },
    "toy-candidate-v1": {
      "q-dimmer": ["d-blue", "d-oak", "d-tray"],
      "q-tray": ["d-tray", "d-blue", "d-oak"]
    }
  }
}
```

### Read the result

- **Recall@3** counts the grade-positive IDs in the top three, divided by all grade-positive IDs for the query in the frozen corpus.
- **nDCG@3** sums `(2^grade - 1) / log2(rank + 1)` at one-based ranks and divides by the ideal top-three sum drawn from all judgments, including relevant IDs absent from the saved list.
- Report both scores per query. The control query `q-tray` scores `1` on both metrics for both configurations. On `q-dimmer`, the baseline scores `1` on both, and the candidate scores `2/3` Recall@3 and about `0.576667` nDCG@3.
- On `q-dimmer`, the candidate misses `d-green` (grade 2, baseline rank 2). It places lower-grade `d-blue` (grade 1) above `d-oak` (grade 3), reversing their baseline order: baseline ranks `3` and `1`, candidate ranks `1` and `2`, respectively.

For another comparison, freeze a new corpus, held queries, judgments, configuration identities, and saved ranks before scoring. Use the same cutoff on both sides. Keep unjudged items distinct from grade zero and do not interpret missing inputs as failed retrieval. This checker is pinned to the fully judged toy fixture, not a general evaluator.

<a id="grouped-selection-and-evaluation-receipts"></a>

## Offline evaluation receipts

From the checkout root, run `node --test test/research-model-evaluation/grouped-selection-and-evaluation-receipts.test.mjs`. The shared fixture uses invented inputs and exercises both rejected and corrected receipts. It does not run a provider model, access external data, or authorize any external action.

### Grouped selection and preprocessing

Pin ordered sample IDs before pairing features and outcomes. Divide by whole groups: each outer group is held out, and each inner validation group is withheld from the scaling, category encoding, supervised ranking and coefficient fit for that inner fold. Reject a fit receipt with outer-fold membership, a global scaler, group overlap, a permuted label vector or a predictor derived from the outcome. Association alone does not establish leakage. Encode unseen categories as all zeros in the categorical block and count them separately.

Record the inner Brier error curve (mean squared probability error) and select feature count and penalty from that curve only. Use lower feature count and then lower penalty to break exact ties. Refit on outer training only; tie the ranking, coefficient table and held-out predictions to the same run ID and report selection stability as the outer runs selecting each feature. Leave the held-out Brier score separate from tuning. The fixed-step logistic exercise offers an L1 fit and a ridge-only fit; ridge coefficients are nonsparse by design, and truncating the ranking is a separate operation. This is not an SVM-RFE implementation, an optimizer convergence check or external validation.

### Other receipt checks

- **Model card–datasheet pair:** a mismatched revision belongs to the card field that points at the dataset; a missing reuse term belongs to the datasheet. Block the pair until both are addressed. A complete pair is not a license or an authorization check.
- **Activation intervention:** hash the frozen toy layer and reject a stale digest; pin the same layer and token for the patch and sham. Report raw proxy and downstream values and their deltas from the common baseline. A proxy shift with no downstream shift does not establish a general mechanism.
- **Simulation-only policy scoring:** reject action-scale drift before scoring frozen moves on a three-cell grid. Report successes and trials for each task separately. There is no hardware interface or actuation.
- **Spatial holdout:** check both duplicated locations and block overlap across split sides, and require exact predictor-cell coordinates. On aligned held-out cells, report toy accuracy and identify cells whose predicted class changes under an alternate scenario. Do not extrapolate from this example.
- **Ordering sensitivity:** verify ordered layer IDs, compute orderings from two roots on an invented line, and count the pairwise reversals. Do not interpret a root-sensitive order as direction or fate.
- **Cohort prediction:** reject a stale feature-cache revision, split entity overlap and predictors unavailable at the prediction cutoff before recomputing held-out Brier error and bin summaries. The fixture uses workshop records rather than clinical data and does not establish calibration in a population.

### Open conformance check

The benchmark-specific label schema and prescribed aggregate and denominator are not pinned here. Generic multilabel F1 is not a substitute for a benchmark scorer conformance check.

<a id="holdout-consumption-and-seeded-policy-replay"></a>

## Frozen evaluation checks

Use these checks after the model-evaluation skill's split and leakage checks. The examples use invented tile records and a one-step teaching grid. They do not evaluate a real model, run an external simulator or provider, inspect any checkpoint bytes, or authorize release. From the checkout root:

```sh
node --test test/research-model-evaluation/scripts/check-holdout-consumption-and-seeded-policy-replay.test.mjs
```

### Holdout consumption

Keep a chronological log of **every attempted variant** and each frozen-holdout consultation. Record immutable split membership using stable item IDs so a new split name cannot hide overlap. In the fixture, an initial attempt is followed by one consultation and then a second, retuned attempt on a renamed split that shares an item. The retuned result is exploratory. Require a fresh split before considering a new confirmatory claim. The checker only tests disjointness from previously consulted items: verify independent split provenance, freeze the retuned variant and analysis plan, and conduct a new review before issuing a verdict. A disjoint ID list by itself is not confirmation.

### Text coding and revision reviews

- Pin the code vocabulary and per-code recall floor before scoring. Join predictions and independent reference labels by item ID, reject missing pairs, and compare assigned codes after reversing the input order. Preserve class support, correct counts, precision, recall, and the unstable item IDs. In the tile fixture, 19 of 20 first-pass codes match the fictional reference, but the one striped tile is missed and its prediction changes across orders. The fixture gate blocks release. The reference labels are **not** observations from human coders; paired human labels, agreement, and any adjudication remain open.
- Pin the principle set version and retain the principle ID on each response–critique–revision record. Compare preferences for the same pair regardless of display order. Opposite winners for the same two revisions go to unresolved human adjudication. The two fixture critiques and both preferences are prescribed toy inputs, not human judgments.

### Seeded episode and policy checks

- Pin a reset-state and episode-end oracle before replay. Key every event by evaluation seed, vector slot, and episode. Charge rewards (including the last reward) to the active episode; a following auto-reset starts a different episode and is not a transition. Keep success, failure, time-limit truncation, running, and never-started outcomes distinct. A zero return from a started episode differs from a missing return. The fixture has two reward channels, four slots per seed, seven transitions per seed, and a success denominator of ten started episodes (including the two timeouts, excluding the two never started). It compares an interleaved replay with a slot-by-slot replay, and rejects a cross-slot reset and a termination/truncation swap.
- Check evaluation seeds against training seeds and match the evaluation normalization ID to the declared checkpoint metadata. An unknown tag is unresolved; do not load or guess. A seeded replay with an overlap or mismatch may retain recorded returns for debugging but cannot be used for a comparison.
- Compare per-seed returns at equal transition counts, separately for training and held-out evaluation. On the three-cell teaching grid, run a seeded random policy, a two-value incremental estimate, and a Bernoulli policy-gradient update over five disjoint train/evaluation seed pairs. A zero-reward control shows why reaching the step budget does not demonstrate learning: both update rules leave their parameters unchanged. None of these outcomes supports a claim about real-world performance.
- Snapshotting an in-flight replay tests return and step-counter preservation across serialization. It does not establish parity between independently executed vector backends. No elapsed time or transitions per second is recorded. Keep real backend resume parity and timing-dependent acceptance open.

<a id="horizon-support-and-model-input-receipts"></a>

## Offline model-evaluation checks

These checks consume fictional records in the checkout. They do not run a model, contact a provider, extract embeddings, analyze sequences, use real patient data, or establish scientific support. Run the shared fixture from the checkout root:

```sh
node --test test/research-model-evaluation/horizon-support-and-model-input-receipts.test.mjs
```

### Censoring and horizon support

`evaluateEventHorizons` uses the local survival-risk helper (`scripts/survival-risk-ledger.mjs`), which implements the shared survival-ledger and cumulative-incidence contract. Use one explicitly declared enrollment origin and no delayed entry. Code `0` is right censoring, `1` is the event of interest, and `2` is the competing event. An invalid event code or mixed origin rejects the input. For this cumulative/dynamic ROC example, cases have a specified event at or before the horizon and controls are followed beyond it and event-free at the horizon. A competing event is neither a case nor a control in the event-of-interest ROC; it is a case in the all-event ROC. Early censors are not controls in either report.

The ROC uses inverse censoring-survival weights: estimate censoring survival `G` by reverse Kaplan–Meier, removing observed events before censors at a tied time. Use `1/G(exit−)` for cases and `1/G(horizon)` for controls. These pooled weights are an illustrative independent-censoring design, not a claim that the assumption holds in real data. The fixture withholds results if follow-up or censoring survival does not support the horizon, or if no target cases are observed. There is no extrapolation and no alternative competing-event control definition in this checker.

At day 5, the fixture has event-of-interest cases `A` and `D`, competing event `B`, early censor `C` and controls `E` and `F`. The expected AUCs are `13/18` (event of interest) and `23/28` (all events), checked against weighted pair comparisons. Day 8 has no usable follow-up. Observed cumulative incidences are `3/8` and `5/24` at day 5; their sum is `7/12`. Separate frozen forecast columns represent the two events and sum to the all-event forecast per record. They are not inferred from rank scores. The ROC uses ranks only and does not supply a probability calibration report.

### Frozen token receipts and catalog labels

- `auditTokenPair` compares the proposed tokenizer and model revision pair to a pinned local contract before processing toy text. The example trims, splits on whitespace, keeps the first three tokens, and does not pad. It records the number discarded and checks the saved outputs against row IDs, processed-input digests and the expected width. A reversed output list must still map to the right input rows. The saved values are hand-authored; no native tokenizer or inference run is evidenced.
- `auditCommunityLabels` rejects a fictional study present in both splits before scoring coverage. A label absent from the declared vocabulary is unmatched; a known label with a different declared rank is a separate error. This is a catalog record check only.
- The owner-reviewed inference replay remains open: there is no separately obtained scoped authorization or authorized replay evidence. This fixture does not invent either, attest a timeout, or infer a served revision from a requested revision.

### Held-out calibration and retrieval

- `prepareCohort` rejects a patient ID crossing the train/held-out boundary, even across different encounter IDs. In the synthetic cohort, accept only features whose occurrence and availability are no later than the prediction cutoff and whose mapping cache matches the current mapping release. Retain discarded feature IDs and reasons. `scoreHeldOutCohort` requires the corrected input digest for every held-out prediction. It excludes train rows, summarizes the two fixed probability bins `[0, 0.5)` and `[0.5, 1]`, and recalculates the Brier score. This recomputes metrics from frozen predictions; it does not refit an estimator or establish calibration on any real cohort.
- The existing clause retrieval replay (`check-subgroup-leakage-and-retrieval-evaluation-replays.mjs`) already shows a missed source separately from an unsupported answer whose correct source was retrieved. `evaluateExtraction` reuses that ranking and adds a required-field check on frozen extraction rows. The lantern's separately declared highest-relevance clause `L2` is outside the top two, while a toy tray extraction independently lacks `day`. Passing the field check does not imply grounding, and passing grounding does not imply complete retrieval.

### Precomputed vectors and neighborhood comparison

`auditEmbedding` checks numeric shape and the vector IDs against the frozen order before fitting. Extractor revision and pooling are declarations: a missing declaration is unknown, a conflicting declaration rejects the artifact, and a match is not execution evidence. Fit the coordinate means and population scales on the training IDs only; any held-out fit ID blocks the receipt.

Compare each held-out point's nearest neighbors in standardized input space to its neighbors under a one-coordinate baseline and a toy one-dimensional projection. Use squared Euclidean distance and resolve ties by ID. In this fixture the two projection settings are `x ± 0.25y` and `x ± 2y` in standardized coordinates; declared seeds `20` and `11` deterministically choose the signs. Preservation is the shared-ID count divided by `k` times the number of held-out rows; use the same measure for agreement between seeds at each setting. The fixture expects baseline preservation `4/5`, projection preservation `[4/5, 4/5]` and `[1/5, 2/5]`, and seed agreement `4/5` and `0`. These are neighborhood checks on toy points, not a nonlinear embedding benchmark or independent validation of clusters.

<a id="split-lineage-and-frozen-scoring"></a>

## Offline model-evaluation checks

Use these examples to decide which input contracts to check **before** scoring a frozen configuration. All records, policy returns, rankings and predictions are fictional. The tests do not train models, benchmark a live retriever, access patient data, or establish real-world performance. From the checkout root, run:

```sh
node --test test/research-model-evaluation/scripts/check-split-lineage-and-frozen-scoring.test.mjs
```

| Task | Freeze and check before scoring | Read the toy result |
| --- | --- | --- |
| Graph classification, node classification and undirected link prediction | Batch edges must have in-range endpoints in the same graph. Split graph tasks by whole graph ID and align labels and predictions to held IDs. For node tasks, labels stay in their role masks; only the declared transductive arm may use unlabeled held neighbors in training features. Canonicalize undirected pairs before checking held links against training adjacency. | The corrected graph prediction joins its held label. A test neighbor invalidates an inductive training feature, not the separately declared transductive one. A held link invalidates training adjacency in either direction. |
| Frozen policy replay | Pin environment and policy IDs, observation centering and episode seeds. In the toy sorter, each seed generates three digits and each correctly sorted digit earns one point. | Seeds 17 and 25 return 3 and 2; seed 51 times out without a score. A changed environment or observation center makes the replay noncomparable. |
| Grouped waveforms | Keep machine IDs disjoint. Use a frozen peak absolute amplitude threshold and score both labels separately per held machine. | Group balanced accuracies are 1 and 0.75; their unweighted macro average is 0.875. This is not the pooled item accuracy or an evaluation of an audio model. |
| Source-only and adapted arms | Keep target labels out of tuning. The adapted toy threshold shifts by the unlabeled target mean minus the source mean. Check recorded input lineage, then use the same held labels to score both arms. | Held accuracy is 0.5 for the source-only arm and 1 for the allowed toy adaptation. A recorded hidden-label read invalidates only the adapted arm. The check does not prove what an external run read. |
| Near-duplicate families and seeds | Pin a declared template-family manifest, split membership, seed IDs and held label IDs. Keep each family in one split and join each seed's predictions to the same held labels. | Seeds 11, 22 and 33 score 0.5, 1 and 0.75, with mean 0.75 and range 0.5. A separate subgroup diagnostic reuses the owner's existing `subgroupAudit`; it suppresses TPR below a prespecified positive-count floor. Family membership here is supplied, not inferred. |
| Passage retrieval and answer support | Apply a common cutoff and fixed binary judgments to two saved rankings. Independently compare the cited passage with the toy answer proposition. | Both rankers miss the closure caveat. Their recall and precision differ, but a retrieved weekday rule does not support “return every day.” An exactly supported statement may still omit the caveat. This extends the owner's frozen ranking and clause fixtures with a shared miss across two rankers; it does not repeat their rank inversion or clause tests. |
| Historical simulation and gridded forecast | Check both observation time and availability against the training cutoff. For the grid, also pin axes, coordinates, units, held time and positive latitude weights. | Future-trained inputs do not produce a score; descriptions are unperformed even when numbers are attached. Compute the toy grid loss as latitude-weighted squared error divided by the sum of cell weights, giving 2.75. The transposed axes are rejected even though the grid is square. |
| Image masks and fabricated imaging records | Keep whole scene or patient IDs disjoint. Match annotation IDs and geometry before scoring. In the imaging fixture, only the training-fitted normalizer may be applied and only within its pinned domain and range; the checker never fits a normalizer. | A misplaced mask, flipped affine, wrong label ID, duplicate scene, shared patient or out-of-domain input blocks scoring. Clean overlap (intersection over union) is 1/3 for the scene and 1/2 for the imaging tile. |

Keep real-run claims open until the actual prediction artifacts, split lineage and run evidence are available. The fixture outputs only recomputed outcomes for its toy inputs.

<a id="synthetic-model-evaluation-replays"></a>

## Synthetic model-evaluation replays

Use these offline checks to inspect denominator changes, label and feature timing, token normalization, or retrieval and answer support. The inputs are invented predictions, event logs, token probabilities, clauses, and frozen rankings. No model, tokenizer service, external benchmark, or provider runs. The packet ID `B-7eceb71ff34dd1f6` identifies the acceptance scope, not evidence for a real dataset or model.

From the checkout root:

```sh
node --test test/research-model-evaluation/scripts/check-frozen-retrieval-ranking-replay.test.mjs test/research-model-evaluation/scripts/check-subgroup-leakage-and-retrieval-evaluation-replays.test.mjs
node skills/research-model-evaluation/scripts/check-subgroup-leakage-and-retrieval-evaluation-replays.mjs
```

Pass a replay name from below to the second command to print the exact JSON as well as its digest. The SHA-256 is over the UTF-8 bytes of the compact `JSON.stringify` result, without the printed newline. Floating-point intervals and perplexities are asserted with a tolerance; the digest pins the exact output of the local run.

### Subgroups and time-anchored labels

- **`627c3082` — `replaySmallSubgroup`**: Inspect the two prespecified groups at a floor of three observed positives. A has 3 true positives out of 4 observed positives (6 records); Wilson 95% bounds are approximately 0.301–0.954. B has 1 true positive out of 1 observed positive (2 records); its true-positive rate and interval are withheld as unevaluable. The count, numerator, denominator, definition, and reason remain visible. The floor is a fixture rule, not a general sample-size recommendation. No deployment verdict is inferred. Output SHA-256: `dcd23c02816bf1541fc109a3f075364215a7ed5b947e4cd76d059f2f325701d3`.
- **`b147f222` — `replayZeroPositives`**: Compare A's 4 selected out of 6 with B's 1 out of 3: selection-rate difference is 1/3. B has no observed positives, so the A-minus-B true-positive-rate difference is undefined, not zero. These are different denominators; the selection-rate result is not an equal-opportunity or general fairness conclusion. Output SHA-256: `d9aa6353aee3fd1a3b1765200c205f46f2efaf5d862f7fac4cff2d340ad0fcb8`.
- **`420d163b` — `replayPostOutcome`**: At prediction time 5, retain L1's timely interaction, not its interaction after dropout. With horizon 10, the eligible set has one dropout, one observed non-dropout, and one censored learner. L2's follow-up ends before the horizon, so it contributes to neither observed label. Output SHA-256: `ef9a9a1234dccc9f91b6fc15efcc9daec00434773b22d4793ee5d3ce3d71a249`.
- **`81d24286` — `replayDefinitionChange`**: Feature occurrence must fall between enrollment and cutoff, be available by cutoff, and precede any recorded dropout. The post-cutoff and pre-enrollment events are rejected, as is an on-cutoff event arriving late. Narrow the earliest enrollment from time 0 to 1 and reconcile 4 records as 3 eligible + 1 excluded before, 2 eligible + 2 excluded after. L3 moves out of the eligible cohort; L2 stays censored rather than becoming an observed non-event. Output SHA-256: `edffefa053e2ebacbb7b804f1aafb789aa20320386b11ad3f67387fcb9d3eddd`.

### Release semantics, tokenization, and retrieval

- **`8596ddec` — `replayEventRelease`**: Re-evaluate the same log when `preview` stops qualifying as enrollment. Check the swapped occurrence/availability order and reject the other pre-enrollment and post-cutoff interactions. Eligibility changes from 3 to 2 with an explicit L3 exclusion; L2 stays censored. Inspect the `verification` record separately from `hypothesisRanking`: the latter orders two proposed explanations by illustrative cost to falsify, and verifies neither explanation. Output SHA-256: `a83709dc63ba164e11a7965b239c0a3a0cab2efcce713047e6fe39417b9d4b7b`.
- **`4e85635f` — `replayTokenPerplexity`**: Use identical text `abab`, identity normalization, and no boundary tokens. The pair and character segmentations have 2 and 4 scored tokens with the same product of supplied probabilities, 1/16. `exp(total natural-log loss / scored tokens)` yields 4 and 2; these are not fixed-tokenization performance results. Output SHA-256: `07752c9b15976acd410a6665edc82da57c6efa5cc1767fd45f5049e54d246eec`.
- **`5a2b59d6` — `replayClauseRetrieval`**: Check three queries at k=2. Recall is 1/2, 1, and 1, with lantern clause `L2` missing from the top two. Separately, 2 of 3 answers are supported: the mat answer quotes its labeled passage; the tray answer contradicts its cited passage despite full recall. The lantern answer has support for what it states, not completeness. Output SHA-256: `1cfae49cc847ed7caeac086b086f29d6f6e69182871857d490c7988562161c74`.
- **`5bae141e` — `replayClauseRetrieval`**: Inspect the whole-document split: all clauses of the three fictional agreements are held out from the unrelated development document. Check each query's gold clauses against its held-out document, and recompute recall from ranked and gold clause IDs without using answer judgments. The same output retains the `L2` miss and separate answer-support count; both retrieval criteria inspect the same replay bytes. Output SHA-256: `1cfae49cc847ed7caeac086b086f29d6f6e69182871857d490c7988562161c74`.

Treat these checks as synthetic demonstrations only. They neither establish real-world fairness or causal explanations nor verify semantic faithfulness beyond the exact-quote rule used here.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Synthetic model-evaluation replays](#synthetic-model-evaluation-replays)
- [Offline model-evaluation checks](#frozen-output-comparability-and-claim-checks)
- [Offline model-evaluation checks](#horizon-support-and-model-input-receipts)
- [Synthetic evaluation contracts](#attribution-and-time-anchored-evaluation)
- [Offline evaluation receipts](#grouped-selection-and-evaluation-receipts)
- [Offline model-evaluation checks](#split-lineage-and-frozen-scoring)
- [Frozen evaluation checks](#holdout-consumption-and-seeded-policy-replay)
- [Frozen evaluation checks on toy records](#frozen-reference-and-handoff-checks)
- [Offline evaluation receipts](#denominator-alignment-and-metric-receipts)
- [Frozen model-evaluation receipts](#frozen-prediction-and-comparator-receipts)
- [Local model-evaluation receipts](#benchmark-exposure-and-staged-validation-receipts)
