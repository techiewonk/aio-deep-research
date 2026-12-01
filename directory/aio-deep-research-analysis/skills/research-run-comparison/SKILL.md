---
name: research-run-comparison
description: Compare two already recorded experiment or training histories at one explicitly shared measurement step. Use for baseline-versus-candidate differences, misaligned run lengths, and proxy-versus-downstream metric checks; use benchmarking when the runs still need to be performed.
---

# Compare recorded runs at the same step

Pin both run identities, their shared evaluation revision, the metric definition and unit, and the step axis before comparing. Specify the step to check; do not choose a step because its result favors one run. A shorter run has missing evidence, not a worse or better score by default.

For a bounded offline comparison, run:

```sh
node scripts/compare-runs.mjs assets/recorded-runs.json
```

The input names a single versioned metric (`id`, `revision`, `role`: `proxy` or `downstream`, `unit`), the requested `step` and `axis`, and exactly two recorded runs: `baseline` and `candidate`. Each run declares its `id`, `evaluationRevision`, `metricId`, `metricRevision`, `metricRole`, `unit`, `axis`, and `points` (`step`, `value`). Keep recorded histories and the comparison together. Use nonnegative decimal integer tokens for steps and safe integers for integer-valued metrics; other finite values use binary floating-point arithmetic. Duplicate JSON keys are rejected. Do not modify the histories to force a common step.

The helper checks exact metadata and finds both values at the requested step. If either is absent or the revisions disagree, it reports `incomparable` without a delta and exits nonzero. It does not interpolate, compare the last values at unequal steps, or select a winner. On a match, the report includes both values and the signed candidate-minus-baseline delta, together with the source digest. A proxy result is labeled as such and is not downstream evidence or a promotion decision. Metadata agreement is not authentication of the original run.

For multiple metrics, compare each under its own definition. Report downstream outcomes separately from proxies and report uncertainty or repeated-run evidence before drawing a research conclusion.

For an explicitly planned single-factor comparison, add `factorPlan` with `change` (one factor name) and `controlled` (the other required names). Supply `factorDigests` on each run: an object mapping every planned name to a SHA-256 digest of the exact frozen setting. Use a consistent canonical representation across runs. The checker exits nonzero if a second factor changes, the intended one does not change, or a factor is missing or outside the plan. A comparable delta is retained for descriptive use. A pass compares declared digests only; it does not prove the manifests are complete or establish causality.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
