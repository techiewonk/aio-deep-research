# Offline model-evaluation checks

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
