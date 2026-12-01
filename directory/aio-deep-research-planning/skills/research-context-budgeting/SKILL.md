---
name: research-context-budgeting
description: Bound context while retaining research evidence. Return a traceable artifact, not a completion claim without evidence.
---

# Bound context while retaining research evidence

## Required inputs

Task, context budget, available indexes and necessary evidence. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Read metadata first.
2. retrieve only relevant passages.
3. preserve revision and locators.
4. condense previous decisions without hiding uncertainty.
5. measure quality as well as cost.

## Handoff

Context plan and evidence pointer list. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A no-skill or full-context comparison checks whether important evidence was lost. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
