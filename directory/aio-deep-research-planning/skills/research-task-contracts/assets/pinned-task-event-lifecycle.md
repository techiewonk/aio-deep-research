# Replay a research task lifecycle and handoff

Use this replay to check whether a **local synthetic record** supports its claimed state. The replay does not start or retry work, resolve a concurrent claim, observe a worker, deliver an output, authenticate a reviewer or grant publishing authority.

## Input and result

[`replayBundle(bytes, sha256)`](../scripts/check-pinned-task-event-lifecycle.mjs) takes a compact UTF-8 JSON `Buffer` and a separately held SHA-256 pin for its exact bytes. Use `{"schemaVersion":1,"events":[...]}` with at most 96 events and 16 KiB. Every event names its `type`, `task`, and integer `revision`. Unknown fields, duplicate keys and mismatched pins invalidate the input; well-formed but disallowed transitions appear in `rejected` with their zero-based event index. Artifact and output strings are inert data, never paths or commands.

- `plan` names `decisionOwner`, the expected `subject` digest, and `maxAttempts: 2`. `claim` and `acknowledge` name an `owner`; a separate `start` names an `observer` different from that owner. Assigned, acknowledged, and running are distinct. `block` records a `reason`.
- `fail` counts an active attempt as failed. `retry` can start the remaining attempt, but at two failures `resume` reports `exhausted` and routes the task to the named decision owner. No start or escalation happens outside the replay.
- `complete` ends a running attempt without verifying it. `artifact` hashes the UTF-8 `content` and records whether it matches the expected subject. `review` names `reviewer`, `subject`, and `outcome`; a producer's own review is rejected. `disposition` names the decision `actor`, `subject`, and exact `reviewIndex`. `close` requires matching bytes, a current separate passing review, and its matching disposition. `reopen` names the new `owner`, changed `subject`, and `reason` on the next revision; earlier acceptance remains in `revisions`. Only current nonclosed revisions appear in `resume`.
- `continue` records a sequential handoff `version`, `recipient`, and `relay` within a task revision. `result` names the `version` and inert `output`; a late result is logged using the original routing fields without replacing current output. `deliveryAck` must name the current `version` and its `recipient` after delivery. `approve` for a superseded version is stale, and current approval is also withheld without host evidence. This replay has no host receipt input, so isolation stays unverified.

## Repeat the local check

From the repository root, run `node --test test/research-task-contracts/scripts/check-pinned-task-event-lifecycle.test.mjs`. The bundled fixture pins the entire event stream before replay. It uses a reopened tally, a capped repair with matching bytes, a claim conflict, acknowledged and running tasks, blocked work, and a read-only handoff with out-of-order results. Passing this check supports those synthetic transitions only. It does not establish distributed ownership, runtime supervision, host isolation, or release authorization.
