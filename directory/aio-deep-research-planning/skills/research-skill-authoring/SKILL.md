---
name: research-skill-authoring
description: Author a standalone research skill. Return a traceable artifact, not a completion claim without evidence.
---

# Author a standalone research skill

## Required inputs

Capability boundary, target artifacts, permissions, fixtures and expected triggers. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Name a distinct trigger, inputs and output.
2. place deeper methods in references.
3. separate optional commands and dependencies.
4. include a negative case and an observable acceptance check.

Use the [bibliography near-miss exercise](references.md#bibliography-acceptance-near-miss) to score activation independently from output correctness and verify the exact reference behind an exception.

## Handoff

Discoverable skill bundle and test cases. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

The skill is useful independently and does not activate unnecessarily on neighboring tasks. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
