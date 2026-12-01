---
name: research-workflow-routing
description: Choose and re-enter a research workflow. Return a traceable artifact, not a completion claim without evidence.
---

# Choose and re-enter a research workflow

## Required inputs

Current phase, goal, available artifacts, permissions and unresolved findings. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Choose create, review, revise or resume.
2. load only applicable stages.
3. name blockers and return paths.
4. do not repeat validated stages unless inputs changed.

## Handoff

Proposed route with next action and gate evidence. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

The route has an observable completion condition and cannot grant new permissions. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Select one next unit from a local worklist

Run `node scripts/select-ready-unit.mjs assets/unit-worklist.json` to see the first eligible unit in the declared order. The version 1 input has `kind: "unit-worklist"`, `workflowRevision`, and `units`. Each unit has a unique `id`, `revision`, `state` (`pending`, `complete`, `blocked`, or `skipped`), `requiresApproval`, and `dependsOn` IDs. Unknown dependencies and cycles are errors.

A recorded approval names the current `workflowRevision`, `unitRevision`, and `decision: "approved"`. A completed unit needs a `completion` with matching revisions, a `receiptSha256`, `status: "checks-recorded"`, and a `dependencies` array in the same order as `dependsOn`. Each dependency pin records its `id`, `revision`, and `receiptSha256`; use an empty array for a root unit. If a prerequisite is recompleted with a new revision or receipt, the old downstream completion stays stale. These are records supplied by the caller; use task and policy checks separately to verify files and authority. Stale or skipped units do not satisfy dependencies. When no unit is eligible, use the reported reasons to resolve the blocker; do not change revisions to force progression.

This helper proposes one next unit. It never executes work, marks steps complete, authenticates evidence, or authorizes any action.

## Run an iterative experiment loop

For change-run-compare loops, set the target, frozen development evaluation, noise floor, keep rule, budget, and stop rules before the first iteration, log every iteration, and promote a result only through the gate in the [iteration loop guide](references.md#iteration-loop-gates): reproduced from a clean checkout, evaluated once on held-out data, and reported with the number of iterations tried.

## Additional local fixture replays

See the [synthetic fixture index](references.md#synthetic-fixture-index) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
