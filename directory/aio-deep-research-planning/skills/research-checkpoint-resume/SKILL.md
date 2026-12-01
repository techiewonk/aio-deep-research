---
name: research-checkpoint-resume
description: Resume from a verified artifact checkpoint. Return a traceable artifact, not a completion claim without evidence.
---

# Resume from a verified artifact checkpoint

## Required inputs

Checkpoint, current inputs and permissions, pending findings and route. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Compare file digests and approvals.
2. identify what became stale.
3. re-enter at the owning phase.
4. preserve blocked or disputed work.
5. do not re-run external actions automatically.

## Handoff

Resume plan and changed-artifact disposition. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Unchanged bytes alone do not authorize actions, and stale artifacts cannot be silently reused. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#synthetic-fixture-index) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
