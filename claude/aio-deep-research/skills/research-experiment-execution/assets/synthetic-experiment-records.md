# Inspect synthetic experiment records

From the checkout root, run the focused fixtures with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-training-health-and-run-registry-review.test.mjs
```

The bundled `../scripts/check-training-health-and-run-registry-review.mjs` exports functions that only inspect supplied records. Fixture references such as `fixture:rc-reading` identify test data, not live artifacts. No function runs a circuit, reads a live log, stops a run, writes a registry, or authorizes a promotion.

## Fragment F-620909f71b24b25f

**Instrument receipt.** `rcReceipt(plan, capture)` compares a held fictional RC reading against `expected` using inclusive absolute `tolerance`. Pin `netlistVersion` and `modelVersion` in the plan and in each measured capture. With an expected value of 8 and tolerance of 1, a reading of 10 fails with error 2, while 9 passes. A capture marked `model-absent` skips with no reading or error; the receipt carries the *requested* versions, not proof of a loaded model. `unknown` is separate from absence. A recorded zero is numeric data, not a missing reading. This verifies receipt logic, not circuit extraction, a netlist generator, or native simulation.

**Training health.** `trainingHealth(plan, capture)` uses fixed `start`, `interval`, and `polls`, with a trailing `window` of transitions and a minimum per-transition loss `rise`. Supply `state`, evidence `ref`, and for readable or truncated captures, `rows` of `{ at, step, loss, ref }`. Use finite numbers or the explicit nonfinite tokens `NaN`, `Infinity`, and `-Infinity`. The receipt preserves the observed rows or missing times and has `action: 'none'`.

- A recovered plateau recommends continue. A persistent flat loss with advancing steps recommends review; unchanged step over the trailing window is stalled. An unreadable log is unavailable, not stalled.
- A sustained rise across the trailing window recommends human stop review. A single rise followed immediately by recovery to the preceding loss or lower is an isolated spike (watch), not a stop recommendation.
- An explicit nonfinite sample is a hard failure even if slots are missing. Otherwise, missing slots mean unknown and a capture marked truncated means insufficient telemetry. An absent sample is not a zero.

## Fragment F-995be37e2deb1bf8

**Training health.** The same checker records the exact offending nonfinite sample, the three samples around a confirmed isolated spike, and the received rows and missing times of a truncated capture. The fixtures exercise these separately from the four-way spike, divergence, nonfinite, and missing-telemetry check.

**Local registry.** `appendAttempt(attempts, attempt)` returns a fresh bounded snapshot and rejects duplicate attempt IDs; the caller owns persistence. `registryReview(capture, { metric, revision, split, runId })` reads a schema-version-1 capture with `attempts`, `histories`, `evaluations`, `comparisons`, `trials`, and `events` arrays (unused arrays can be empty). Attempt rows extend the existing local registry's run records with `metric`, `revision`, and `split` pins. Filter attempts by all three pins, including failed attempts. Select a series and linked diagnostics by exact run ID, never by prefix or label. An orphan diagnostic is listed separately; an unknown run ID is absent rather than a found run with empty history. A retained zero sample is distinct from both.

Trial rows bind each unique `id` to `runId`, `sweepId`, `label`, and a finite `proxy`. Group by `sweepId`, even if display labels collide. The proxy never sets promotion. Diagnostic rows have `id`, `runId`, `code`, and `ref`.

The existing local registry replay supplies training-run digests, evaluation lineage, history digests, and split/metric/axis comparison checks. This wrapper adds an exact metric-revision comparison gate. Two evaluations can resolve to the same training-run digest; an unrecognized model digest stays unresolved. Equal steps do not make different splits comparable. These results describe the supplied records, not independent verification of their provenance.
