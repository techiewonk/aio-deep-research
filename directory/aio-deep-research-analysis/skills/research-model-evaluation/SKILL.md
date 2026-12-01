---
name: research-model-evaluation
description: Evaluate a frozen model on approved data. Return a traceable artifact, not a completion claim without evidence.
---

# Evaluate a frozen model on approved data

## Required inputs

Model revision, approved evaluation splits, metric definitions and baseline. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Check split lineage and leakage.
2. score frozen model without tuning on the held-out set.
3. record uncertainty and errors.
4. separate exploratory subgroup results.

The [frozen retrieval ranking replay](references.md#frozen-retrieval-ranking-replay) uses equal cutoffs, known relevance, and exact result IDs to distinguish a missed result from a rank inversion.

## Handoff

Evaluation report and prediction provenance. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Metrics can be recomputed from exact predictions and split records; evaluation does not authorize deployment. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
