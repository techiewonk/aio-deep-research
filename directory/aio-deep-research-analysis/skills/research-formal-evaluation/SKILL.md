---
name: research-formal-evaluation
description: Check a formal, theoretical or symbolic result. Return a traceable artifact, not a completion claim without evidence.
---

# Check a formal, theoretical or symbolic result

## Required inputs

Definitions, assumptions, proof or model, and obligations. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Trace each obligation to the cited argument.
2. check boundary cases and counterexamples.
3. distinguish checked cases from a proof.
4. state solver and version if used.

Use the [assumption and counterexample replay](references.md#assumption-counterexample-trace) to carry a counterexample through its dependent argument while keeping unrelated conclusions unchanged.

## Handoff

Proof or formal evaluation ledger with open obligations. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Each conclusion names its assumptions and unproved steps remain visible. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#synthetic-fixture-index) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
