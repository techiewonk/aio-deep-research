# Replay a held task

A dispatch, acknowledgement, or reminder does not satisfy an output contract. Keep the task outstanding with its contracted due date until current reviewed artifact evidence matches, or stop when its attempt budget is exhausted.

From a checkout root, run `node --test test/research-task-contracts/scripts/check-held-task-lifecycle.test.mjs`. The original synthetic case is a three-mark tally with one recorder, a separate checker, no external dependencies, a fixed due date, and two attempts total (initial dispatch plus one retry).

| Replay | Expected result |
| --- | --- |
| Dispatch, acknowledge, request a later date, send a trailing reminder; no artifact | `outstanding`; the original due date is retained and the unapproved request is recorded as rejected. |
| Fail the initial attempt, retry once, fail again, request another retry | `stopped-at-cap`; two attempts started, two failures, no active attempt. Matching artifact bytes or an earlier passing review do not lift the stop. |
| Observe the expected bytes on an active attempt | Bytes alone leave the task `outstanding`. Only a passing review tied to that contract, revision, attempt, artifact, check and reviewer yields `review-evidence-matches`. |

## Inputs for local replay

Use `replayHeldTask` from the companion `scripts/check-held-task-lifecycle.mjs`. It does not read files, execute evidence, or dispatch work. Supply `contractBytes` with `contractSha256`, and `logBytes` with `logSha256`. Supply `artifactBytes` if observed and `reviewBytes` with `reviewSha256` if reviewed. Obtain each expected pin independently of the record being checked; do not hash incoming records to create their expected pins. Record inputs use compact UTF-8 JSON with no trailing newline, duplicate keys, or BOM. Each record and the artifact are limited to 16 KiB.

- Contract version 1 (`schemaVersion: 1`): task `id`, integer `revision`, `owner`, `reviewer`, `objective`, calendar `dueDate` (`YYYY-MM-DD`), `maxAttempts: 2`, `artifact`, `subjectSha256` for the expected artifact bytes, and `check`.
- Log: the `contractSha256` and up to 16 ordered `events`. Event `type` is `dispatch`, `acknowledge`, `remind`, `reschedule`, `attempt-failed`, or `retry`. Only `reschedule` takes an additional field (`dueDate`). This replay has no approval channel: every reschedule is rejected. Route a proposed change to the contract owner for a separately authorized revision. Rejected events are identified by zero-based log index.
- Review: `contractSha256`, `task`, `revision`, `attempt` (1 or 2), `artifact`, `subjectSha256`, `check`, `reviewer`, and `outcome` (`pass` or `fail`). A report separates byte matching from review matching; a missing, changed, stale, or failed observation cannot attest completion. Keep the contract pin and active attempt in the handoff so the next reviewer knows which evidence to ask for. At the cap, escalate to the owner instead of retrying.

This checks local record consistency. It does not authenticate a reviewer, establish the quality of a check, authorize a reschedule or retry, or grant approval or closure.
