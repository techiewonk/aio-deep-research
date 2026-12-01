# Research delivery slices and delegation preflight

Use [`check-pipeline-slice-and-delegation-gates.mjs`](../scripts/check-pipeline-slice-and-delegation-gates.mjs) with fictional records and in-memory bytes. The operations do not dispatch work, inspect branches, access files, or authorize handoff.

## Plan and check a pipeline slice

`planPipelineDelivery({ revision, ownerId, reviewers, reviews })` returns three milestones in delivery order:

| Milestone | Independent input | Observable result |
| --- | --- | --- |
| `import-finding` | Two synthetic label/count CSV rows | A plain finding for the zero count |
| `metric-total` | Three independently seeded imported rows | Total `11` |
| `plain-export` | A separately seeded total of `13` | `total=13` with a trailing newline |

Each milestone carries a versioned fixture with its input and expected result, and the SHA-256 of its compact `JSON.stringify` representation. `checkPipelineFixture(sliceId)` executes that slice alone and returns the observed result and comparison. The metric needs no importer in its check, and export needs no metric run. These are narrow known-answer fixtures, not a general CSV parser or full integration run. Dashboard styling is deferred until after the plain export; no styling step is scheduled.

Declare reviewer slots as `{ sliceId, reviewerId, available }`. A review is optional and records `{ sliceId, revision, reviewerId, fixtureSha256, receiptId, outcome, observed }`. Only a matching passing review from an available reviewer other than the owner is recorded as a pass. A local fixture pass is not a review receipt. If the metric reviewer is unavailable, the metric milestone is deferred even with a matching receipt, and the exporter waits on the metric. Reassess after the reviewer slot and current prerequisite evidence are available. Status such as `pass-recorded` describes the supplied review, not authentication of it.

## Check overlapping work before considering handoff

Call `assessDelegationHandoff({ revision, writers, reviewer, candidateBytes, returns, branchObservations })`. At preflight omit `candidateBytes`, `returns`, and `branchObservations`. A writer declares `{ id, owner, evidence, branchId, baseSha256, prerequisites, durationMinutes, writePaths }`; branch IDs must be distinct and write paths are repository-relative labels, never opened. The reviewer declares `{ id, owner, evidence }` and is planned as read-only after every writer. The existing graph analysis withholds waves for unordered lexical file overlaps. Resolve the conflict by drawing nonoverlapping claims or explicitly ordering the writers. A plan is not dispatch.

For later record comparison, supply a `Buffer` of the fictional combined candidate. Each writer return repeats `{ taskId, owner, evidence, revision }` and carries an `outputSha256` and a short `observation`. Supply independent branch observations as `{ taskId, revision, branchId, baseSha256, changedPaths, outputSha256, observerId, receiptId, observation }`. A matching row ties the declared base and branch to the current writer return and must list only paths explicitly claimed by that writer. The observer cannot be any writer.

The combined check return uses the same task, owner, evidence, revision and observation fields, plus `verdict: 'accepted'`, `candidateSha256` of the exact candidate bytes, and `inputs: [{ taskId, outputSha256 }]` in writer declaration order. The combined reviewer cannot be a writer. Missing returns, mismatched branches or paths, and stale candidate reviews withhold synthesis. Even when all records match, handoff stays at `awaiting-native-verification`: the checker cannot prove that branches were isolated, that the write observations are truthful, or that a real independent review took place. Do not use the record match as acceptance evidence for those requirements.
