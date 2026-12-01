---
name: research-algorithm-implementation
description: Implement a bounded research algorithm. Return a traceable artifact, not a completion claim without evidence.
---

# Implement a bounded research algorithm

## Required inputs

Approved algorithm decision, interfaces, fixtures and resource limits. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Specify invariants.
2. implement the smallest testable slice.
3. check known cases and adverse inputs.
4. document numerical tolerance, stochastic state or proof assumptions as appropriate.

## Handoff

Versioned implementation and reproducibility handoff. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Expected behavior is demonstrated by fixtures independent of preferred research results. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic algorithm fixture index](references.md#synthetic-fixture-index) for bounded derivation, ordered replay, and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
