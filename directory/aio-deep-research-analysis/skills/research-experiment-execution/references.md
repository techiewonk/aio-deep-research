# research-experiment-execution references

Worked examples and method guides for the research-experiment-execution skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="assignment-integrity-replay"></a>

## Assignment integrity replay

This teaching fixture replays a frozen 1:1 randomized assignment ledger for eight invented units. It does not assign users, read production data, or establish a causal claim. From the skill bundle, run `node scripts/check-assignment-integrity-replay.mjs clean` with a trusted local Node.js 22+ executable. The script reads only this bundled asset and writes a JSON receipt to stdout.

| Case | Single change from clean | Expected receipt |
|---|---|---|
| `clean` | None | `completed` |
| `ratio-mismatch` | One unexposed control moves to treatment in the assignment ledger | `blocked`: `sample-ratio-mismatch` |
| `cross-arm-exposure` | One exposure label disagrees with the recorded assignment | `blocked`: `cross-arm-exposure` |
| `stale-metric` | The recorded metric revision is one revision behind the plan | `blocked`: `stale-metric-definition` |

Blocked cases exit 1 and omit all conversion, effect and uncertainty results. This fixture requires exactly 4:4 because the toy design fixes quotas; a live Bernoulli design would need a prespecified statistical sample-ratio check, not this exact-count rule.

Use every eligible assigned unit as the denominator. The event ledger is assumed complete for the frozen observation window: absence of a conversion event is coded as no conversion, even for a unit without exposure. Control converts 1 of 4, treatment converts 3 of 4, and the treatment-minus-control difference is +0.50 (50 percentage points). Each arm reports a 95% Wilson score interval; the difference reports the two-sided Newcombe interval based on those Wilson bounds. These intervals illustrate uncertainty in a small synthetic batch, not evidence of efficacy.

### Frozen records

Each fenced payload is one line of compact UTF-8 JSON. The checker pins the exact payload bytes separately, excluding the Markdown fence and line ending. The plan records the expected revisions; alternate teaching inputs get their own byte pins without changing the plan. A digest match authenticates the selected fixture bytes against the local pin, not the validity of its contents.

```replay-plan
{"schemaVersion":1,"protocolRevision":"protocol-r1","allocation":[4,4],"eligibilityRevision":"eligibility-r2","assignmentRevision":"assignment-r3","eventRevision":"events-r4","metricRevision":"conversion-r2","window":"pilot-window-r1"}
```

```replay-eligibility
{"revision":"eligibility-r2","eligible":["u01","u02","u03","u04","u05","u06","u07","u08"],"excluded":["u09"]}
```

```replay-assignment
{"revision":"assignment-r3","eligibilityRevision":"eligibility-r2","rows":[["u01","C"],["u02","T"],["u03","T"],["u04","C"],["u05","T"],["u06","C"],["u07","C"],["u08","T"]]}
```

```replay-ratio-assignment
{"revision":"assignment-r3","eligibilityRevision":"eligibility-r2","rows":[["u01","C"],["u02","T"],["u03","T"],["u04","C"],["u05","T"],["u06","C"],["u07","T"],["u08","T"]]}
```

```replay-events
{"revision":"events-r4","assignmentRevision":"assignment-r3","window":"pilot-window-r1","exposures":[["u04","C"],["u02","T"],["u05","T"]],"conversions":["u01","u02","u03","u05"]}
```

```replay-cross-events
{"revision":"events-r4","assignmentRevision":"assignment-r3","window":"pilot-window-r1","exposures":[["u04","T"],["u02","T"],["u05","T"]],"conversions":["u01","u02","u03","u05"]}
```

```replay-metric
{"revision":"conversion-r2","eventRevision":"events-r4","unit":"assigned-unit","event":"conversion","aggregation":"any","window":"pilot-window-r1"}
```

```replay-stale-definition
{"revision":"conversion-r1","eventRevision":"events-r4","unit":"assigned-unit","event":"conversion","aggregation":"any","window":"pilot-window-r1"}
```

<a id="bounded-experiment-decision-ledger"></a>

## Bounded experiment decision ledger

Replay held paper-tray counts and shared-token examples before making a review decision. The [local helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-experiment-execution/scripts/check-bounded-experiment-decision-ledger.mjs) only interprets fictional records and computes a toy activation trace. It does not launch or schedule an experiment, verify receipt provenance, or grant permission to run another attempt.

From the repository checkout, run:

```sh
node --test test/research-experiment-execution/scripts/check-bounded-experiment-decision-ledger.test.mjs
```

### Review the attempt ledger

See [checkpointed attempt decisions](#review-the-attempt-ledger).

### Replay a discrete sweep

See [seeded cost-constrained sweep](#replay-a-discrete-sweep).

### Check the neutral toy trace

See [neutral toy resource-sharing replay](#check-the-neutral-toy-trace).

<a id="campaign-replay-and-attempt-retrospective"></a>

## Campaign replay and attempt retrospective

Use these synthetic sorting trials to rehearse a resume and a review without launching anything. The bundled `../scripts/check-campaign-and-attempt-retrospective.mjs` exports `replayCampaign(plan, additions, checkpoint?)` and `reviewAttempts(receipts, cause, prevention)` for local Node.js use. Both consume held JSON records; neither verifies provenance, starts work, or authorizes another run.

### Bounded campaign

Freeze the cap, configuration tokens, comparison key, and higher-is-better planning scores. Replay `first`, then pass its returned checkpoint and `resume` back with the original plan. Save the checkpoint in the trusted study record: it binds the normalized plan and carries forward prior captures but does not authenticate them. Retain the first disposition for each configuration; a later equivalent configuration must point to it as a duplicate. Duplicates, infeasible candidates, and pruned candidates do not launch; both failed and completed launches spend a slot. A completion records a feasible run, but it ranks only when its comparison key matches the plan. Planning scores do not count as measurements. Ties are ordered by candidate ID.

```json campaign
{
  "plan": {
    "schemaVersion": 1,
    "id": "sort-campaign",
    "cap": 4,
    "comparison": "toy-list-v1",
    "candidates": [
      {"id":"pruned", "settings":{"order":"up","chunk":"64"}, "plannedScore":100},
      {"id":"sort-a", "settings":{"order":"up","chunk":"4"}, "plannedScore":80},
      {"id":"duplicate", "settings":{"chunk":"4","order":"up"}, "plannedScore":79},
      {"id":"infeasible", "settings":{"order":"up","chunk":"0"}, "plannedScore":78},
      {"id":"failed", "settings":{"order":"up","chunk":"8"}, "plannedScore":77},
      {"id":"noncomparable", "settings":{"order":"up","chunk":"16"}, "plannedScore":76},
      {"id":"sort-b", "settings":{"order":"up","chunk":"2"}, "plannedScore":50},
      {"id":"extra", "settings":{"order":"up","chunk":"3"}, "plannedScore":49}
    ]
  },
  "first": [
    {"id":"pruned", "status":"pruned", "reason":"Redundant pilot at this chunk size."},
    {"id":"sort-a", "status":"completed", "comparison":"toy-list-v1", "observedScore":5},
    {"id":"infeasible", "status":"infeasible", "reason":"Chunk size must be positive."}
  ],
  "resume": [
    {"id":"duplicate", "status":"duplicate", "duplicateOf":"sort-a"},
    {"id":"failed", "status":"failed", "reason":"Input fixture was absent at launch."},
    {"id":"noncomparable", "status":"completed", "comparison":"toy-list-v2", "observedScore":95},
    {"id":"sort-b", "status":"completed", "comparison":"toy-list-v1", "observedScore":7}
  ]
}
```

### Attempt review

Link each observation to a held receipt ID and its affected claims. Record what a safeguard was expected to do and what the receipt actually shows. A successful containment check does not verify a suspected cause or validate a preventive change. Keep prevention open and route its revision and test to an independent verifier; record any eventual closure separately against that verifier's receipt.

The following synthetic receipts arrive newest, oldest, then middle. The expected safeguard result in `hold-02` describes blocking inclusion of a failed attempt, not proving that the input resolver caused the failure.

```json retrospective
{
  "receipts": [
    {"id":"hold-03", "at":"2025-01-01T09:20:00.000Z", "summary":"Revised manifest recorded; no retest held.", "claims":["repeatability"]},
    {"id":"hold-01", "at":"2025-01-01T09:00:00.000Z", "summary":"Pilot launch ended with an absent fixture.", "claims":["throughput","repeatability"]},
    {"id":"hold-02", "at":"2025-01-01T09:10:00.000Z", "summary":"Ranking excluded the failed attempt.", "claims":["throughput"], "safeguard":{"id":"ranking-filter","expected":"excluded","observed":"excluded"}}
  ],
  "cause": {"hypothesis":"Relative path resolved against a changed working directory."},
  "prevention": {"id":"manifest-check", "owner":"pilot-owner", "revision":"manifest-v2", "independentCheck":"Independent verifier retries with a wrong fixture and with the expected fixture on manifest-v2."}
}
```

<a id="capacity-one-queue-replay"></a>

## Capacity-one queue replay

### Events and replications

`traceDesk` uses the [fixed `singleDeskQueue` schedule](#reconcile-a-computational-schedule-or-handoff) to emit arrivals, starts, and departures. At a tied tick, emit departures first, arrivals in declared tie order next, and starts last. Measure maximum occupancy (including the customer in service) and maximum waiting after all events at a tick settle.

In the independently calculated three-arrival example, arrivals at ticks 0, 1, and 3 with service durations 4, 2, and 1 yield departures at 4, 6, and 7; waits of 0, 3, and 3; and times in system of 4, 5, and 4. Maximum occupancy is 3 and maximum waiting is 2. The nine-event trace completes at an event cap of nine; a cap of eight stops it without a summary. The time cap is exclusive: a cap of seven stops before the last departure, also without a summary. A fixture-only zero-time self-loop consumes the event cap at tick zero without a summary.

`deskReplicationPrecision` uses equal-weight per-run mean waits for customers arriving at or after warm-up. Use distinct seeds and the same units, warm-up threshold, and upper time cap in each run. A capped or empty measured run suppresses the aggregate rather than silently dropping that run. In the four-run example, the warm-up-filtered means are 0, 0.5, 1, and 1.5. The overall mean is 0.75 and dividing the sample variance of the four means by four gives squared standard error `5/48`. Treat the run, not the customer, as the replication unit. Each fixture seed identifies a fixed schedule; this arithmetic replay neither samples a real queue nor runs a native simulator.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results. The base schedule is exercised by `node --test test/research-experiment-execution/offline-experiment-receipts.test.mjs`.

<a id="capped-one-factor-result-ledger"></a>

## Replay a capped one-factor result ledger

Both recorded trials spend the two-attempt budget. The first changes one intended factor, but its evaluator revision differs from the frozen evaluator, so reject the comparison. The second uses the frozen evaluator but fails execution. Keep the baseline unchanged and block a third attempt under the same plan. Neither trial is a valid null result.

This invented sorting example starts with an already recorded baseline; the baseline is not a new attempt under this plan. The factor settings describe the intended intervention. Evaluator, workload and other controlled settings are not additional treatment factors. An evaluator mismatch invalidates the comparison even when the treatment change is correctly isolated. The input records below are data, not commands. Replay does not run or retry a trial, grant permission, or certify scientific findings.

#### Plan and baseline

```json capped-plan
{
  "id": "sort-plan-v1",
  "cap": 2,
  "baselineId": "sort-baseline-v1",
  "factor": "batchSize"
}
```

```json capped-baseline
{
  "id": "sort-baseline-v1",
  "evaluator": "sort-check-v1",
  "settings": { "batchSize": "16", "workload": "toy-list-v1", "order": "ascending" }
}
```

#### Captured trials in order

```json capped-attempts
[
  {
    "id": "trial-a",
    "planId": "sort-plan-v1",
    "settings": { "batchSize": "32", "workload": "toy-list-v1", "order": "ascending" },
    "evaluator": "sort-check-v2",
    "execution": "completed"
  },
  {
    "id": "trial-b",
    "planId": "sort-plan-v1",
    "settings": { "batchSize": "8", "workload": "toy-list-v1", "order": "ascending" },
    "evaluator": "sort-check-v1",
    "execution": "failed",
    "error": "Toy output was not produced."
  }
]
```

#### Expected receipt

```json capped-receipt
{
  "planId": "sort-plan-v1",
  "retainedBaselineId": "sort-baseline-v1",
  "cap": 2,
  "attempts": 2,
  "remaining": 0,
  "status": "cap-reached",
  "nextAttempt": "blocked-at-cap",
  "decisions": [
    { "id": "trial-a", "execution": "completed", "disposition": "rejected", "reason": "evaluator-mismatch", "outcome": "not-assessed" },
    { "id": "trial-b", "execution": "failed", "disposition": "errored", "reason": "Toy output was not produced.", "outcome": "not-assessed" }
  ]
}
```

For a manual replay, check the plan and baseline IDs, compare every setting by name, and count both captured rows before deciding whether any slot remains. Compare each evaluator to the baseline separately. Preserve the failure reason and reconcile the two dispositions and the retained baseline ID with the receipt. The bundled [`checkCappedLedger(plan, baseline, captures)`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-experiment-execution/scripts/check-capped-one-factor-result-ledger.mjs) does the same read-only replay and returns the receipt; it refuses an over-cap history. A compatible completed trial still requires review and cannot replace the baseline through this checker.

<a id="checkpointed-attempt-decisions"></a>

## Checkpointed attempt decisions

Review a fictional paper-tray experiment from held records. Use this ledger when proposal admission and an explicit evidence checkpoint matter, rather than just a cap on changes to one factor. Replay neither runs nor schedules a trial, verifies record provenance, or grants permission to run again.

Find the local helper under **Bounded experiment decision ledger** in the [fixture index](#verified-fragment-fixtures).

### Review the attempt ledger

Call `replayDecisions(plan, orderedAttempts, review?)`. Freeze the baseline ID, numeric value, evaluator and scope, plus the metric ID and direction (`min` or `max`). The plan sets the attempt `cap`, `reviewAt`, `minComparable`, `ordinaryCost`, and candidate `proposals` (each with an ID and cost). Cost is admission metadata, not an alternate attempt counter. An unsupported near-duplicate of the baseline is not admitted. An above-ordinary-cost proposal needs a written justification. An admitted candidate still needs a held record; admission is not an attempt or permission to run.

A proposal marked as a near-duplicate of the baseline needs a written reason it is distinct (`distinctRationale`); if its cost also exceeds `ordinaryCost`, record a separate `costRationale`. Count each valid held row once against `cap`, including failures, missing results and noncomparable observations. An unadmitted proposal is not a failed attempt.

A held record names the candidate, evaluator, scope, and metric. Use `state: 'observed'` with a finite `value`, or one of these states without a value:

| Record | Interpretation |
| --- | --- |
| `absent` | No observation was confirmed to be available. |
| `unknown` | Whether an observation exists is unknown. |
| `failed` | An attempt errored; record the error separately. |

A confirmed zero goes in `value: 0` on an observed row, not in any of the three states above. Only observations matching the frozen evaluator, scope and metric enter the comparison. `last` is the most recent comparable observation; `best` is the direction-best comparable observation, with the first one retained on a tie. Neither summary includes the baseline. Only strict improvement replaces the previously accepted observation, starting from the baseline. Comparable results are exploratory; the helper does not assess novelty.

For example, when minimizing, the five held rows might be a comparable zero, a scope mismatch, a failure, a comparable five, and an absent result. The last comparable value is five and the best is zero. The disposition counts are one kept, one rejected, one noncomparable, one failed and one absent; all five rows spend the cap.

At the checkpoint, record a decision and rationale. If comparable evidence is insufficient, choose `pivot` or `conclude`, not `continue`. For example: `{ decision: 'conclude', rationale: 'Only one of the two attempts produced a comparable observation.' }`. An evaluator mismatch and an error spend a two-attempt cap without replacing the baseline or permitting a third attempt. A pivot is a recorded decision, not an implicit new batch.

A checkpoint becomes due at `reviewAt`. Only comparable observations in that prefix count toward `minComparable`. A review before the checkpoint is invalid. A recorded `continue` requires enough comparable results and a checkpoint below the cap; held rows past the checkpoint require that decision. Even a recorded `continue` does not authorize execution.

<a id="declared-job-return-and-failure-mitigation"></a>

## Offline return and mitigation checks

For lifecycle review, start with [Reconcile a declared return](#reconcile-a-declared-return). These checks use fictional records; they do not verify live execution, billing, cleanup, or scientific closure.

### Reconcile a declared return

[Check the latest declared job return](#reconcile-a-declared-return) against its pinned plan and supplied output text, without filling gaps from earlier snapshots.

### Rank failures and record the selected control

[Rank failures and review mitigation](#rank-failures-and-record-the-selected-control), including uncovered rows and the matching retest receipt.

### Verify in the checkout

See the verification instructions for [declared returns](#verify-in-the-checkout) or [failure ranking and mitigation](#verify-in-the-checkout).

<a id="declared-job-return"></a>

## Reconcile a declared return

Use `reconcileReturn(plan, snapshots, content)` to check whether a fictional job's latest report and supplied output text agree with its pinned plan. This is an offline review, not a check of a live job.

### Bind the latest snapshot to the plan

- **Plan:** Supply a nonempty `jobId`, a lowercase SHA-256 `imageDigest`, positive safe integers for `resources.slots` and `resources.memoryUnits`, and a nonempty list of distinct output names in `outputs`.
- **Snapshots:** Supply reports for the same `jobId` in oldest-to-newest order. A snapshot can declare `status`, `imageDigest`, `resources`, and `outputDigests` keyed by output name. The checker preserves the supplied observations in order, but only the last snapshot is authoritative for this comparison. An earlier snapshot never fills in a missing field.
- **Content:** Supply a `Map` from output names to inert strings. For each expected name, compare the SHA-256 of its exact UTF-8 text to the digest in the latest snapshot. Keep a missing or invalid digest, absent content, and a mismatch distinct; report presence separately from identity.

A `completed` report gives a `reviewable` return only if the image, resource counts and every expected output match. Otherwise it is `discrepant`. A `failed` report is `reported-failed`, not independent verification of failure. An unknown or other nonterminal status, or no snapshot, leaves the return `incomplete`.

### Keep declarations separate from observations

A usable `declaredCostReceipt.units` is a nonnegative safe integer. Zero is a declared amount; no usable receipt means unresolved cost, not zero. Without a teardown report (`reported-completed` or `reported-failed`) with a note, teardown remains unknown. A teardown report does not prove cleanup. Budget pass and fail can be reported as declarations; unchecked budget review is unverified. Even a reviewable return does not verify billing, deployment, execution, permissions or scientific closure.

### Verify in the checkout

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-declared-job-return-and-failure-mitigation.test.mjs
```

The return and terminal-binding cases use fictional records and check local interpretation only.

<a id="experiment-status-snapshot"></a>

## Read-only experiment status snapshot

Use the bundled [status checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-experiment-execution/scripts/check-experiment-status-snapshot.mjs) to summarize captured run observations without starting, retrying, or changing a run. It does not connect to a scheduler or backend, discover files, or verify a scientific claim. Supply only trusted local records; the checker validates output recorded in the input, not the authenticity of the capture.

From the skill bundle, run `node scripts/check-experiment-status-snapshot.mjs SNAPSHOT.json` with Node.js 22 or later. The checker reads one local UTF-8 JSON file of up to 1 MiB and emits JSON on stdout. Example request:

```json
{
  "schemaVersion": 1,
  "asOf": 1000,
  "staleAfterMs": 200,
  "currentRevision": "rev-2",
  "runs": [
    {
      "id": "synthetic-run",
      "observations": [
        { "at": 800, "revision": "rev-2", "payload": "{\"status\":\"active\",\"progress\":0.5}" },
        { "at": 950, "revision": "rev-2", "payload": "{\"status\":\"completed\",\"output\":{\"evaluationRevision\":\"eval-1\",\"metric\":\"tiles\",\"unit\":\"count\",\"value\":4}}" }
      ]
    }
  ]
}
```

- Use integer milliseconds on the same clock for `asOf` and `at`. Keep observations in strictly increasing order within each run. A request supports up to 64 distinct runs and 64 observations per run. Invalid envelopes reject the request; preserve each captured payload as a string of up to 4096 characters so malformed contents can be reported as unreadable.
- Payload statuses are `active`, `blocked`, `completed`, `failed`, and `unreachable`. Optional `output` carries a finite metric as in the example, `budget` carries a nonnegative finite `{unit, value}`, and `progress` is a number from 0 to 1. An unreachable capture carries no fresh values. An active observation at or beyond the freshness threshold is stale, as is an active or completed observation from a different result revision.
- A latest completion on the current revision must have a readable output to qualify. The snapshot's `lastVerifiedResult` is the newest qualifying run, with ties broken by run ID. A scheduler-only completion is `unverified`. A malformed or unreachable latest payload means `unknown`; older metric and budget captures can still appear under `lastObserved` with their timestamps and revisions, never as current estimates.
- A delta compares the latest and immediately preceding observations of the same run only if both are qualifying completions on the current revision with the same evaluation revision, metric name, and unit. Otherwise it is `null`.

<a id="export-recovery-evidence"></a>

## Export recovery evidence

### Digest-pinned timeline

Use `reviewRecovery(plan, evidence)` to review a held export from fictional receipts. It builds on the [attempt retrospective](#attempt-review): order incident receipts by timestamp, keep the cause a hypothesis, and track prevention separately. Pin the incident owner, the hold receipt, and distinct original and corrected revisions and digests.

1. **Classify impact.** Keep a roster of consumers and their old output digests. A consumer pinned to the stale export is verified impact within the supplied record and stays held. A consumer with an unknown input digest is suspected impact and stays under investigation.
2. **Check the corrected export.** Require a passing `export-qc` receipt after the last incident receipt, pinned to the corrected revision and digest. Checking the corrected export does not clear consumer holds.
3. **Check each rebuild.** Require the rebuild to follow export verification, consume the corrected input digest, and produce a different output digest from the original consumer's. Require a later passing `consumer-qc` receipt pinned to that rebuilt output digest and the corrected revision.
4. **Check prevention separately.** Require a passing receipt for the named preventive check, pinned to the corrected revision and digest and later than export verification. Reviewer tokens must differ from the accountable owner token (the prevention owner for the preventive check). This catches some misfiled receipts; it neither authenticates reviewers nor establishes organizational independence.

In the worksheet fixture, the interruption log at minute 2 precedes the hold note at minute 7, even when supplied in the opposite order. Checking the corrected export leaves the derived table and draft totals held and the scratch note suspected. A same-time or stale consumer check cannot clear a hold. Both checked rebuilds close the known impact in the fixture; only the separate preventive receipt verifies prevention in the fixture. None of these checks releases a real export or verifies a real recovery.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results.

<a id="failed-pilot-review"></a>

## Synthetic failed-pilot review

**Expected:** The analysis reads the fixture named in its frozen input manifest. **Observed:** The run used a different local fixture, and its table had already been sent for internal review. The input-digest mismatch is execution evidence, not a null scientific result.

| Item | Review note |
|---|---|
| Containment | Keep the failed receipt; mark the table and any draft claim using it as unverified. |
| Contributing factor | The recorded invocation used a relative path whose resolution changed with the working directory. Retain the command and directory evidence. |
| Unverified explanation | An old cache could also have contributed. Keep it as a hypothesis unless the log supports it. |
| Preventive action | The run owner will require an exact input manifest before executing the next pilot. Record the owner and target date in the action ledger. |
| Effectiveness check | Run from a different directory with the wrong fixture and confirm it is rejected, then run from the intended fixture and compare the resulting digests. Record who verified the new revision. |

The preventive action is still open until the retest is recorded. This is a desk-check example, not a record of an incident or an executed safeguard.

<a id="failure-priority-and-mitigation"></a>

## Rank failures and record the selected control

Use these offline checks to prioritize observed effects in fictional records and review a proposed control. The checker does not run the control or its retest.

### Rank the effects

Give `rankFailures(observations, plansByEffect)` one observation per effect ID. Record the measured effect and choose its `impact` and `detection` labels from the frozen scale:

| Dimension | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Impact | Display only (`display`) | Mislabeled rows (`mislabeled`) | Missing rows (`lost`) |
| Detection | Obvious (`obvious`) | Found by comparison (`comparison`) | Silent in the normal workflow (`silent`) |

Multiply the two scores and rank highest first, keeping input order on ties. Silent row loss scores 9; an obvious display error scores 1. Preserve reviewer scores as part of the original observation without using them to rank. Keep causal evidence separate from hypotheses and do not merge causes across effects. An optional `Map` keyed by effect ID supplies mitigation plans for individual effects; no plan leaves the effect open.

### Select a control and review its retest

Give `planMitigation` the `affectedRows`, an integer `budget`, and `controls` with unique IDs, positive integer costs, `covers` lists, and assigned `retest` records (`id`, `owner`, `check`). Consider only affordable controls that cover at least one affected row. Choose at most one, preferring more distinct affected rows covered, then lower cost, then input order. List over-budget controls and retain uncovered rows as residual risk. For example, an affordable comparison that covers two of three rows leaves one residual row, even if a more expensive control could cover all three.

Use the last supplied retest receipt matching both the selected `controlId` and assigned retest `id`. It must declare `passed` or `failed` and include nonblank `evidence`; otherwise the retest is unverified. Only a passing receipt with no residual rows closes the effect in the fixture. Zero residual rows is a coverage result, not evidence that a retest passed or that a scientific issue is closed.

### Verify in the checkout

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-declared-job-return-and-failure-mitigation.test.mjs
```

The ranking and mitigation cases check priorities, selection, residual rows and retest disposition on fictional records only.

<a id="guardrail-restoration-evidence"></a>

## Guardrail stop and restoration evidence

This fictional local run changes the worker count of an in-memory toy queue. All times are integer seconds from the start of the fixture, and all windows are half-open. Nothing reads or changes live settings. From the repository root, run `node skills/research-experiment-execution/scripts/check-guardrail-restoration-evidence.mjs` to replay the bundled record with Node.js 22+.

### What the record shows

- The baseline has two workers and a retry limit of one. The intervention changes only the worker count from two to four, effective at second 20 in the planned intervention window `[20,40)`. The intervention window is not proof the setting stayed active until second 40. The observation window `[25,35)` is separate.
- The stop threshold is **at least five overdue jobs**. A seeded sample of six at second 30 triggers the stop decision. The record says to stop the experiment; it does not issue a stop or rollback command.
- The case stays open at the stop decision and after a baseline-matching settings readback at second 45. The independent queue probe must use that exact snapshot, follow the readback, fall in `[40,55)`, and show fewer than five overdue jobs. At second 48 the seeded probe reports one. This makes the evidence ready for review; it does not close the case or prove that any rollback ran. Missing, stale, or nonmatching evidence leaves restoration pending.

### Frozen synthetic records

The checker hashes each one-line payload as exact UTF-8 bytes, excluding the fences and line ending. The pins bind the fictional protocol and observations before parsing; they do not authenticate any real run.

```guardrail-plan
{"id":"toy-queue-r1","baseline":{"workers":2,"retryLimit":1},"proposed":{"workers":4,"retryLimit":1},"interventionWindow":[20,40],"observationWindow":[25,35],"restorationWindow":[40,55],"guardrail":{"metric":"overdue-jobs","operator":">=","threshold":5},"probe":"queue-health-r1"}
```

```guardrail-record
{"planId":"toy-queue-r1","intervention":{"effectiveAt":20,"settings":{"workers":4,"retryLimit":1}},"observation":{"at":30,"metric":"overdue-jobs","value":6},"readback":{"at":45,"snapshotId":"settings-r3","settings":{"workers":2,"retryLimit":1}},"check":{"at":48,"snapshotId":"settings-r3","probe":"queue-health-r1","metric":"overdue-jobs","value":1}}
```

### Acceptance checks

- **Original:** Verify the recorded effective change against the frozen settings and intervention window. Verify the seeded measurement against the separately pinned observation window and inclusive stop threshold. Review the restoration checkpoints in order: stop, matching settings, then fresh matching probe. No rollback action is available.
- **Consolidated:** Given the seeded breach, confirm that neither matching settings alone nor a passing probe alone is enough. Only their conjunction, tied to the same snapshot and ordered in the restoration window, produces evidence ready for review. No rollback is initiated.

<a id="local-multi-run-registry"></a>

## Replay a local multi-run registry

This fixture uses synthetic toy sorting records. It does not train models, run evaluations, or promote an artifact. It rebuilds an index of supplied records, retaining failed attempts and valid nulls separately, and resolves evaluations by exact model digest rather than by name, timestamp, or step.

Copy the JSON block to a disposable local file. From the skill bundle, run `node scripts/check-local-multi-run-registry.mjs` with that file on standard input (for example, add `< capture.json` in a POSIX shell or pipe `Get-Content -Raw capture.json` in PowerShell). The checker uses Node.js 22+, reads at most 64 KiB, and returns a JSON snapshot on standard output. Save it under a new filename if needed; the checker does not modify or persist its inputs.

```json registry-capture
{
  "schemaVersion": 1,
  "runs": [
    {"id":"sort-failed","config":{"width":"8"},"execution":"failed","outcome":"not-assessed"},
    {"id":"sort-v1","config":{"width":"8"},"execution":"completed","outcome":"null","rerunOf":"sort-failed"},
    {"id":"sort-v2","config":{"width":"16"},"execution":"completed","outcome":"other","rerunOf":"sort-v1","model":"toy-sort-stable-v2"}
  ],
  "histories": [
    {"id":"v1-validation","runId":"sort-v1","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"pass","samples":"[[1, 6], [2, 0]]"},
    {"id":"v2-validation","runId":"sort-v2","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"pass","samples":"[[1,4]]"},
    {"id":"v2-training","runId":"sort-v2","ablation":"sort-width","split":"training","metric":"misplaced","axis":"pass","samples":"[[1,3],[2,2]]"},
    {"id":"v2-batch-axis","runId":"sort-v2","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"batch","samples":"[[1,1]]"}
  ],
  "evaluations": [
    {"id":"eval-validation","modelDigest":"614eddd59cbd3ce70414cac14a460af171dd59952505ab2e6792067b6e38b8eb","historyId":"v2-validation"},
    {"id":"eval-training","modelDigest":"614eddd59cbd3ce70414cac14a460af171dd59952505ab2e6792067b6e38b8eb","historyId":"v2-training"},
    {"id":"eval-orphan","modelDigest":"fb5c375f8797d102fd1d2506f50c368236c43d58314700bace2b147ca5e6ae29","historyId":"v2-batch-axis"}
  ],
  "decisions": [{"id":"accept-width","acceptedRunId":"sort-v1"}],
  "comparisons": [
    {"id":"validation-only","leftHistoryId":"v1-validation","rightHistoryId":"v2-validation"},
    {"id":"cross-split","leftHistoryId":"v2-training","rightHistoryId":"v2-validation"}
  ],
  "exports": [{"id":"width-review","ablation":"sort-width","split":"validation","metric":"misplaced","axis":"pass"}]
}
```

Check that the accepted decision stays on `sort-v1` even after the changed-config rerun. The validation export keeps both pass-based histories and their original SHA-256 values, while reporting the batch axis and training split exclusions. The validation comparison marks step 2 missing on the right (not zero and not filled from training); the left value of zero remains an observation. The cross-split comparison refuses to return rows despite an equal step 1. Two evaluations resolve to `sort-v2` and its run digest; the orphan stays unresolved despite its history having a run ID.

A history digest hashes the exact UTF-8 text of the `samples` field before parsing; rerendering the same points does not reproduce that digest. The registry also keeps the history ID, run ID, split, metric, and axis as separate fields. The run digest binds the normalized run record (including its ID, config, status, predecessor ID, and model digest). Duplicate model digests across training runs are rejected as ambiguous. The fixture treats the `model` string as the synthetic artifact bytes, not as an upstream artifact or a file to fetch.

<a id="neutral-token-sharing-replay"></a>

## Neutral toy resource-sharing replay

Use this offline replay to inspect how one fictional counting marker is distributed per round. A token here is only that marker; the trace is not an access, identity, or permission record.

Find the local helper under **Bounded experiment decision ledger** in the [fixture index](#verified-fragment-fixtures).

### Check the neutral toy trace

Call `replayNeutralSharing({ seed: 1, participants: ['oak', 'ash', 'elm'], rounds: 120 }, { shares: [1/3, 1/3, 1/3], maxDistance: 0.08 })`. Each round refills a one-token pool, shuffles activation order, and awards the token to the first participant. Participants have no group or location attributes. The result records every activation order and recipient, then compares recipient shares to the frozen uniform reference in participant-list order. The distance is half the sum of absolute share differences. A passing tolerance checks only this fixture, not the validity of the model outside it.

Check that each round contains every participant exactly once, that its recipient is first in that order, and that the counts across all participants sum to 120. Count recipients from the trace, divide by 120 in participant-list order, and compare those observed shares to the separately declared reference. A match does not establish fairness or validity outside the toy.

<a id="offline-experiment-receipts"></a>

## Offline experiment receipt checks

Use these checks when reviewing held records before comparing runs or handing off a draft claim. The inputs are fictional worksheet, desk-queue and other toy records. These checks do not grant permission, inspect a provider, run native simulation, or establish scientific support. A reference in a fixture identifies supplied data; the checker does not authenticate it.

From the repository checkout with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/offline-experiment-receipts.test.mjs
```

The local helper is `skills/research-experiment-execution/scripts/check-offline-experiment-receipts.mjs`. Its inputs are ordinary JavaScript records; only lifecycle return contents use a `Map`.

### Freeze the comparison and preserve its attempts

- **Bounded comparison:** Give `reviewBounded(plan, baseline, attempts)` a two-attempt one-factor plan and baseline using the [existing ledger shape](#capped-one-factor-result-ledger). Pin a matching `target`, `metric`, `evaluator` and `direction` (`min` or `max`); the baseline also needs a finite `value` and a `fixtureCheckRef`. A missing check reference or a reversed direction blocks review before the ledger handles the attempts. The evaluator-mismatched attempt and the failure both spend a slot. Neither displaces the baseline.
- **Parameter grid:** Give `summarizeGrid(plan, captures)` the [existing campaign records](#campaign-replay-and-attempt-retrospective). Preserve the original candidate ID, failure reason, and duplicate-to-original link. Aggregate only unique completed observations that passed the comparison-key check. Zero is a score; an empty eligible set has a null mean.
- **Allocation and follow-up:** `allocationFollowUp(plan, allocation, followUp)` expects a pinned seed, exact A/B counts, metric and two different windows. Count the held allocation rows by assigned arm, not by outcome. If the counts differ, block causal interpretation. Compare the holdout's supplied numeric `observed` and `reference` for the same metric in the follow-up window only. Its roster must not overlap the allocation roster. Report drift as a descriptive difference; it does not rescue the blocked comparison or establish persistent effects.

### Reconcile a computational schedule or handoff

- **Shards:** Give `reconcileShards` frozen inert `modelText` and `configText`, a shard manifest of item IDs, and ordered attempt rows. Each attempt must match both UTF-8 SHA-256 digests. A retry names the immediately preceding failed attempt for the same shard. A failure has no terminal items; a completed shard accounts for all its assigned items, including explicit rejections with reasons. Missing items keep the receipt incomplete, and duplicate terminal IDs are invalid.
- **Queue:** `singleDeskQueue` is a one-server arithmetic fixture. Supply integer arrival and service times, a unit, a seed for schedule provenance, and the declared order for ties. The replay does not randomize arrivals. For two arrivals at minute zero with one minute of service each, the first waits zero minutes and the second waits one.
- **Checkpoint plan:** `checkpointReview` checks integer step boundaries and event times on the same axis. An event strictly between consecutive boundaries is crossed; a boundary event is not. With one save every `saveEvery` completed steps, estimate overhead as the number of saves times the declared per-save cost. Report event and budget blockers separately. Passing this preflight does not verify comparability.
- **Repeat precision:** In `replicatePrecision`, keep each declared scenario slot, its seed, and its valid, failed, or missing status. For binary outcomes use only the count `n` of valid repeats as the denominator for the rate and the plug-in Monte Carlo standard error `sqrt(rate * (1 - rate) / n)`. Leave precision absent when `n < 2`; do not substitute the planned slot count. Missing repeats remain missing on replay.
- **Instrument receipt:** Use the [existing RC receipt checker](#synthetic-experiment-records). The receipt does not establish that a netlist was loaded.

### Keep lineage and open decisions visible

- **Completeness:** `completenessReview` matches the named output and its run ID to the template's run record. The template lists field IDs and which permit `not-applicable`; a reason is mandatory for that status. Keep missing deviation disposition separate from both a wrong output link and an accepted N/A.
- **Lifecycle:** `reviewLifecycle` reuses the [offline return reconciliation](#declared-job-return-and-failure-mitigation). Keep the allocation ID, owner reference and declared budget linked to the snapshots. A final billing declaration (including zero) is not independently verified cost, and an ambiguous teardown does not prove cleanup. Keep both open pending independent evidence. No polling, verification of a real allocation, or resource change occurs here.
- **Iteration and rivals:** `reviewIteration` retains baseline log and result links, the proposed revision, its design amendment reference, the ablation revision, and the ordering of result and threshold-edit timestamps. Keep outdated ablations and post-result thresholds visible at the linked claim; require an amended design rather than treating the claim as confirmatory. `reviewTrials(parent, earlier, additions)` retains parent-linked failures, nulls and rejections on resume. Development-only or combined gains cannot supply confirmatory single-factor evidence. A clean candidate is only ready for independent review.
- **Cross-run registry:** `reviewPinnedHistories(capture, query)` extends the [existing local registry](#local-multi-run-registry) with `historyPins` (history `id`, `protocol`, and checkpoint digests `byStep`) and `checkpoints` (run `id` and expected digests `byStep`). Query by protocol and split; retain the original history and run digests. Evaluation links still resolve by model digest and an orphan stays unresolved. Equal steps do not repair a split or checkpoint mismatch.

**Containment remains open.** This replay neither executes third-party code nor checks enforced egress or storage controls. Supplied fictional records cannot establish isolation or authorize execution.

<a id="offline-experiment-record-reconciliation"></a>

## Offline experiment record reconciliation

Use these checks when you already have local records and need to distinguish declared state from evidence tied to a specific attempt, job, result, or revision. The examples are fictional tile-sorting records. The helpers consume in-memory records only; they do not launch, poll, fetch, deploy, conduct an experiment, or authorize a next action.

### Review the records

| Check | What to supply | What the receipt holds or distinguishes |
| --- | --- | --- |
| `inspectBatch` | Frozen condition IDs, waves, predecessor IDs and seed lists; a total attempt cap; ordered attempt records; separate retry intents. Append any terminal observation with the original attempt ID, condition, seed and evidence locator. | Reuses the attempt ledger for terminal accounting. Resource failures consume capacity, unconfirmed attempts reserve it, and later waves wait for prior seeds to pass. A retry intent sharing an in-flight condition is ambiguous, not a second launch. Terminal observations resolve an attempt without overwriting or charging it twice. A recorded retry must point to its preceding resource failure and, if applicable, the terminal observation that established it. |
| `inspectReturn` | A pinned job ID, image digest, resources and required output names; ordered status records and named local UTF-8 outputs with their own job ID. | Reuses `reconcileReturn` for image, resource and content digest checks; separately rejects inconsistent job identity. A provider-style completion report with absent content or an invalid binding stays discrepant. A full match is locally reviewable, not proof of deployment. |
| `reviewRecovery` | A corrected export revision, incident and response-owner references, a temporary recovery check, affected consumers with export/rebuild revisions, and a preventive action with an owner, check and due day. | Separates temporary recovery, held consumers and preventive closure. Rebuild checks must match the corrected revision; prevention requires its own passing check on that revision even when recovery or rebuilding passed. Due days are supplied fixture ordinals. |
| `reviewAnalysis` | The frozen test specification, run and claim rows supported by `reconcileResults`; optional evidence via `reruns` and `figures` lists (empty when no corresponding records are supplied). | Keeps an omitted null, unrun plan slot and unplanned result as distinct rows. A numeric tolerance match does not upgrade an exploratory result or renew stale interpretation. The figure check compares the displayed count and analysis unit with independent N, and the caption's p value and adjustment label with the adjusted ledger value. It reports the exact offending field locators; it does not compute either statistic. |
| `reviewAmendment` | The existing held-out and iteration records, plus an exact proposal and revision, declared approval of its amendment, a checked ablation outcome, and their declared order around the change. | Missing, stale or late evidence keeps the proposal pending. Matching evidence records the next review decision (continue or exit), not actual approval or implementation. |
| `reconcileCost` | Unique run manifests with usable output counts, and charge rows in one declared integer unit. Tag a row to a run or supply exact amounts per run for a shared charge. | Requires shared parts to conserve their charge; keeps untagged lines outside allocated cost. A per-output rate uses allocated cost and usable outputs only, with `null` for zero usable outputs. |
| `coverGrid` | Unique labels on each planned axis and at most one receipt for each declared pair. | Lists all planned pairs as pass, failed, blocked or missing. Only a passing receipt can supply a finding; missing is not a null result. |
| `inspectStatus` | A current job and baseline job, metric and comparison pins, a capture cap, and ordered status records. The matching local result is JSON text bound by a digest, repeating the job, metric, comparison, step and value. | Preserves earlier matched observations even when the latest is unreconciled. Completion requires matching local evidence; a delta requires a matching baseline at the same step. Two consecutive matched running observations with no step advance are stalled; an unreadable latest source is unknown. Continuation stays blocked at the capture cap. |

### Replay in the checkout

From the repository root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/offline-experiment-record-reconciliation.test.mjs
```

The shared test covers both held and reviewable outcomes. Its records simulate declarations and local consistency only. A passing replay cannot establish who approved a real change, authenticate a receipt, measure live elapsed time, verify an external service, or independently validate a research claim.

<a id="owner-fit-locked-runner"></a>

## Locked two-unit experiment fixture

From the repository checkout root, with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-owner-fit-locked-runner.test.mjs
```

The test uses a private temporary directory. It runs two small in-process calculations on fixed synthetic pairs; it does not spawn commands, install anything, or access a provider. Experiment execution owns this fixture because it freezes run inputs, executes the calculations, records each attempt, and hands off verified output bytes. Checkpoint inspection alone would stop at a resume plan.

1. **Lock and start.** `lockFixture` writes `lock.json`, binding the ordered units, fixed pairs, review stop, runner, and [existing gate checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/assets/independent-work-order-gates.md). The first `advanceFixture` computes paired differences, writes its attempt and an exact SHA-256 receipt, then stops. No second attempt exists yet.
2. **Review and resume.** A separate test step checks the first result and authors a fictional review decision. It binds the lock, next unit revision and action, and exact receipt bytes. The runner issues no review decision. An absent or stale receipt or gate stops the run without writing; an exact denial also stops it. Restore the original receipt rather than replacing it with a new assertion. With a matching review record, the runner summarizes the saved differences without repeating the first calculation.
3. **Inspect the inventory.** `inventory.json` lists byte digests for both attempts, the lock, the receipt, and the gate. The test independently hashes the files and checks that advancing a completed run creates no new attempt. A zero total is a completed output. Changing the second attempt after completion blocks verification.

Every result reports `authenticatedApproval: false`. The review is a fixture record written outside the runner, not evidence of a real human's identity, authority, or consent. This is not a generic workflow engine. Use a private directory and one writer at a time; the files persist across calls, but the fixture does not promise transactional recovery after interruption. A partial or inconsistent record must be inspected, not overwritten by the runner.

<a id="protocol"></a>

## Paired differences fixture

Protocol `paired-difference-v1`. Each synthetic row contains `baseline` and `candidate` integer measurements in the same unit. For each row subtract baseline from candidate. Record the pair count, total difference and arithmetic mean difference in fixture units. This example has three pairs with differences `2`, `-1` and `2`, for a sum of `3` and a mean of `1`.

Use only finite safe integer inputs and no more than 10,000 rows. Reject missing pairs, non-integer values and unsafe intermediate sums. A zero mean is a valid descriptive result, not a statistical test or an execution error. Use the exact input bytes and runner revision for verification. This example has no external dependencies, authorization for live work, or inferential claim.

<a id="recovery-cost-and-simulation-replay"></a>

## Offline experiment records

This guide now points to four focused replays for fictional records. These checks do not release artifacts, authenticate reviewers, verify provider billing, or run a native simulator. The guides give expected fixture results, not receipts from a real run.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay the shared fixture.

### Disruption and recovery

Use the [digest-pinned timeline](#digest-pinned-timeline) to distinguish suspected impact, export verification, checked consumer rebuilds, and preventive closure.

### Run cost

Use the [equal-split statement](#equal-split-statement) to reconcile integer charges before reporting allocated cost per usable output.

### Simulation precision and queue checks

- Use [feasibility and calibration](#feasibility-and-calibration) to keep calibration separate from test and count only valid binary repeats for precision.
- Use [queue events and replications](#events-and-replications) to replay a fixed event schedule, see what a cap stops, and estimate precision from per-run means.

<a id="run-cost-allocation"></a>

## Run cost allocation

### Equal-split statement

Use `reconcileRunCost(sheet)` with a fictional statement and the rule `equal-by-run-id-remainder-first`. Keep charges in integer minor units until calculating rates. Assign a direct charge to its named run. For each shared charge, divide evenly across its named runs, assigning any remainder one unit at a time in lexical run-ID order. Keep each unallocated charge on its own line with a reason; do not spread it across runs.

Require both the observed charge sum and the allocated-plus-unallocated sum to match the statement total. Suppress all rates if the sums do not reconcile. Otherwise report **allocated cost per usable output**, using only allocated units in the numerator and distinct declared usable-output IDs in the denominator. Do not count a usable output under multiple runs. A run or total with no usable outputs has no rate. A reconciled fixture is not evidence of provider billing or of output usability.

In the three-line fixture, run A receives 90 direct units. The 101-unit shared charge assigns 51 to A and 50 to B, even when B is listed first; 25 units remain unallocated. The statement reconciles at 216. A has 141 units for two usable outputs (70.5 per output); B has 50 for one (50 per output). The overall rate is `191 / 3`, not `216 / 3`. Changing the statement total to 215 suppresses all rates.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results.

<a id="seeded-cost-constrained-sweep"></a>

## Seeded cost-constrained sweep

Reconstruct a bounded sweep from fictional, already recorded score and cost pairs. The seed fixes sequence, not outcomes. Replay does not run or schedule an arm, verify record provenance, or approve another trial.

Find the local helper under **Bounded experiment decision ledger** in the [fixture index](#verified-fragment-fixtures).

### Replay a discrete sweep

Call `replaySweep({ seed, arms, cap, maxCost, direction }, observations, checkpoint?)`. The seed generates a fixed order over unique arm IDs. Supply held `{ id, score, cost }` rows in that order. Save the returned `checkpoint` with the original plan; after two records, use it with the new rows starting at trial three. The plan digest guards against plan drift, not against fabricated observations. The next arm is just a record of the ordering. Infeasible observations stay in `points` and spend the cap. The frontier excludes infeasible points and feasible points dominated on cost and score. `best` is the direction-best feasible observation, breaking score ties by lower cost, then by observation order.

Use the declared direction for both frontier and best-row comparisons. The cap limits the number of held trials; `maxCost` is a per-row feasibility threshold, not a second trial budget. Resume with the same arm list in the same order and only fresh observations for the next positions.

The example maximizes score with `maxCost: 6`. The first two rows make the saved prefix; the last two are the held additions.

| Trial | Arm | Score | Cost | Feasible at cost ≤ 6 |
| --- | --- | ---: | ---: | --- |
| 1 | amber | 4 | 2 | Yes |
| 2 | cream | 99 | 7 | No |
| 3 | dusk | 9 | 6 | Yes |
| 4 | elm | 3 | 4 | Yes |

With seed `1`, arms `['amber', 'blue', 'cream', 'dusk', 'elm']`, and a four-trial cap, the third row adds `dusk` to the frontier next to `amber`. After trial four, `dusk` remains best among the observed feasible arms, the budget is exhausted, and `blue` is unobserved. This is not a claim about the optimum over unobserved arms.

<a id="simulation-slot-precision"></a>

## Simulation slot precision

### Feasibility and calibration

Use `reviewPrecision(plan, observations)` to add a feasibility bound and dataset pins to the [existing `replicatePrecision` ledger](#reconcile-a-computational-schedule-or-handoff). Freeze the design seed, each integer setting and its allowed range (1 through the declared limit), the calibration or independent-test label, and the dataset ID. A dataset ID cannot appear in both splits. This checks declared IDs, not whether the underlying data are independent.

Pin every planned slot to a design point and a distinct seed. Keep all slots, including failed and missing repeats and slots at rejected points; observations must match the pinned slot seed and dataset, and an observation for an infeasible point is invalid. Report calibration fits and independent-test results separately. For each cell, use only valid binary repeats in the denominator for the rate and its plug-in Monte Carlo standard error; leave the standard error absent for fewer than two valid repeats.

In the four-cell fixture, setting 1 is calibration, settings 2 and 3 are feasible test points, and setting 4 is rejected by a limit of 3. The test cell at setting 2 has outcomes 0 and 1 plus one missing repeat: its denominator is 2, its rate is 0.5, and its Monte Carlo standard error is `sqrt(1/8)`. The rejected cell retains its slot as infeasible and has no precision estimate. The replay compares supplied records; it does not run a native simulator.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results. The base ledger is exercised by `node --test test/research-experiment-execution/offline-experiment-receipts.test.mjs`.

<a id="synthetic-experiment-receipts"></a>

## Synthetic experiment receipts

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/synthetic-experiment-receipts.test.mjs
```

The fixtures use fictional tile counts, sorting records, and inert frame records. They check what follows from the supplied records, not whether the records are authentic or complete outside the fixture. The helpers do not run experiments, simulate systems, fit models, or grant permission.

### Capped campaign

Reuse `replayCampaign` in `scripts/check-campaign-and-attempt-retrospective.mjs`. Freeze a comparison key, proposed configurations and an attempt cap before reconciling dispositions. An infeasible proposal or duplicate consumes no attempt; a failed attempt does. Keep all dispositions. Rank completed feasible observations only when they match the frozen comparison key. At the cap, the first observed rank is the best *observed* candidate, not proof of an optimum. A score of zero is a valid observation.

### Plan-to-result receipt

The additional checks live in `scripts/check-synthetic-experiment-receipts.mjs`. Pass `reconcileResults` three arrays: `plan`, `runs`, and draft `claims`. Use a common test ID for each plan/run pair. Record the metric, exclusion IDs, fitted terms, covariates, allowed seed strings, and plan locator. A completed run records its actual fields, integer seed, output locator, value and outcome; include an amendment locator if there is one. Give the label reference a kind (`direct` or `proxy`) and locator. Record an independent check's status and locator when performed; do not mark a missing check as passed. Claim rows point to the test ID and exact output, metric, value and outcome.

Review the whole receipt, not just the claims. A completed null at zero, an unrun plan, a failed run, and a positive unplanned result are different rows. Check the planned and actual comparison fields and follow the blocker locators. A value can remain useful descriptively without supporting confirmation. `confirmed-in-fixture` means only that the structured claim matches a completed, unchanged planned row with direct labels and a passing independent check in the supplied records.

### Frame completeness and drift

`checkToyFrames` consumes a prewritten, nonreactive toy trajectory: zero-based frame indices with inert numeric energy values, expected frame count, and declared integrator label, seed, timestep and absolute drift tolerance. The digest covers the ordered `[index, energy]` pairs actually received. The checker lists absent indices and calculates the largest absolute difference from frame zero among captured frames. A known breach rejects the receipt even if other frames are missing. Without frame zero, drift is unknown. Missing frames prevent acceptance even if observed drift is within tolerance; a complete unchanged sequence can verify zero drift in the fixture.

### Deviation impact and iteration

`deviationRegister` retains clerical and assignment rows, including the source locator, reason, owner, next action and affected analysis IDs. An unresolved row blocks its affected IDs. A resolution record names the same owner, a decision (`no-impact` or `resolved-impact`) and a locator. A separate unresolved row can still block the same analysis.

`iterationReceipt` distinguishes a valid held-out null from a technical failure. A defect is reproducible in the fixture only when a distinct recorded observation matches the comparison and failure signature. An architecture change stays pending until the reviewed design amendment, scope decision and planned ablation (with checks) all point to the same revision, and the ablation refers to the held-out comparison. Even then the receipt only marks the record ready for owner review; it does not authorize a change.

<a id="synthetic-experiment-records"></a>

## Inspect synthetic experiment records

From the checkout root, run the focused fixtures with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-training-health-and-run-registry-review.test.mjs
```

The bundled `../scripts/check-training-health-and-run-registry-review.mjs` exports functions that only inspect supplied records. Fixture references such as `fixture:rc-reading` identify test data, not live artifacts. No function runs a circuit, reads a live log, stops a run, writes a registry, or authorizes a promotion.

### Fragment F-620909f71b24b25f

**Instrument receipt.** `rcReceipt(plan, capture)` compares a held fictional RC reading against `expected` using inclusive absolute `tolerance`. Pin `netlistVersion` and `modelVersion` in the plan and in each measured capture. With an expected value of 8 and tolerance of 1, a reading of 10 fails with error 2, while 9 passes. A capture marked `model-absent` skips with no reading or error; the receipt carries the *requested* versions, not proof of a loaded model. `unknown` is separate from absence. A recorded zero is numeric data, not a missing reading. This verifies receipt logic, not circuit extraction, a netlist generator, or native simulation.

**Training health.** `trainingHealth(plan, capture)` uses fixed `start`, `interval`, and `polls`, with a trailing `window` of transitions and a minimum per-transition loss `rise`. Supply `state`, evidence `ref`, and for readable or truncated captures, `rows` of `{ at, step, loss, ref }`. Use finite numbers or the explicit nonfinite tokens `NaN`, `Infinity`, and `-Infinity`. The receipt preserves the observed rows or missing times and has `action: 'none'`.

- A recovered plateau recommends continue. A persistent flat loss with advancing steps recommends review; unchanged step over the trailing window is stalled. An unreadable log is unavailable, not stalled.
- A sustained rise across the trailing window recommends human stop review. A single rise followed immediately by recovery to the preceding loss or lower is an isolated spike (watch), not a stop recommendation.
- An explicit nonfinite sample is a hard failure even if slots are missing. Otherwise, missing slots mean unknown and a capture marked truncated means insufficient telemetry. An absent sample is not a zero.

### Fragment F-995be37e2deb1bf8

**Training health.** The same checker records the exact offending nonfinite sample, the three samples around a confirmed isolated spike, and the received rows and missing times of a truncated capture. The fixtures exercise these separately from the four-way spike, divergence, nonfinite, and missing-telemetry check.

**Local registry.** `appendAttempt(attempts, attempt)` returns a fresh bounded snapshot and rejects duplicate attempt IDs; the caller owns persistence. `registryReview(capture, { metric, revision, split, runId })` reads a schema-version-1 capture with `attempts`, `histories`, `evaluations`, `comparisons`, `trials`, and `events` arrays (unused arrays can be empty). Attempt rows extend the existing local registry's run records with `metric`, `revision`, and `split` pins. Filter attempts by all three pins, including failed attempts. Select a series and linked diagnostics by exact run ID, never by prefix or label. An orphan diagnostic is listed separately; an unknown run ID is absent rather than a found run with empty history. A retained zero sample is distinct from both.

Trial rows bind each unique `id` to `runId`, `sweepId`, `label`, and a finite `proxy`. Group by `sweepId`, even if display labels collide. The proxy never sets promotion. Diagnostic rows have `id`, `runId`, `code`, and `ref`.

The existing local registry replay supplies training-run digests, evaluation lineage, history digests, and split/metric/axis comparison checks. This wrapper adds an exact metric-revision comparison gate. Two evaluations can resolve to the same training-run digest; an unrecognized model digest stays unresolved. Equal steps do not make different splits comparable. These results describe the supplied records, not independent verification of their provenance.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay a local multi-run registry](#local-multi-run-registry)
- [Campaign replay and attempt retrospective](#campaign-replay-and-attempt-retrospective)
- [Read-only experiment status snapshot](#experiment-status-snapshot)
- [Reconcile a declared return](#reconcile-a-declared-return)
- [Rank failures and review mitigation](#rank-failures-and-record-the-selected-control)
- [Inspect synthetic experiment records](#synthetic-experiment-records)
- [Synthetic experiment receipts](#synthetic-experiment-receipts)
- [Bounded experiment decision ledger](#bounded-experiment-decision-ledger)
  - [Checkpointed attempt decisions](#review-the-attempt-ledger)
  - [Seeded cost-constrained sweep](#replay-a-discrete-sweep)
  - [Neutral toy resource-sharing replay](#check-the-neutral-toy-trace)
- [Offline experiment receipt checks](#offline-experiment-receipts)
- [Offline experiment record reconciliation](#offline-experiment-record-reconciliation)
- [Recover a held export using a digest-pinned timeline](#digest-pinned-timeline)
- [Reconcile an equal-split run-cost statement](#equal-split-statement)
- [Review feasible simulation slots and separate calibration from test](#feasibility-and-calibration)
- [Replay capacity-one queue events and replications](#events-and-replications)
- [Locked two-unit experiment fixture](#owner-fit-locked-runner)
