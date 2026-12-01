---
name: research-model-development
description: Design a model and evaluation protocol before training. Return a traceable artifact, not a completion claim without evidence.
---

# Design a model and evaluation protocol before training

## Required inputs

Prediction task, dataset lineage, baseline, constraints and metrics. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Define features or architecture, objective and comparison.
2. freeze split policy.
3. specify model inputs and failure cases.
4. choose held-out and subgroup checks before tuning.

## Handoff

Versioned model design and evaluation plan. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

The baseline and proposed model have comparable target, metrics and split policy. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
