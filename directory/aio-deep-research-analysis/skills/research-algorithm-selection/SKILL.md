---
name: research-algorithm-selection
description: Choose an algorithm and defensible baseline. Return a traceable artifact, not a completion claim without evidence.
---

# Choose an algorithm and defensible baseline

## Required inputs

Problem statement, data or proof constraints, metrics and candidate methods. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. State output and error tolerances.
2. choose a simple baseline.
3. compare correctness, complexity and applicability across relevant classical, numerical, optimization, simulation, formal or ML tracks.
4. record why alternatives fail.

## Handoff

Algorithm decision with baseline and acceptance cases. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A reviewer can trace the selected method to the problem and test a known case. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
