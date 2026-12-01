---
name: research-intake
description: Scope a new research project. Return a traceable artifact, not a completion claim without evidence.
---

# Scope a new research project

## Required inputs

Request, evidence already held, workflow stage, constraints and decision authority. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Record the question in the user's terms.
2. distinguish a new study from a review or continuation.
3. list reusable artifacts and one next deliverable.
4. mark unknown data access rather than assuming it.

For continuation from a permitted local checkpoint, use `node memory/checkpoint.mjs resume WORKSPACE CHECKPOINT WORKLIST` from the package root. Treat a stale dependency as a revalidation request to its owner. Record only the next eligible handoff for review; this command does not approve or start it.

## Handoff

Intake brief with work boundary, applicable stages and unresolved decisions. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A reviewer can locate the existing evidence and identify the next action without treating the brief as approval. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
