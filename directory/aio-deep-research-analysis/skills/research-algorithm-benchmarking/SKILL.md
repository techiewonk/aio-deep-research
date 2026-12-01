---
name: research-algorithm-benchmarking
description: Benchmark algorithms against a fixed comparison. Return a traceable artifact, not a completion claim without evidence.
---

# Benchmark algorithms against a fixed comparison

## Required inputs

Frozen implementations, input workloads, metrics, hardware or runtime and budget. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Check correctness before performance.
2. freeze baselines, seeds and measurement rules.
3. retain failure and variance.
4. report time, memory and quality with exact conditions.

Before attributing a difference to one factor, compare the two exact condition manifests field by field. Name the intended change and verify that the recorded workload, split, preprocessing, evaluator, and other controlled factors remain the same. If a field is missing or another material factor changed, report the delta descriptively and withhold single-factor attribution. A successful run or compatible metric does not establish that only one factor changed.

Use the [published benchmark comparability replay](references.md#published-benchmark-comparability) to retain exact source locators and test whether scores are comparable after a version, split, or target-label-access change.

Use the [completed-work timing replay](references.md#completed-work-performance-evidence) to compare cold and warm runs at the same completion boundary. Enqueue time alone cannot establish speedup.

## Handoff

Benchmark records and comparison table. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

All compared runs use compatible conditions, or substitutions are explicit and not pooled. If the check fails, return to the stage that owns the source artifact and keep the finding open.

If runs are already recorded and the immediate question is a baseline-versus-candidate value at one shared step, use `research-run-comparison` when available. That check does not replace a benchmark design, repeated runs or uncertainty analysis.

## Additional held-record replays

- [held digraph benchmark](references.md#held-digraph-benchmark)

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
