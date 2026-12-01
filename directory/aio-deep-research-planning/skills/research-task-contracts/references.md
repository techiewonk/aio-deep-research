# research-task-contracts references

Worked examples and method guides for the research-task-contracts skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="approved-design-task-graph"></a>

## Approved design to delivery graph

Use this handoff to turn structured, approved design declarations into input for the [delivery graph checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-delivery-graph.mjs). It checks coverage and dependencies; it does not run the units, perform their acceptance checks, or grant approval.

### Inputs

Keep the exact approved UTF-8 JSON bytes and obtain their lowercase SHA-256 from a trusted approval record independently of the handoff. Do not calculate the expected digest from the input you are trying to verify. Even whitespace changes to the design require a new trusted pin. The checker compares bytes against the pin; it does not authenticate the approver or verify their authority.

Pass that digest as the sole argument to [`check-approved-design-task-graph.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-approved-design-task-graph.mjs). On stdin, pass a UTF-8 JSON object with exactly two fields:

- `approvedDesignBase64`: standard, padded Base64 of the design bytes, without whitespace.
- `addedPrerequisites`: candidate-only links. Use `[]` for the approved baseline. A row `{"unitId":"import","prerequisiteId":"analyze"}` makes `import` depend on `analyze`; in the example below it introduces a cycle. Remove that row to diagnose the repair without changing the approved bytes. The overlay can only add links between declared units; it cannot replace approved dependencies, requirements, checks, or waiver terms.

The envelope is limited to 128 KiB and the decoded design to 64 KiB. The design may have up to 128 units, 256 requirement IDs, 256 total checks and 256 added links. JSON object keys must be unique and fields must match the schema exactly. Identifiers are case-sensitive, at most 80 characters, start with an ASCII alphanumeric character and contain only ASCII alphanumerics, `.`, `_`, or `-`.

### Design declarations

`schemaVersion` is `1`. For `kind: "invariants"`, declare `requirementIds` and `units` as in the example, but omit `collection`. Every declared requirement is mandatory, even if no check maps to it. Each unit declares one or more checks with globally distinct check IDs, the applicable declared requirement ID, an observation, and an expected result. Durations and write paths use the delivery graph's analysis format; `writePaths` may be empty for read-only units.

For `kind: "archived-data"`, the approved baseline must have `import` followed by `analyze`. Both units have their own checks. Collection is not a task in this case: it must be explicitly `waived` with reason code `existing-snapshot`, nonblank rationale and a snapshot ID. `optional` is not a waiver. The script validates the declaration, not the snapshot's existence, provenance or fitness.

Example synthetic design:

```json
{
  "schemaVersion": 1,
  "kind": "archived-data",
  "requirementIds": ["REQ-import", "REQ-analyze"],
  "units": [
    {
      "id": "import", "prerequisites": [], "durationMinutes": 4, "writePaths": [],
      "checks": [{"id":"CHECK-import","requirementId":"REQ-import","observation":"Count staged rows","expected":"2"}]
    },
    {
      "id": "analyze", "prerequisites": ["import"], "durationMinutes": 7, "writePaths": [],
      "checks": [{"id":"CHECK-analyze","requirementId":"REQ-analyze","observation":"Sum staged counts","expected":"7"}]
    }
  ],
  "collection": {
    "status":"waived", "reasonCode":"existing-snapshot", "reason":"A frozen two-row snapshot already exists.",
    "snapshotId":"synthetic-snapshot-1"
  }
}
```

Example command from the checkout root (POSIX shell; `APPROVED_DESIGN_SHA256` comes from the trusted approval source):

```sh
node -e 'const fs = require("node:fs"); process.stdout.write(JSON.stringify({approvedDesignBase64: fs.readFileSync(process.argv[1]).toString("base64"), addedPrerequisites: []}));' ./approved-design.json |
  node skills/research-task-contracts/scripts/check-approved-design-task-graph.mjs "$APPROVED_DESIGN_SHA256"
```

### Results

- `0`: `analysis-suggested`; read `diagnostic.suggestedOrder` for the candidate order.
- `1`: `blocked`; `diagnostic.missingCoverage` lists unmapped mandatory requirement IDs separately from `diagnostic.cycleBlockedTaskIds`, which includes tasks blocked downstream of cycles. Resolve both before relying on an order. An acyclic graph with missing coverage can have a structural `criticalPath` estimate, but still has no suggested order. A cyclic graph has no critical path.
- `2`: `invalid-input`; no derived graph is emitted. Check the pin, input schema, or local availability of the graph checker.

`approvedDesignSha256` identifies the immutable declarations. `graph` is the analyzed v2 checker input, and `checkLinks` maps each stable check ID to a unit, requirement and zero-based index in that unit's `acceptance` array. Compare `graph.requirements` and `checkLinks` across dependency repairs; they should not change when removing a candidate edge.

Focused tests from a repository checkout (not shipped as part of the skill):

```sh
node --test test/research-task-contracts/scripts/check-approved-design-task-graph.test.mjs
```

<a id="bounded-research-change-planning"></a>

## Plan a bounded research change

Use alongside the [task contract](SKILL.md). This guide produces reviewable plans and compares supplied synthetic records. It does not inspect a checkout, read restricted material, dispatch work, or establish permission. Keep expected results separate from observations.

### Return a brief, not an attempted run

For an explicit **polish-only** request, return a standalone brief another person could reuse: `objective`, `deliverable`, `authorized scope`, `prerequisites and exact pins`, `proposed observations`, `stop conditions`, and `open questions`. Do not open even a named input, execute the draft, or contact a receiver. A reference to a restricted collection is a label, not a grant. For example: “Polish a brief for checking column labels. Now: edit the supplied request only. Deferred: all collection access and checks. Required before an execution handoff: independently supplied schema and input revisions, scoped read authorization, a synthetic control, and a named reviewer. Stop immediately at an access boundary or after ten minutes of drafting. Receiver readiness: not assessed.” Leave missing pins blank and name the activity they block. A direct execution request instead goes through the normal scope and permission check; do not silently recast polish as execution or vice versa.

### Map needs to evidence and seams

Ask first what problem the artifact solves and who would observe the result. For an export, ask for the stable fields, order, and downstream consumer; for a defect, ask for the pinned failing example and unchanged invariants; for a compatibility change, ask which old callers must still work. Record `goalId → requirementId → criterionId → fixture observation + expected result`. Keep IDs across editorial changes and version criterion definitions when behavior changes. Track optional ideas and non-goals separately; no optional idea can satisfy a mandatory link. Use the [coverage trace](#criterion-closure-coverage-trace) for case receipts and the [delivery graph](SKILL.md#check-a-proposed-delivery-graph) for order and coverage.

* `G-reconcile → R-export → C-export`: a reviewer needs to reconcile counts. The first increment is a local export from two fabricated records: expect the required header, two unique rows in stable order, and the same total as the source fixture. A dashboard is a proposed solution, not evidence or a prerequisite. Styling and network access remain out of scope. Reject a map that only says “dashboard exists,” or that counts a styling check toward `R-export`.
* `G-repeat → R-order → C-repeat`: two enumerations of the same toy rows currently export in different orders. Pin the input, exporter and failing observation. Propose sorting by the stable key in the exporter only; on both enumerations expect identical ordered output and the original count and numeric values. A runtime modernization remains a non-goal. Do not manufacture a baseline failure if none was observed; mark the before check planned or blocked.

For a change that crosses seams, use **supplied local inventory facts**. Cite a revision and relative file plus symbol per seam; distinguish inspected declarations supplied to the planner from a proposed edit. Use explicit prerequisites and a baseline/target assertion per affected requirement. Unknown seams are open questions rather than invented citations. Example for the fictional inventory `toy-r7`:

| Order | Supplied seam | Planned change and observation |
| --- | --- | --- |
| 1 | `fixtures/receipt-old.json` and `schema/receipt.json#count` | Pin old-format fixture and compatibility assertion first. Record the decision: keep the old field readable for one version rather than tidy the schema at the cost of old receipts. |
| 2 | `lib/load.mjs#readReceipt` | Adapt the loader to normalize old `count` and new `itemCount` to the same value. Baseline: the new fixture is rejected; target: both fixtures yield `2`. Keep fixture identity constant. |
| 3 | `lib/interface.mjs#getReceipt` | After the loader, define the outward field and preserve the promised alias in the compatibility path. Compare both paths against the same normalized value. |
| 4 | `lib/report.mjs#printReceipt` | After the interface, render the same count on both inputs. Link this assertion to the same requirement as the loader and interface. |

Inspect the initial blueprint for omissions: a shape-only test or a new-format-only success leaves old input behavior unchecked. Withhold the proposed handoff until the missing assertion is named; record the migration and decision before the ordered edits, without claiming they ran. For a parsing-only defect, this same form can consist of a pinned malformed delimiter fixture, one loader edit, the expected parsed value and a separate unchanged-valid-input assertion. Hand off the scoped list, open blockers, fixture pins and planned checks; actual authority is separate.

For a **compatibility brief**, explain both user experiences in plain language: “An older reader can still get `count`. A new reader sees `itemCount` with the same value.” Inventory the schema declaration, new outward path, and retained old path, each with a revision and symbol in the supplied inventory. Require an explicit old name and mapped old path, not just the phrase “backwards compatible.” Mark the brief blocked if either declaration is missing, or if no expected old-path observation is stated. This is a check of the brief, not proof that either path works.

### Add constraints and decisions to the handoff

* **Tool design before implementation planning.** Compare alternatives against the goal, note rejected options and why, and pin the selected brief. For a toy annotation importer, choose a local structured ledger (fewer disclosures; deterministic replay) over a shared annotation service (easier concurrent editing; exposes more data and needs a frozen export to replay). The success condition is deduplication by stable key; automated exclusion is a non-goal. Validate malformed input before any ledger change; the planned assertion is that rejected input leaves the exact before-state bytes unchanged. Stop before implementation planning until the responsible owner’s scoped decision applies to the selected revision and action. A general go-ahead or sign-off on a different alternative is not enough.
* **Action triage.** Record what would change, who could be affected, recovery and uncertainty before proposing an action. A disposable local preview can be listed as eligible within current scope (preserve the original). Replacing the only source is held for an explicit destructive-action decision and a credible recovery plan; prefer a separate copy. A public submission is held at the external boundary for separate destination- and payload-specific authorization; this guide never submits. Uncertain recovery or impact means stop and ask the decision owner. A matching record never authenticates that owner or expands scope.
* **Resource baseline.** Record observations with units, method, input, runtime and configuration revisions; record design targets and hard caps in separate fields. Example: toy `input-a` / `runner-r1` / `conf-a`, observed peak `48 MiB` (maximum reported resident set for fixture run), hard cap `64 MiB`, latency target `200 ms` at p95. With `input-b`, preserve the historical measurement but mark it stale and require review or remeasurement before relying on it. Do not reinterpret an observation as a target or cap. Changed runtime, configuration or measurement method also triggers review.

### Add ordered reviews only when the pieces require them

Use the [instrument revision replay](#instrument-revision-dependencies) for input change propagation, the [independent work-order gates](#independent-work-order-gates) for recorded decisions, and the [review packet](references-2.md#synthetic-task-contract-review-packet) for withholding a batch despite matching bytes. Add the following when review has multiple stages or when the next piece requires feedback:

* Declare `spec review → quality review → next piece`. Each review names its kind, piece ID, candidate revision, dependency pins, designated reviewer, and outcome. For quality, require a current spec pass even if quality evidence arrives first. A spec pass at `p1/r1` with quality pending holds the next piece. On `p1/r2` mark both prior dispositions historical, including the earlier pending state. Reopen review only where candidate or dependency pins changed; an independent appraisal remains current.
* For a feedback hold, define the exact question and expected responder when planning the piece. Stop after that piece. Record a reply ID only if it answers that question and names the current piece and revision; record the responder and disposition. A byte-valid checkpoint, generic acknowledgement, or reply to a different piece leaves the next piece held. A current, satisfactory reply makes the record eligible for the separate authority check, not for automatic dispatch.

### Keep item results and output links separate

For an outline worklist, assign one stable row per question and group only the rows eligible for the same bounded batch. Pin the batch and the result schema. Track uncertainty in each row rather than merging responses into one summary. Use `checkOutlineResults` from the [in-memory helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-bounded-research-change-planning.mjs) for the bounded English fixture profile below. It does not start batches or certify the correctness of a result.

* Input: `{displayLocale, items, batches, results}`. `items` contain `{id, question, batchId}` and `batches` contain `{id, revision, review}`. `review` is `null` or `{revision, outcome}`; only current `approved` counts as a recorded batch decision. The profile fixes results to schema `2` and language `en` independently of display locale. Each result has `{itemId, batchRevision, schemaVersion, language, outcome, uncertainty, evidenceRef}`. `outcome` is exactly `supported`, `unsupported`, or `inconclusive`; `uncertainty` is exactly `low`, `medium`, `high`, or `unknown`. `evidenceRef` is an opaque ID, not free text or a path. The profile uses English controlled values; it does not detect the language of arbitrary prose. If adding prose fields, require a separate locale review bound to the exact field values before counting those rows.
* Replay idea: set display locale to `fr`. Supply one current reviewed row, one old-schema row, one row missing `uncertainty`, and one row in an unreviewed batch. Only the first counts in `completeCount`. Replace its `outcome` with `étayé` while leaving metadata `en`: it no longer counts. An absent field, duplicate result or stale batch revision does not clear a row. `complete-by-record` means only that the supplied fixture contract passes; the review declaration is not authentication or actual approval.

For output navigation, maintain distinct document roles (for example `index`, `methods`, `report`) and two different edge types: references for finding documents and consumption for revision impact. Use `checkOutputMap({hubId, nodes, references, consumptions, revisions})`. `nodes` have `{id, role}`; `references` have `{from, to}`; `consumptions` have `{consumer, input, atRevision}`. `revisions` maps input IDs to current revisions; an input may be a document or a separate declared source. Review the returned orphan IDs, missing directions and reopened IDs as separate lists. For example, two reports link to a methods note but the index lacks a direct link to the note; a third report has no route from the index. Flag both omissions even if the methods note is indirectly reachable. In a second fixture, only one of two briefs consumes revision `r1` of a source now at `r2`; reopen that brief (and any actual consumers of that brief), not a document that merely links to it.

### Derive an exercise supplement without editing its plan

Use `deriveExerciseSupplement(planBytes, proposals)` to fill gaps in a reviewed synthetic tutorial plan only. Pass compact `JSON.stringify` bytes for `{schemaVersion:1, modules:[{id, sourceRefs, exercise}, ...]}`. Existing `exercise` values are opaque and copied without editing; only `null` is a gap. Each proposal has `{moduleId, sourceRef, prompt, expected, verification}`. Use an already declared module source reference and a bounded, locally observable verification. For example, from a toy note showing `2 + 3`, ask the reader to total two provided counts, expect `5`, and compare it against the note's table. Do not treat a source ID as proof that the exercise follows from the source: a reviewer checks support against the supplied excerpt. The helper returns derived bytes, added module IDs and the input digest, not a write operation. Compare the original buffer with a saved copy and compare the existing exercise in the derived plan verbatim (including spaces and newlines for strings). A proposal to replace a populated exercise or use an unbound citation is rejected, not silently repaired.

<a id="bounded-research-handoff-replay"></a>

## Check a bounded research handoff

Use this local replay to decide what a proposed plan may list in parallel, which returns are still unresolved, and what a human must verify before resuming. All records, revisions, file names, and observations are synthetic. The replay does not dispatch tasks, edit declared paths, install a gate, restore an archive, operate a reference manager, or grant authorization.

### Run the replay

From the repository root, run `node --test test/research-task-contracts/bounded-research-handoff.test.mjs`. The source-checkout test pins the SHA-256 of the first-party record serialized by `JSON.stringify`: `96021cc1a733d1b5c91b32b8841776beb1200104fff8eb80ecdcec2e2b4c4b9a`. Each acceptance unit has separate `original` and `consolidated` assertions keyed by its criterion hash. The five identical delegation consolidations replay the same collision and missing-return cases.

### Keep proposed work separate from returned evidence

1. Supply the [bundle checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-bounded-research-handoff.mjs) with a bounded in-memory task list: stable ID, owner, context, prerequisites, estimate, declared writes, and expected evidence ID. Keep marked critical work inline with the lead. A new context needs a stated reason and an independently startable, read-only verification role; a stated reason is not itself evidence of independence.
2. Pass `planDelegation`'s `bytes` unchanged to the existing [delivery graph checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-delivery-graph.mjs) in `--analyze` mode. The hash ties its report to the graph bytes. A collision withholds proposed waves. If both writers are needed, explicitly order their work, then recheck. A different path can remain independent. The graph checker does not validate actual write scope.
3. Pass that report, the selected plan, the current revision, and the return records to `reconcileDelegation`. Each selected task needs exactly one return with the expected owner and evidence ID, current revision, and a stated observation. When a change needs review of the combined revision, set `combinedReviewId` in the original plan and make that read-only reviewer depend on every writer. The reviewer must be distinct from those writers and return an accepted observation for the current combined revision. Missing, duplicate, stale, and unbound returns cannot clear synthesis. The positive result means `ready-for-local-review`, not integrated or finished.

### Escalate the rule, not the keyword

Replay the exact required-evidence predicate on a failing fixture and a passing control. The deterministic missing ID can nominate a specific gate. A warning triggered by the word “omitted” in “No samples were omitted.” is a seeded judgment-dependent false positive: retain a manual reviewer and do not nominate a gate from that warning.

### Resume only against current observations

Record the human owner, prior preview, latest observation ID and state, and expected postcondition. Bind confirmation to the latest observation. After an interrupted mock restore, keep the record paused until the staged copy is observed to match its inventory. Preserve the untouched pre-restore copy as the reversible fallback; the record does not apply it. When the mock selection changes, rebuild the preview from a fresh read, obtain new human confirmation, and record a distinct after-state observation matching the stated postcondition. Stale confirmation, an intended result, or a postcondition observed against an earlier read does not clear the pause.

<a id="criterion-closure-coverage-trace"></a>

## Criterion closure coverage trace

Use this trace to distinguish a criterion with no declared case from a linked case with no observation. A matching output hash proves neither that a case ran nor that an observation still applies to the current criterion. An orphan case is visible but cannot cover any criterion.

### Inspect pinned evidence locally

Run `node --test test/research-task-contracts/scripts/check-criterion-closure-coverage-trace.test.mjs` from the repository root to replay the synthetic fixture. This runs assertions on records, not the cases described by those records.

The companion library [`traceCriterionCoverage`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-criterion-closure-coverage-trace.mjs) accepts `{ planBytes, planSha256, candidateBytes, candidateSha256, receiptBytes, receiptSha256 }`. Supply each record as a Node `Buffer` and obtain the expected SHA-256 pins independently of the bytes being checked. Each buffer must contain 1–16,384 bytes. Plan and receipt records use compact UTF-8 `JSON.stringify` encoding with `schemaVersion: 1`, no BOM, duplicate keys, or trailing newline. Candidate bytes are opaque and are hashed exactly, including any trailing newline. Each list accepts at most 32 rows.

- `plan.criteria` gives each criterion a unique `id` and a nonempty `definition` containing its expected behavior. The criterion digest hashes the exact UTF-8 bytes of the definition, with no trimming or normalization.
- `plan.cases` gives each case a unique `id` and a declared `criterionId`. Use `null` to record an orphan. An unknown criterion ID is an invalid link, not an orphan. Use a new case ID when the check itself materially changes; this library does not inspect case code.
- `receipts.receipts` contains at most one observation per declared `caseId`: `criterionId`, `criterionSha256`, `candidateSha256`, and `outcome` (`pass` or `fail`). Missing receipts are not assumed to pass. A receipt cannot create or replace a plan link.

A linked case is `unrun` if no receipt was supplied, `stale` if the receipt names a different criterion ID, definition digest, or candidate digest, and otherwise `evidenced` or `failed` according to the recorded outcome. A case with no criterion link stays `orphan`, even if a receipt exists. A criterion is `uncovered` with no cases, `open` with at least one linked case that lacks current passing evidence, and `evidenced` when all its linked cases have current passing receipts.

Review `openCriterionIds` and the individual case rows before any disposition. `refreshCaseIds` identifies stale linked receipts that need fresh independent evidence; the library does not request or run the checks. Pins verify byte integrity, not who wrote the receipt or whether the check is sufficient. An `evidenced` row is not closure, adoption, or release authorization.

### Two separate acceptance checks

| Check | Pinned fixture and expected trace |
| --- | --- |
| Original coverage | Three declared criteria: preserve zero, preserve missing values, and include a units label. The zero case has the only passing receipt. The linked missing-value case is `unrun`, the units-label criterion is `uncovered`, and the preview case is `orphan`. |
| Consolidated revision | Change only the zero criterion's tolerance from `0.10` to `0.05`; keep its ID, candidate bytes, and receipt bytes unchanged. The zero receipt becomes `stale` due to the changed definition digest and is the sole refresh candidate. The linked missing-value case stays `unrun`. |

<a id="experiment-interface-plan"></a>

## Pre-coding experiment interface plan

Map the approved experiment inventory to proposed file/function signatures before asking for coding approval. Use the adaptation path for a reviewed local baseline (record its exact revision and the parts to change) and the new-code path where there is no accepted baseline. Both paths need explicit experiment-to-module mappings. Do not omit an experiment to make a plan pass: keep it in its affected slice with `modules: []` until it has a mapping.

### Check declarations without running them

Use `checkExperimentInterfacePlan(bytes, expectedSha256)` from [the local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-experiment-interface-plan.mjs) with a trusted preinstalled Node.js runtime. Pass a `Buffer` of compact UTF-8 `JSON.stringify` bytes (no trailing newline) and the independently recorded SHA-256 of the reviewed record. Do not compute the expected pin from a newly received record and accept it without review. A pin mismatch or malformed record throws; a valid but blocked plan returns findings.

```json
{
  "schemaVersion": 1,
  "slices": ["report", "docs"],
  "modules": [
    {"file": "score.mjs", "name": "score", "slice": "report", "parameter": "rows", "inputShape": ["n", 1], "returnShape": ["n", 2]},
    {"file": "report.mjs", "name": "consume", "slice": "report", "parameter": "scores", "inputShape": ["n", 3], "returnShape": ["n"]}
  ],
  "experiments": [
    {"id": "e-score", "kind": "new-code", "slice": "report", "modules": ["score.mjs#score", "report.mjs#consume"]},
    {"id": "e-control", "kind": "new-code", "slice": "report", "modules": []}
  ],
  "edges": [{"from": "score.mjs#score", "to": "report.mjs#consume"}],
  "environment": [{"id": "data-access", "slice": "report", "status": "pending"}]
}
```

The checker reports both signatures, an `unmapped-experiment` for `e-control`, a `shape-mismatch` from `score.mjs#score` to `report.mjs#consume` for `scores` (`["n", 2]` supplied vs `["n", 3]` expected), and `unapproved-environment` for `data-access`. `report` stays blocked until each finding is resolved; `docs` has no blocker in this declaration. For an adaptation feeding new code, declare `kind: "adaptation"` on the loader experiment and `kind: "new-code"` on the scorer experiment. An edge with `[2, 3]` from the loader feeding `[2, 4]` at the scorer blocks the scorer's slice. Fixing the dimensions does not approve a pending data-access check.

- Records are limited to 16 KiB and 32 entries per list. Use unique lowercase IDs, slash-separated lowercase relative `.mjs` paths, and `file#function` references. An experiment may only name modules in its own slice; edges can cross slices. A proposed signature has one named input and one return. Each shape has one to four dimensions, each a positive integer up to 1024 or the literal `"n"`. Shape comparison is exact by rank and axis; `"n"` is not a wildcard. Each destination parameter has at most one producer.
- List the required runtime, dependency, data-access, and run checks for the actual scope. Keep each check `pending` unless a reviewer has approved it for that exact environment and proposed revision. Keep authorization records separately: the checker does not discover missing checks or authenticate an `approved` label.
- Match the inventory and edge list to the approved experiment scope in review. The checker checks only supplied declarations; it does not resolve module paths, verify code against signatures, discover omitted experiments, or infer transitive dependencies. `clear-by-declaration` is not permission to start coding or a claim that an experiment ran.

### Reconcile evidence separately

Use the [revision-bound slice evidence check](#revision-bound-slice-evidence) with separately pinned plan and receipt records. For example, two independent synthetic fixture slices can have current passes for `r-load` and `r-score`. A third requirement, `r-control`, still has no owner. A passing scorer receipt from an older revision is superseded; it cannot substitute for a missing current receipt. Passing an isolated fixture does not clear a blocked experiment interface or grant coding approval.

Use only bounded first-party synthetic fixtures and explicitly selected, trusted preinstalled tools. No browser is needed for these declarations. If a separate browser fixture is proposed, keep it opt-in and require a fresh disposable profile and enforced offline operation with synthetic URLs only; never use an existing session or a live page.

<a id="held-task-lifecycle"></a>

## Replay a held task

A dispatch, acknowledgement, or reminder does not satisfy an output contract. Keep the task outstanding with its contracted due date until current reviewed artifact evidence matches, or stop when its attempt budget is exhausted.

From a checkout root, run `node --test test/research-task-contracts/scripts/check-held-task-lifecycle.test.mjs`. The original synthetic case is a three-mark tally with one recorder, a separate checker, no external dependencies, a fixed due date, and two attempts total (initial dispatch plus one retry).

| Replay | Expected result |
| --- | --- |
| Dispatch, acknowledge, request a later date, send a trailing reminder; no artifact | `outstanding`; the original due date is retained and the unapproved request is recorded as rejected. |
| Fail the initial attempt, retry once, fail again, request another retry | `stopped-at-cap`; two attempts started, two failures, no active attempt. Matching artifact bytes or an earlier passing review do not lift the stop. |
| Observe the expected bytes on an active attempt | Bytes alone leave the task `outstanding`. Only a passing review tied to that contract, revision, attempt, artifact, check and reviewer yields `review-evidence-matches`. |

### Inputs for local replay

Use `replayHeldTask` from the companion `scripts/check-held-task-lifecycle.mjs`. It does not read files, execute evidence, or dispatch work. Supply `contractBytes` with `contractSha256`, and `logBytes` with `logSha256`. Supply `artifactBytes` if observed and `reviewBytes` with `reviewSha256` if reviewed. Obtain each expected pin independently of the record being checked; do not hash incoming records to create their expected pins. Record inputs use compact UTF-8 JSON with no trailing newline, duplicate keys, or BOM. Each record and the artifact are limited to 16 KiB.

- Contract version 1 (`schemaVersion: 1`): task `id`, integer `revision`, `owner`, `reviewer`, `objective`, calendar `dueDate` (`YYYY-MM-DD`), `maxAttempts: 2`, `artifact`, `subjectSha256` for the expected artifact bytes, and `check`.
- Log: the `contractSha256` and up to 16 ordered `events`. Event `type` is `dispatch`, `acknowledge`, `remind`, `reschedule`, `attempt-failed`, or `retry`. Only `reschedule` takes an additional field (`dueDate`). This replay has no approval channel: every reschedule is rejected. Route a proposed change to the contract owner for a separately authorized revision. Rejected events are identified by zero-based log index.
- Review: `contractSha256`, `task`, `revision`, `attempt` (1 or 2), `artifact`, `subjectSha256`, `check`, `reviewer`, and `outcome` (`pass` or `fail`). A report separates byte matching from review matching; a missing, changed, stale, or failed observation cannot attest completion. Keep the contract pin and active attempt in the handoff so the next reviewer knows which evidence to ask for. At the cap, escalate to the owner instead of retrying.

This checks local record consistency. It does not authenticate a reviewer, establish the quality of a check, authorize a reschedule or retry, or grant approval or closure.

<a id="independent-work-order-gates"></a>

## Independent work-order gates

Use this check when a workflow has separately reviewed work orders and local checks that do not depend on either order. A passing check is evidence, not a release decision. A pending decision on one order does not hold an unrelated check.

### Record the boundary

- **Plan:** `schemaVersion: 1` and `workflowSha256` pin the workflow revision. Each `workOrders` row names `orderId`, `revisionSha256`, `actionSha256`, and the complete set of `checkIds`. Pin the exact reviewed action scope (including any destination or payload that matters) before assembling the record. Change the action digest when that scope changes.
- **Checks and receipts:** Each `checks` row names `checkId`, its selected `toolId`, `revisionSha256` for the check specification and its inputs, `evidenceSha256` for the expected evidence, and `scope` (`work-order` or `independent`). Do not mark a check independent if it requires any order's output or decision. A receipt repeats the four check pins and records `status: pass` or `fail`. Only a matching passing receipt satisfies a requirement. An omitted receipt is `missing`, and a receipt with different pins is `stale`.
- **Declared decision:** A `releaseDecisions` row names its `decisionId`, `orderId`, `outcome` (`approved` or `denied`), `workflowSha256`, `orderRevisionSha256`, `actionSha256`, and the complete set of four-field check pins in `checks`. Compare sets, not their ordering. No other order or check can inherit the decision. Omit the row when no decision has been recorded.

Call `checkIndependentWorkOrderGates(plan, selectedNativeToolIds)` from `scripts/check-independent-work-order-gates.mjs`. Supply the selected existing local tool IDs separately from the plan; tool IDs are labels, never commands. The checker compares declared records, not the original artifacts or the identity or authority of the decision maker. It does not run checks, verify tool installation, dispatch work, or release anything. Shared order checks and dependency graphs are outside this slice.

### Read the result

`approval-bound` means an exact approval is on record and every required receipt passes. `awaiting-decision` remains possible even if every receipt passes. `stale-decision` means the recorded decision does not match the current workflow, order, action, or check pins. `checks-not-satisfied` means the approval matches but at least one receipt is missing, failed, or stale. An exact denial appears as `denial-recorded`. None of these states grants permission or records an actual release.

Independent checks are reported separately: a current pass is `pass-recorded`; otherwise they stay `eligible` for local checking. In the synthetic fixture, the inventory order has a bound approval, the manifest order has a passing receipt but still awaits a decision, and the labels check remains eligible without having been run.

Run the standalone synthetic test from the repository root with `node --test test/research-task-contracts/scripts/check-independent-work-order-gates.test.mjs`. It uses Node's built-in SHA-256 on fixed strings and no live tools beyond Node, external inputs, or transfers.

<a id="instrument-revision-dependencies"></a>

## Revalidate work after an instrument revision

When an approved measure changes, preserve the old records for audit, but do not treat them as current. Reopen collection and downstream analysis; leave an independent literature appraisal complete if its own inputs are unchanged.

### Synthetic replay

The fixture represents a public aggregate survey with two made-up areas and no respondent records. The proxy changes from counts of yes responses about walking to a clinic to counts about taking a bus to a clinic. Neither proxy is validated, and the fixture supports no health inference. The replay checks dependency bookkeeping, not the adequacy of either measure.

- **Before feasibility review:** the access screen holds the handoff, collection waits for feasibility, and analysis waits for collection. The unrelated appraisal can still be selected for review.
- **Reviewed v1:** a separately recorded mock decision is bound to the v1 proxy and feasibility declaration. The seeded collection and analysis receipts are current only for their recorded dependencies. A proposed handoff alone is not a review decision.
- **Proxy v2, review pending:** replacing only the proxy leaves the old collection and analysis receipts stale. A v1 approval or feasibility review does not apply to v2, even if copied into the worklist. An explicitly pending v2 decision still blocks the chain. The independently completed appraisal remains current.

### Verify in a source checkout

From the repository root, with Node.js 22 or newer:

```sh
node --test test/research-workflow-routing/instrument-revision-dependencies.test.mjs
```

The fixture uses separate SHA-256 pins for the original and revised proxy bytes, the feasibility declarations, and the synthetic receipts. Checkpoint replay is bound to the original checkpoint bytes: a changed artifact yields `revalidation-required`; a mismatched receipt or unparseable worklist is rejected without a resume report. The feasibility checker rejects hash mismatches, malformed UTF-8, duplicate keys, and out-of-schema declarations. The readiness selector is exercised with fixture-generated worklists; its proposed selection is not authentication or authorization.

To resume real work, return to the instrument and feasibility owners for a decision covering the new revision. Recheck whether existing data are suitable or collection needs to be repeated, then rerun and verify dependent analysis against the new collection record. Keep the old decisions and receipts as history; do not re-pin them to make the checks pass. Leave any validity claim open until supported separately.

<a id="local-planning-preflight-and-handoff"></a>

## Local planning preflight and handoff

Use the [planning review checks](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-planning-review.mjs), [preflight checks](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-planning-preflight.mjs), and [screening import checks](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-screening-import.mjs) from the [task contract](SKILL.md). Pass only supplied records. These checks do not discover paths, read named data, run models, schedule or execute work, write a ledger, or grant authority. Pinned inputs are buffers paired with the intended baseline's lowercase SHA-256. JSON records use compact JSON serialization. A matching digest checks bytes, not provenance or reviewer identity.

### Draft the brief and verification map

- `portableBrief` takes an explicit `mode`, objective, deliverable, required input metadata (`id`, `label`, `restricted`), a `Map` of input IDs to revision pins, and `timeboxMinutes`. For `polish-only`, it returns a brief limited to editing the supplied request. Missing metadata pins are listed; even a present pin does not permit opening a named input. Apply the returned time and access stops when drafting; they are not a running timer. Other modes are routed to scope review.
- `verificationMap` takes goals (`id`, `need`), requirements (`id`, `goalId`, `outcome`, `priority`), and candidate increments (`id`, `requirementId`, `change`, `access`, `size`, `kind`). Classify named solutions as `proposed-solution` so they are visible assumptions rather than criteria. For a `required` requirement, the smallest supplied `offline` increment is selected; ties retain input order. An `increment` needs a stable `criterionId`, `testId`, and pinned `fixture`. The helper does not derive needs or estimate sizes from prose. Optional UI and non-goals never enter the required trace.
- `compareFixture` compares separately supplied observations against a fixture's `revision` and `expected` value. For a regression, add a `before` value that differs from `expected` and a `preserve` value that must match both invariant observations. `matches` describes the supplied observations only; it does not report a test run. For example, an order-only export change must preserve the input counts while fixing row order.

### Plan a local change

Pass `changePlan` a `repository` inventory (`revision`, `files` with `id`, relative `path`, and `symbol`), a requirement ID, an owner, and steps (`id`, `role`, `file` ID, `action`, and predecessor IDs in `after`). Migration steps follow compatibility check → migration → loader → interface → report. The migration decision states what is kept and deferred, why, and the pinned old fixture and expected old value. A compatibility step must give the `old-input-value` assertion with that exact fixture ID, revision, and expected value. A shape or new-input-only check does not fill the gap. A parsing defect can instead link a failing baseline and target assertion to a specific loader step via `parserRegression` (`file`, `fixture`). Neither check runs the target application.

A missing compatibility assertion withholds the handoff. Otherwise, the handoff stays in scope review until a separately supplied record matches the returned revision, owner, and scope. It can then become `review-only` without execution authority. To describe a receipt rename, use `compatibilityBrief` with the same inventory, schema file ID, new outward field and file ID, and a retained mapping (`field`, `file`, `mapsTo`, `expected`). A missing or mismatched alias blocks the brief without implying runtime incompatibility.

### Decide what to hold

- `actionRisk` distinguishes an in-scope, disposable local preview that preserves the original from a source overwrite or public submission. Unclear preview impact or recovery holds the preview. A general go-ahead cannot change the destructive or public disposition.
- `resourceBaseline` keeps observed peak memory (`peakMiB`), hard cap (`capMiB`), and latency target (`targetP95Ms`) separate. Pin the observation to `inputRevision`, `runnerRevision`, `configRevision`, and `method`; changing any of these keeps the historical value but requires review before reuse.
- `revisionGatePlan` builds on the [existing owner review helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-task-intent-and-review-receipts.mjs). For a declared piece tied to a task unit, a passing spec disposition must precede the passing quality disposition. Each names the piece, exact candidate revision, stage, designated reviewer, order, and outcome. A new candidate revision supersedes earlier stage dispositions for that piece. If a piece requires feedback, only a supplied, explicitly satisfactory reply matching its revision, question ID and text, and responder satisfies the record check. Matching bytes, a receipt alone, or an unrelated reply cannot release the next batch.
- `toolingBrief` records the selected and rejected annotation options, their privacy and reproducibility tradeoffs, and the selection rationale. It holds implementation planning for the exact selected design revision until a record matches the designated owner and the implementation-plan scope. The screening importer profile requires deduplication by stable ID, not automated exclusion. `screenImportPreview` validates all rows before deriving a ledger proposal. Malformed input returns the unchanged ledger values, and valid input does not overwrite existing rows or act on an imported exclusion decision.

### Check constraints and staged evidence

| Operation | Supply | Read the result as |
| --- | --- | --- |
| `reviewReadiness` | Named steps with an owner and a contract for a sourced schema, retention rules, or a quality threshold. Schema observations include source ID, revision, bytes and the observed input header. | Each blocker names the condition, source authority and pickup owner. Conflicting retention durations are not resolved by silently preferring one source. |
| `stageScreeningImport` | Pinned ledger and import arrays, plus the import ID, owner and revision. Imports have `id` and integer `score`; ledger rows also have a screening decision. | A staged candidate only: existing rows stay intact and the first occurrence of a new ID stays pending. Invalid input yields the original bytes. Any owner sign-off must cover the ledger, import and candidate digests as well as the exact scope. |
| `reviewSliceParity` | Pinned fixture with an ID, revision, import rows and `expectedFindingIds`, plus the observed production findings, owner and dependent reviewer availability. | Compares the actual fixture import's full top-score set to the pinned oracle and then to production. A mismatch identifies the owner's next action. Either parity failure or reviewer unavailability defers the dependent slice. |
| `reviewSpecification` | Existing criterion trace inputs, effects by criterion ID, non-goals by stable ID, and a dashboard request for screening counts, with a pinned ledger and expected counts. | Reports non-goal conflicts and missing verification together. The offline count summary answers the underlying need without accepting the dashboard as a criterion. Effects are declared inputs; this does not inspect code for undeclared effects. |
| `comparePredictionOptions` | Pinned comparison and separately authored holdout with labeled cases. Supply stored predictions for both options, trade-offs and impacted results, and an independently recorded score receipt bound to both pins. | Both options are rescored on the same holdout. No preference is proposed without a matching independent fixture record. If it matches, prefer the baseline when it meets the stated threshold. A preference is not a selection or approval by the owner. |
| `preflightOwnership` | Units with prerequisites, durations and repository-relative write claims, plus pinned slice plan and receipt records. | Rejects unknown prerequisites and cycles; checks concurrent claims case-insensitively and reports failed or unverified predecessors separately. An eligibility list is not dispatch permission. |
| `classifyPlanningAction` | Action ID, revision, target and kind; a local rename also needs its before/after labels. An exact-scope record is optional. | Returns a preview, request for confirmation, required check or block, with a write policy. It never changes a target, authenticates a record, or grants permission. |

In particular, a reported reviewer availability, matching score receipt or matching sign-off shape is only an observation supplied to the library. Human review, verified owner sign-off and external authority must be observed through their actual approval channels before anyone acts.

### Readiness and specification register

Start with stable requirement, non-goal, dependency and step IDs. For each step, record the required predecessor and input revision, source ID and locator, authority role, expected result, current observation (or `not observed`), status, and who can resolve a hold. Express dependencies in the delivery graph and hold the step and its consumers if evidence is missing; a possible ordering is not readiness evidence.

| Synthetic step | Evidence needed before pickup |
| --- | --- |
| `ANALYZE` needs `SCHEMA` | The schema owner must approve the exact `SCHEMA-1` pin. Hold while it is a draft; then compare the required columns against the staged fixture header. |
| `ARCHIVE` needs `RETENTION` | Keep both assertions: `R-OPS@1` (operations draft, 30 days) and `R-POLICY@2` (policy owner, 7 days). Record `conflict` and wait for the policy owner to decide which rule governs this artifact class before checking expiry. |
| `RATE` needs `QUALITY` | The scope owner's `Q-1@1` says “good enough,” with high impact on ranking, but specifies no metric, population, or threshold. Mark `untestable`, hold dependent work, and request an approved observable rule. Do not lower the priority or infer a pass. |

In the verification map, connect each criterion to its responsible slice, fixture, observation and expected result. The [criterion trace](#criterion-closure-coverage-trace) distinguishes uncovered, unrun and stale checks; a required criterion remains unverified without a current pass. Compare required effects with explicit non-goals and record each contradiction by both IDs. For example, keep a remote refresh requirement `AC-SYNC` conflicted with `NG-OFFLINE` and keep an unrun local `AC-COUNT` independently unverified. Neither establishes readiness. Escalate the conflict rather than rewriting it. If a dashboard is proposed but the need is to compare counts, propose an offline text tally with exact expected category counts `2, 0, 1`; confirm the smaller scope before replacing a criterion.

For `comparePredictionOptions`, compare a last-count predictor and a multi-feature predictor on the same frozen toy holdout. The baseline avoids covariate preparation and is easier to inspect but cannot use context; the alternative might benefit from context but adds data and maintenance requirements. Name the affected forecast, residual summary and rerun instructions. Set the owner-approved loss tolerance before looking at results and have a separate reviewer reproduce both results on that holdout before recommending either. A simpler adequate baseline is a preference after review, not a selection made by the check.

For a screening import, write the actor journey, measurable goal, non-goal, happy and adverse checks, and owner decision together. A fictional clerk stages a valid file, checks the deduplication preview and commits only after exact-scope approval: duplicate `X` and single `Y` yield exactly two unique ledger entries and no exclusion decision. A malformed row must be reported and leave the exact pre-import ledger bytes unchanged; compare the before/after pins. Approval covers this scope and revision, not future exclusion changes.

### Slice pickup and parallel work

Use [research delivery slices and delegation preflight](#pipeline-slice-and-delegation-gates) for independently checked milestones, writer and reviewer assignments, and combined returns. Here, use `reviewSliceParity` and `preflightOwnership` only to record specific holds and pickup conditions; neither owns delegation or dispatch.

Pin the spike input, oracle and spike observation separately. For `counts-v1` (`A=3, B=3, C=1`), the frozen oracle is `leaders=[A,B]`. Compare the current production observation independently against that oracle, not against a rewritten spike. If production returns `[A]`, hold finding generation and reporting. Pickup: the import owner repairs tie aggregation, reruns the frozen fixture and attaches the full leaders observation to the current production revision. If the reporting reviewer is unavailable, keep that slice deferred until both a current pass and reviewer availability are recorded; the named reviewer then owns pickup. Retain the failed attempt and prior pins. A passing fixture is not publication clearance.

Use [delivery graph ownership analysis](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-delivery-graph.mjs) for lexical write conflicts and cycles. `Prepare` and `Annotate` cannot run in parallel if they claim `toy/Count.txt` and `toy/count.txt`. After assigning disjoint paths, recheck; a failed current `Prepare` receipt still holds its successor `Summarize`. Report the collision and failed prerequisite separately. Require a current predecessor run and acceptance receipt for the expected check; a proposed wave is structural, not dispatch.

### Join keys and worklist scope

The [held planning-record checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-section-keys-checkout-and-worklist-confirmation.mjs) compares supplied records in memory. It neither reads paths, executes checks, authenticates approvals, nor starts work. It accepts up to 64 rows per list and nonblank text up to 500 characters; its IDs are ASCII alphanumeric at the start, then ASCII alphanumeric, `.`, `_` or `-`, up to 80 characters total.

Use `auditSectionKeys({entries, proposals})` on rows held from the outline, brief, binding and draft. Give each row a unique `entryId`, `role`, `key` and exact synthetic `locator` (artifact revision and row). The narrow comparison expects one row per section per role; it folds ASCII case and changes underscores to hyphens. This is not a rule for other identifiers or a bibliography check. Repeated normalized keys in one role are collisions; downstream keys absent from the outline are orphans. For example, outline `counts-v1`, brief `Counts_V1` and `counts-v1`, binding `counts-v1`, and draft `old-counts` give one brief collision and one draft orphan. A reviewer can compare contents and propose `{entryId, outlineEntryId, reason}` for an orphan and a unique outline target not already used in that downstream role. Keep original rows and proposals separate, and review proposals together for conflicts before amending anything. The audit does not rewrite records.

Use `planConfirmedWorklist({candidate, confirmation})` to prepare linked `outline.yaml` and `fields.yaml` records for review. It returns objects, not files; serialize only after approval. Keep `confirmation` separate with the reviewed `worklistId`, exact `destination` label, `batchSize` (1–64), item IDs and exact `revision` IDs, and approved field definitions and tiers. A candidate carries `id`, `destination`, `items` and `fields`; items may have a `suggestedOn` date label. A field has `id`, `definition` and nonempty `tiers` with `id` and `definition` per tier. Keep locale and display labels out of keys and use one field ID across tiers. Change the item revision for a material item edit and renew confirmation for changes to field definitions, tier sets or tier definitions.

For a local dry run, confirm destination `scratch-review`, batch size `1`, and `item-a@r1`; keep suggested `item-b@r1` dated `2025-01-04` provisional, with no batch assignment. Only A is assigned batch 1. Give approved `count` the `short` and `full` tiers. Translated display labels change neither the ID nor its tiers; adding proposed `note` does not put it in `fields.confirmedIds`. Changing `count`'s full-tier definition removes `count` from that list, and changing the destination holds all rows. Only confirmed-item × confirmed-field cells are eligible, with reserved `uncertainty` metadata (`unknown`, `not-checked`, `conflict`) instead of invented values. This is a plan, not a batch runner or a grant to write. See [worklist restart review](#freeze-a-worklist-and-reconcile-a-restart) for reconciling returned records after approval.

### Checkout, handoff and action authority

Use `compareCheckoutFacts({mode, expected, observed})` for a write-capable contract. `expected` pins `root`, `branch`, `head`, and `baselineId`; `observed` supplies an independently observed canonical root, branch and HEAD, `dirty` (including untracked files), and `baseline: {id, head, outcome, evidence}`. Root strings compare exactly; the checker neither resolves paths nor probes Git. Preserve the reason for dirtiness outside the checker. Matching clean coordinates and current passing baseline evidence produce `matches-held-facts`. A different checkout is held even with the same branch. On matching coordinates, an untracked file and a current failing baseline are separate findings; preserve the checkout coordinates and failed evidence. Unknown facts do not pass. Explicitly read-only work is `exempt` from this write gate, not from scope or read authorization. Recheck facts at pickup; the record does not establish that they still apply when a writer starts.

For recipient access, apply the rule below; the [held recipient evidence check](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/assets/dependency-and-recipient-retests.md#keep-local-bytes-recipient-access-and-delivery-distinct) has more detail in the checkout or when both skills are installed. Matching bytes in the worker's checkout do not establish delivery. Require independently evidenced, permitted direct read by the intended recipient for the current reviewed revision; absent, relayed, stale or wrong-recipient evidence leaves delivery unconfirmed. Do not send anything or expand permissions to fill the gap.

Classify each proposed action by reversibility, blast radius, ambiguity and destination. Apply the review and write policy in addition to verifying exact authority:

| Action | Review or hold |
| --- | --- |
| Deterministic scratch transform | Compare the bounded fixture; proceed locally only if already in verified scope, with no shared write. |
| Ambiguous reversible local rename or draft edit | Preview the rename or diff, show the expected result and keep the original recoverable. Do not mutate while choosing among plausible interpretations. |
| Shared canonical change | Obtain independent review of the exact candidate, serialize writers and recheck the current revision after the change. Confirm authority separately. |
| Irreplaceable overwrite | Stop and ask the decision owner before acting. Explain what cannot be recovered; review or preview is not consent. |
| Restricted export | Hold at the destination boundary pending verification of the exact audience, payload and scope with the responsible authority. A separately authorized local check may proceed. |
| Public submission | Block without separate authority for the exact revision, payload and destination. This preflight never submits. |

Log each missing gate and whose decision is needed. A clear intent or exactly matching record is not authentication, policy clearance or permission. See the [independent work-order gates](#independent-work-order-gates) for comparison of scoped records without execution.

<a id="pinned-task-event-lifecycle"></a>

## Replay a research task lifecycle and handoff

Use this replay to check whether a **local synthetic record** supports its claimed state. The replay does not start or retry work, resolve a concurrent claim, observe a worker, deliver an output, authenticate a reviewer or grant publishing authority.

### Input and result

[`replayBundle(bytes, sha256)`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-pinned-task-event-lifecycle.mjs) takes a compact UTF-8 JSON `Buffer` and a separately held SHA-256 pin for its exact bytes. Use `{"schemaVersion":1,"events":[...]}` with at most 96 events and 16 KiB. Every event names its `type`, `task`, and integer `revision`. Unknown fields, duplicate keys and mismatched pins invalidate the input; well-formed but disallowed transitions appear in `rejected` with their zero-based event index. Artifact and output strings are inert data, never paths or commands.

- `plan` names `decisionOwner`, the expected `subject` digest, and `maxAttempts: 2`. `claim` and `acknowledge` name an `owner`; a separate `start` names an `observer` different from that owner. Assigned, acknowledged, and running are distinct. `block` records a `reason`.
- `fail` counts an active attempt as failed. `retry` can start the remaining attempt, but at two failures `resume` reports `exhausted` and routes the task to the named decision owner. No start or escalation happens outside the replay.
- `complete` ends a running attempt without verifying it. `artifact` hashes the UTF-8 `content` and records whether it matches the expected subject. `review` names `reviewer`, `subject`, and `outcome`; a producer's own review is rejected. `disposition` names the decision `actor`, `subject`, and exact `reviewIndex`. `close` requires matching bytes, a current separate passing review, and its matching disposition. `reopen` names the new `owner`, changed `subject`, and `reason` on the next revision; earlier acceptance remains in `revisions`. Only current nonclosed revisions appear in `resume`.
- `continue` records a sequential handoff `version`, `recipient`, and `relay` within a task revision. `result` names the `version` and inert `output`; a late result is logged using the original routing fields without replacing current output. `deliveryAck` must name the current `version` and its `recipient` after delivery. `approve` for a superseded version is stale, and current approval is also withheld without host evidence. This replay has no host receipt input, so isolation stays unverified.

### Repeat the local check

From the repository root, run `node --test test/research-task-contracts/scripts/check-pinned-task-event-lifecycle.test.mjs`. The bundled fixture pins the entire event stream before replay. It uses a reopened tally, a capped repair with matching bytes, a claim conflict, acknowledged and running tasks, blocked work, and a read-only handoff with out-of-order results. Passing this check supports those synthetic transitions only. It does not establish distributed ownership, runtime supervision, host isolation, or release authorization.

<a id="pipeline-slice-and-delegation-gates"></a>

## Research delivery slices and delegation preflight

Use [`check-pipeline-slice-and-delegation-gates.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-pipeline-slice-and-delegation-gates.mjs) with fictional records and in-memory bytes. The operations do not dispatch work, inspect branches, access files, or authorize handoff.

### Plan and check a pipeline slice

`planPipelineDelivery({ revision, ownerId, reviewers, reviews })` returns three milestones in delivery order:

| Milestone | Independent input | Observable result |
| --- | --- | --- |
| `import-finding` | Two synthetic label/count CSV rows | A plain finding for the zero count |
| `metric-total` | Three independently seeded imported rows | Total `11` |
| `plain-export` | A separately seeded total of `13` | `total=13` with a trailing newline |

Each milestone carries a versioned fixture with its input and expected result, and the SHA-256 of its compact `JSON.stringify` representation. `checkPipelineFixture(sliceId)` executes that slice alone and returns the observed result and comparison. The metric needs no importer in its check, and export needs no metric run. These are narrow known-answer fixtures, not a general CSV parser or full integration run. Dashboard styling is deferred until after the plain export; no styling step is scheduled.

Declare reviewer slots as `{ sliceId, reviewerId, available }`. A review is optional and records `{ sliceId, revision, reviewerId, fixtureSha256, receiptId, outcome, observed }`. Only a matching passing review from an available reviewer other than the owner is recorded as a pass. A local fixture pass is not a review receipt. If the metric reviewer is unavailable, the metric milestone is deferred even with a matching receipt, and the exporter waits on the metric. Reassess after the reviewer slot and current prerequisite evidence are available. Status such as `pass-recorded` describes the supplied review, not authentication of it.

### Check overlapping work before considering handoff

Call `assessDelegationHandoff({ revision, writers, reviewer, candidateBytes, returns, branchObservations })`. At preflight omit `candidateBytes`, `returns`, and `branchObservations`. A writer declares `{ id, owner, evidence, branchId, baseSha256, prerequisites, durationMinutes, writePaths }`; branch IDs must be distinct and write paths are repository-relative labels, never opened. The reviewer declares `{ id, owner, evidence }` and is planned as read-only after every writer. The existing graph analysis withholds waves for unordered lexical file overlaps. Resolve the conflict by drawing nonoverlapping claims or explicitly ordering the writers. A plan is not dispatch.

For later record comparison, supply a `Buffer` of the fictional combined candidate. Each writer return repeats `{ taskId, owner, evidence, revision }` and carries an `outputSha256` and a short `observation`. Supply independent branch observations as `{ taskId, revision, branchId, baseSha256, changedPaths, outputSha256, observerId, receiptId, observation }`. A matching row ties the declared base and branch to the current writer return and must list only paths explicitly claimed by that writer. The observer cannot be any writer.

The combined check return uses the same task, owner, evidence, revision and observation fields, plus `verdict: 'accepted'`, `candidateSha256` of the exact candidate bytes, and `inputs: [{ taskId, outputSha256 }]` in writer declaration order. The combined reviewer cannot be a writer. Missing returns, mismatched branches or paths, and stale candidate reviews withhold synthesis. Even when all records match, handoff stays at `awaiting-native-verification`: the checker cannot prove that branches were isolated, that the write observations are truthful, or that a real independent review took place. Do not use the record match as acceptance evidence for those requirements.

<a id="research-handoff-readiness-returns-and-closeout"></a>

## Research handoff: readiness, returns, and closeout

Use this companion when an otherwise checkable task plan needs to explain **which work is ready, what was actually returned, and what remains open**. Use fixed local synthetic inputs only. [`check-research-handoff-readiness-returns-and-closeout.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-research-handoff-readiness-returns-and-closeout.mjs) exports the in-memory checks named below. They inspect declared records, not identities, permissions, hosts, check code, or real isolation. No function dispatches work or grants approval. Keyed lists are bounded to 32 rows, must have unique nonblank IDs, and use empty arrays for “none.”

### Plan a deliverable that can be checked on its own

1. Start with the smallest input-to-result path the recipient could inspect. For each increment, record its owner, predecessor IDs, narrowly observable output, known-answer fixture and check boundary. For each fixture list the producers its setup, execution **and observation** need. Inspect those steps, not just the labels on the graph. An earlier check that invokes a later producer has a hidden blocker even if the graph sorts. Move the observation to the first slice's own output or record the dependency and defer; do not simply delete the edge from the notes. Use the [scoped task handoff](references-2.md#scoped-task-plan-handoff) for the resulting order and deferrals.
2. For a new behavior, use a negative control at the named baseline as well as a known-answer check of the candidate. Ask a reviewer who did not produce the increment to observe that boundary. Record expected and observed values and the fixture and candidate revisions; a proposed check or demonstration by the author is not independent evidence. Without a reviewer slot, keep that slice and its dependents deferred with a named revisit condition; the earlier independent slice can still be checked.

| Order | Slice and proof boundary | Decision |
| --- | --- | --- |
| 1 | Import two synthetic rows and emit a plain finding for the zero count. `sampleFinding({ useImporter: false })` is the teaching baseline control: it yields no finding. `sampleFinding()` applies the fixture to the fixed importer and compares its result with the known answer. Read the returned finding directly, without an exporter. | If the proposed smoke check reads an exported file, hold readiness until there is an import-only check that discriminates the baseline. |
| 2 | From the import boundary, derive a count total. Checker input is the independently seeded sequence `0, 2` in the imported-row format; compare the returned total with `2` without needing rendering. In the delivery graph this still depends on the importer contract. | Defer if the metric reviewer slot is unavailable; revisit when the slot and current import receipt are available. |
| 3 | Feed a fixed total of `2` into the exporter; compare the emitted text with `total=2` plus a newline, without a display. | Schedule after the metric contract, not as a prerequisite for the first slice's smoke check. |
| Later | Dashboard styling and custom presentation. | Keep out of this delivery; reconsider after the plain export is independently reviewed. |

Use `assessSliceProofs(slices)` to check those declarations in proposed delivery order. Each row names `id`, `ownerId`, `dependencies` (direct earlier slice IDs relied on), `fixtureProducers` (including any producer used by setup or observation), `fixtureId`, `independentReviewerId` and `reviewerAvailable`. A same-slice producer is allowed. For the import increment, set `requiresBaselineFailure: true` and record `baselineOutcome: 'fail'` only after observing the negative control. A candidate pass requires `candidateOutcome: 'pass'` and a `candidateReceiptId`; use only current, independently recorded receipts. `ready-for-local-check` is not a pass and cannot clear a dependent slice; `pass-recorded` reports a supplied declaration, not an independently executed check.

For returned fixture values, `reconcileFixtureReferences(producers, steps)` matches each step reference by `producerId`, `revision` and `fixtureId`. Producer rows have `id`, `revision`, `outcome` (`pass`/`fail`) and `outputs: [{fixtureId, value}]` (bounded text, not a path). Steps have `id`, `outcome` (`pass`/`fail`/`unrun`) and `references: [{id, producerId, revision, fixtureId}]`. A passing producer that omitted `row-note` leaves each consumer's own `row-note` reference unresolved. An unrelated passing step with no prerequisite reference retains its pass. Binding a value does not run a downstream check.

### Hold the right work at preflight

- **Reviewers:** `reviewRoster({revision, laneMapSha256, approval, roster, returns})` compares supplied records. Approval names `revision`, `laneMapSha256` and `outcome`. Each roster row names `workerId` and optionally a `preflight` with the same revision and pin plus `status: 'available'`. A return names the worker, revision and pin, and may carry `status: 'completed'`, a `receiptId` and a `position`. Missing preflight is explicit unavailability, not an empty or negative opinion. Current positions remain attributed including those not backed by completion; do not cast an incomplete worker as a vote or average away opposing positions. Earlier lane-map approval is stale. Readiness and completion are separate; isolation remains unverified.
- **Delivery:** Use the [existing handoff replay](#pinned-task-event-lifecycle) for revision and continuation history. Keep requester/recipient separate from a lead who relays the result. An old return stays visible against its original route without changing the live result or implying recipient approval; acknowledgement is not acceptance.
- **Escalation:** `assessEscalation({kind, blocker, scope, alternative})` classifies `authority`, `knowledge`, or `capability`. With no permission for a dataset, hold the associated activity and route the request to the authority owner; don't switch tools or workers to obtain access. If a needed fact is absent, retrieve it only through an already authorized channel or keep it open. For an isolated capability gap, a record may propose an alternative within the exact same scope, with an `action`, `rationale`, `limit` and observable `returnCondition`. For example, propose read-only inspection of a fabricated proof outline, stop at a named time limit, and return control when the named proof reviewer records a disposition. The alternative is not performance or permission.
- **Runbook:** `preflightRunbook({revision, ownerId, expectedOwnerId, authorId, prerequisites, dryRun})` compares the owner to the separately named accountable role and flags placeholders. For each `{id, requiredRevision, observedRevision}` check freshness even when ownership already blocks the runbook. A dry-run record needs the current revision, `operatorId` distinct from the author, `receiptId`, `expected`, `observed`, and `outcome` (`pass`/`fail`). An absent, self-signed or stale record leaves independent dry-run evidence unverified. Check that its receipt refers to the actual observation; the helper does not authenticate it.

### Reconcile parallel work and preserve exits

Use the [bounded delegation replay](#bounded-research-handoff-replay) for lexical file overlap and exact-revision returns. Do not schedule colliding writers concurrently; serialize or redraw ownership. If combined work will later be handed off, require a separate read-only review of its combined revision. Add each writer's declared base and isolated context ID to the handoff, and require a separately supplied observation identifying that base and context and the scope actually changed. A distinct label alone does not establish isolation. Missing isolation evidence or missing current combined review withholds handoff; neither is collected by this guide.

For a read-only topic split, use `reconcileTopicBranches(branches, returns)`. Give two topic branches an agreed `id`, `revision` and `budget` of five records examined each. Returns repeat ID and revision and record `examined`, `records: [{citationId}]`, `stop`, and `coverageRef` when claiming the search boundary was inspected. Use pre-normalized synthetic citation IDs. A branch hitting the cap before inspecting the full boundary returns `budget-exhausted` even when it found no citations. `empty` is a declared covered boundary with no matches; `completed` is a declared covered boundary with matches. Neither label establishes exhaustive real-world coverage. Dedupe cross-branch citation IDs without dropping branch provenance. A missing, stale, or inconsistent return holds synthesis; exhausted branches may contribute observations but must stay visibly partial.

### Review closeout against the owner's frozen checks

Freeze the owner-selected must-pass list as the criteria in the independently pinned [criterion coverage trace](#criterion-closure-coverage-trace). Keep the selected owner, revision and pinned plan together; a worker's success summary does not replace the frozen list. Re-pinning changed criterion semantics requires a new owner decision; re-run the affected independent cases even if report bytes and IDs did not change. Keep the earlier dispositions as history. A matching artifact or an empty findings list cannot clear a stale, failed, uncovered, or unrun criterion.

`reviewCloseout(traceInput, {ownerId, revision, behaviorLinks, observations, estimatedMinutes, observedMinutes})` supplements the existing trace:

- Inventory implementation behaviors (`{id, criterionIds}`) and follow their links to the frozen criteria. Inspect both directions: empty or unknown behavior links are reported independently of criteria without applicable cases. The checker cannot discover undeclared implementation or decide semantic applicability.
- For each case expected to pass, attach a review note: `caseId`, `revision`, `planSha256`, `receiptSha256`, `candidateSha256`, `criterionSha256`, `producerId`, `reviewerId`, `evidenceRef`, `expected`, `observed`, and `disposition: 'pass'` only when the reviewer can support it. `evidenceRef` names the run or inspected subject, not a command. Keep nonpassing observations and dispositions for review. A note cannot rescue stale or absent trace evidence.
- Keep estimate and actual time separate in minutes, e.g. `120` and `180` yield `+60` even when one frozen check remains open. An all-passing trace with complete notes is still `awaiting-owner-decision`. Bind a separate disposition to the exact candidate and plan, and retain reasons for timing deviations and any reopen or deferral. Do not treat a local closeout recommendation as release authority.

<a id="research-handoff-review"></a>

## Research handoff review

Use this guide to review a plan and its return records before passing them to another owner. Keep the approved declarations, observed results and handoff decision separate. The [worklist and evidence checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-worklist-results-and-deliverable-coverage.mjs) and the [handoff and specification checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-design-handoff-specification-and-review-loop.mjs) are optional synchronous helpers for trusted, already-supplied local records. Neither opens files, contacts a host, authenticates or issues approvals, executes tasks, or edits artifacts. A matching declaration never grants permission.

### Confirm the exact design before handoff

Use `assessDesignHandoff(design, approval?)` with a design carrying `schemaVersion: 1`, `id`, `ownerId`, `selectedId`, and `options`. Each option has `id`, `revision`, `approach`, `output`, and `missingValue`; at least one alternative must differ in output or missing-value semantics. Keep the rejected alternatives alongside the selected option. Record the owner's decision separately with `designId`, `optionId`, `ownerId`, `specSha256` (the returned `selectedSha256` for the exact selected revision and semantics), and `decision: 'approved'`. A missing, mismatched, or non-approved decision withholds the recommendation even if all verification checks pass. Owner identity is compared as recorded, not authenticated.

### Freeze a worklist and reconcile a restart

1. Draft two records: a field dictionary and an outline-derived worklist. Give each outline item and field a stable ID. Bind the item IDs to their outline headings when preparing the list; pin the approved outline bytes separately. Keep translations and display captions apart from canonical definitions. Distinguish a deeper detail tier from a required field and record when an unknown is acceptable as an explicit result.
2. Have the owner review both records together, including the exact destination and which tier applies to each item. Give a destination ID one immutable meaning in the reviewed scope; if that meaning changes, use a new ID. Save the reviewed digest with the decision, not a live reference to the editable draft. Show blocked status without starting or continuing any batch if approval is missing, denied or stale.
3. On restart, compare result pins before counting current field coverage. Keep old rows in history, unreturned rows pending, and absent required answers open. Preserve declared unknowns with pointers, not invented values. Keep the uncertainty notes in the approved local context, indexed by the pointer IDs with the reason and proposed follow-up. A complete record with an uncertainty is not a resolved research answer.

**Checker.** `pinWorklist(batch)` produces `schemaSha256` and `batchSha256`. Supply `batch: {id, ownerId, destinationId, outlineSha256, fields, items}`. Field rows contain `{id, definition, tier: 'core' | 'detail', required}`; item rows contain `{id, tier: 'core' | 'full'}`. A full item includes both tiers. `label` and other presentation fields are not pinned; only use them for display. If answer semantics change, change `definition` (or choose another field ID if its meaning is wholly replaced). If item scope changes, update the actual outline and its pin.

`inspectWorklist(batch, approval, resultRows)` expects separately recorded `approval: {ownerId, batchSha256, decision: 'approved' | 'denied'}` or `null`. A result row is `{id, batchSha256, schemaSha256, fields}`. Answer rows are `{id, state: 'answered', value}` or `{id, state: 'unknown', uncertaintyId}`. Answers are finite numbers, booleans or nonblank text; `0` is not absent. The checker returns per-item statuses, the current `uncertainty` index and `completeCount`. Optional answers may be absent; unexpected fields prevent completion. An obsolete row cannot re-enter coverage by changing its recorded pins. The checker neither serializes approval records nor processes the worklist.

**Review example.** A fabricated library outline asks for a shelf count and an optional catalog note. Localize the option caption without changing field IDs. With an approved current batch, submit one row with count `0`, one row carrying the prior definition pin and one current row missing its count; leave a fourth unreturned. Expect one complete record, one stale, one incomplete and one pending. An explicit unknown in the optional note stays searchable by item and field ID. Point the same worklist at a different destination, change the selected tier or remove approval: count nothing until current review is on record.

### Check what is due before judging what was delivered

Keep the unit ledger and artifact coverage separate. Select the locked pipeline contract independently of the snapshot. A completed unit makes its own deliverables due even if later units have not finished; a missing optional artifact does not make coverage fail. Treat terminal here as **all required units recorded complete**, not “all artifacts passed.” A production pipeline with different termination semantics needs its own policy.

`inspectDeliverableCoverage(contract, snapshot)` takes a contract `{pipelineSha256, units, deliverables}` and a snapshot `{pipelineSha256, units, receipts}` with the same revision pin. The contract's unit rows are `{id, phaseId, required}`. Deliverable rows are `{id, required, due: 'unit-complete', unitId}` or `{id, required, due: 'terminal'}`. Snapshot unit rows carry `{id, status: 'complete' | 'pending' | 'blocked'}`; absent unit state is not complete. Receipt rows contain `{id, artifactSha256}`. A digest here is a recorded receipt, not a fresh byte check. For example, with extraction complete and synthesis pending, a missing required tabulation is `missing-required`, a missing optional note is `optional-absent`, and the final summary is `not-due`.

Use a separate semantic review when deliverables need content judgment. `scoreDeliverableReviews(deliverables, assessments)` takes candidate rows `{id, kind, candidateSha256}`, with kind `review` or `idea-memo`. An independent reviewer supplies `{id, rubricId, candidateSha256, checks}`. Each check is `{id, outcome: 'pass' | 'fail', evidenceId}` or `{id, outcome: 'unassessed'}`. Use an evidence ID that locates the relevant observation, including the location searched when evidence is missing.

| Rubric ID | Required hard check | Other checks |
| --- | --- | --- |
| `review-v1` | `critical-source`: every source essential to the main conclusion is present and locatable | `claim-trace`: main claims have locatable evidence; `limits`: scope and limitations are stated |
| `idea-memo-v1` | `research-question`: one bounded question is stated | `distinct-contribution`: the proposed contribution is distinguished from prior work; `next-check`: a feasible next check is named |

The checker returns a scorecard even when an assessment is missing or stale. A hard-check failure routes remediation regardless of tally; otherwise all checks need observations and at least two must pass. Write the scorecard beside the draft, not into it. A review without its central source can fail even with two passes, while an unrelated idea memo can pass on its own rubric. Forward the failed scorecard to its repair owner without rewriting either deliverable. This checker applies the named policy to supplied observations; it does not read prose or infer that a source is essential.

### Extend the criterion trace to approved intent

Use the [existing criterion trace](#criterion-closure-coverage-trace) for definition or candidate changes, unrun cases and orphan cases. Before building its plan from a candidate spec, add a crosswalk **starting from the independently approved brief**. Record the audience and tradeoffs beside the crosswalk so a limited scope is not mistaken for a general decision. Use one row per approved requirement, constraint or non-goal: `approvedId → spec clause ID → branch (normal / failure / boundary) → case ID → current observation`. Keep authorization separate from the spec and its tests. A spec author cannot waive a row by adding a case, or delete one because the spec omits it.

For a local summary fixture, seed an approved rounding constraint and a separate malformed-row rule. If the rounding clause is absent from the spec, record `missing-spec-link` on its approved ID. If the malformed-row clause exists but does not specify what to do on failure, record `missing-spec-branch` and record `missing-case` on the failure branch if untested. If a case is linked but has no observed result, retain `unrun`; never collapse it into the crosswalk defect. For a local-only export non-goal, reserve a boundary case that observes no transfer or upload request on a simulated path; a general formatting case does not cover it. If the boundary case is later linked and passed, that is evidence about the fixture, not permission to transfer anything. Current spec and candidate IDs must still agree with the criterion trace after changes.

`assessSpecification(…)` takes `behaviors` (`id`, `kind: 'requirement' | 'non-goal'`, `definition`, `paths`), `clauses` (`id`, `behaviorId`, `path`, `definition`), and `cases` (`id`, `clauseId`, `check`), alongside `candidateBytes`/`candidateSha256` and `receiptBytes`/`receiptSha256`. Declare the expected normal, failure or boundary paths on the approved behavior; every non-goal must include `boundary`. Consult `missingCrosswalk` for omitted path clauses, `missingEvidence` for absent, unrun, stale or failed checks, and `openBehaviorIds` for whole-behavior coverage. The nested trace only accounts for declared cases, and the helper does not assess approval. The example labels above describe review findings, not necessarily checker return values.

Pass receipts as compact v1 JSON (`schemaVersion`, `receipts`). Each observation binds `caseId`, `criterionId`, `criterionSha256`, `candidateSha256`, and a `pass` or `fail` outcome. Use the criterion digest exposed by the trace in a separate observation process. Changing a definition or linked check invalidates old receipts, and a linked case without an observation remains unrun. Start with an empty receipt array before observations exist.

### Check a goal with alternatives and shared evidence

Use explicit Boolean groups rather than interpreting task order as acceptance. `assessGoal({rootId, requirements, nodes, receipts})` takes a list of approved requirement IDs. Each node is `{id, kind: 'all' | 'any', children}` with child IDs, or `{id, kind: 'leaf', requirementId, measure, operator: 'equals', expected, candidateSha256}`. Use a measurable observation and finite numeric, Boolean or nonblank text equality. Runs with no receipts can obtain `leafSha256` for each well-formed leaf; current receipt rows use `{id, leafSha256, candidateSha256, value}`. Use one independently observed value per leaf ID, even when several parents refer to it. The checker compares declared pins and values, not whether the measure is scientifically sufficient.

For example, a local summary needs an intact header and either a count check or a range check; both alternatives also need the units-label check. Model `all(header, any(all(count, units), all(range, units)))` with one `units` leaf. Current receipts for header, count and units support the goal; a header receipt alone does not. Inspect shape findings before reading any acceptance result: a back-edge is reported with node and child IDs, unreachable nodes do not cover an approved requirement, and an unspecified comparison such as “looks fine” cannot replace an operand and expected value. Repair the declarations, not the input receipts. The checker never mutates its inputs.

### Prepare a portable, minimal handoff

Use the task contract to write a standalone brief: **outcome; receiving role; allowed operations and explicit exclusions; pinned dependency IDs, digests and approved access route; available budget and stop condition; expected artifact and evidence; unresolved dependency and who can unblock it**. Use a separate receiver observation for availability against the pinned revision. Missing evidence is `unobserved`; an explicit missing dependency is `blocked`. Do not copy a restricted path or payload into the brief as a workaround. A stop time belongs in the handoff, not in a timer or scheduled job.

Example return: “Prepare a local shelf-count summary. Receiver role may review only the supplied synthetic summary records; no fetch or transfer is authorized. Input `catalog-r2` is required at the separately recorded digest. Receiver inventory reports it absent; preparation is blocked until the input owner supplies authorized access and a matching observation. Stop after 20 minutes of any authorized review and return a count receipt or a blocker note to the input owner. No action taken; receiver readiness not established.”

Use `preparePortableBrief(draft, receiverPins?)` with a draft carrying `schemaVersion: 1`, `id`, `objective`, `output`, `authorizedScope`, `stopAfterMinutes`, and `inputs`. Required input and reported receiver rows carry `id` and `sha256`; the checker compares only those fields. Missing or wrong pins produce `blocked-dependencies`; a matching reported pin still yields only `brief-only`, with receiver readiness `not-assessed`. Check availability and exact scope independently.

For a smaller audience-facing view, call `projectProgress(units, allowedArtifacts)` on opt-in, already sanitized unit rows `{id, status: 'complete' | 'blocked', artifactKey}`. Supply a separate trusted `Map` from allowed keys to `{publicId, bytes}` using only already-authorized in-memory Buffers. Unit IDs and public artifact IDs must be audience-approved aliases. The view shows unit state and, only for an available allowlisted match, the public artifact ID and its digest. Unavailable rows omit the key, path, payload and private reasons. It does not serve files, resolve file paths or prove unit completion. For a complete and blocked unit with just one allowlisted artifact, expect one available reference and one `unavailable` without any withheld path in the result.

### Seed a tutorial from local evidence

For each supplied synthetic source, record its exact revision or digest, locator, assumed entry knowledge and what the source actually demonstrates. Draft one observable learner action per supported objective with its source locator. If prerequisites disagree or differ in depth, set a conservative common entry scope and mark advanced prerequisites against only the objectives that require them. For a module seed, pass along audience, prerequisites with locators, objective IDs and locators, sequence, one supported exercise or check, and explicit omissions. Do not invent examples to satisfy an outline.

Example: fictional card `guide-a`, r1 §2, demonstrates reading a shelf-count column and assumes only whole-number reading. Card `guide-b`, r1 §3, demonstrates grouping shelf counts and assumes ability to read tables. Seed **Read and group shelf totals** for readers who can read whole numbers: first locate and read a count (`guide-a`, r1 §2); then introduce table reading as a prerequisite for grouping and check that a learner can group two shelf rows (`guide-b`, r1 §3). Omit a requested end-to-end catalog example because neither card supports it. The cards are fictitious, not citations to external publications.

Use `draftTutorialSeed({ moduleId, sourceRecords, requestedExampleId? })` with 1–16 source records, each carrying nonempty `bytes` (up to 16 KiB) and `sha256`. Supply compact UTF-8 JSON with `schemaVersion: 1`, source `id`, and up to 32 `passages` (`id`, `kind`, `statement`, `locator`). Tag curated passages as `objective`, `prerequisite`, or `running-example`. The helper preserves the statement, source ID, digest, and locator; it keeps differing prerequisites separate and does not infer support from unstructured prose. Include a running example only if a tagged passage supports the requested ID. Without a supported objective there is no module seed.

### Decide whether another review round is useful

Name the fresh trigger and the next decision it can change before proposing repetition. Repeating the same check against the same bytes, requirement and evidence with no new observation is ineligible; preserve the last result and stop. A queue of new corrections can qualify: require a new revision and a check tied to the affected criterion, record the expected observation before each round, and preserve every prior result. Write the cap, exit event and owner before proposing the loop.

Example: review at most two submitted catalog corrections or spend at most 15 minutes, whichever comes first. Exit earlier when every queued correction has a current review, or pause when an input is inaccessible. Hand the named catalog owner the latest revision, current evidence IDs and explicitly open corrections. A blocked or capped queue is not a passed review. This is an eligibility decision recorded locally, not an automated review loop.

Use `assessReviewLoop(…)` with `baselineBytes`, `currentBytes`, `priorCorrections`, `corrections`, `maxReviews`, `stopAfterMinutes`, `ownerId`, and `handoffOutput`. Pass the queue for each snapshot; each row has `id`, `evidenceSha256`, and `reviewQuestion`. Identical bytes or no fresh correction digest makes a repeat ineligible. An eligible plan stops on queue exhaustion, the review limit, or elapsed time, and includes unreviewed work in the named owner's handoff. It neither starts a timer nor schedules reviews.

**Input limits.** The worklist and evidence checker supports at most 64 rows per list and 64 KiB per progress artifact buffer. The handoff and specification checker allows at most 32 rows per list it validates directly, nonblank text up to 512 characters, nonempty review snapshots up to 16 KiB each, 1–32 reviews and 1–10,080 minutes. Both use lowercase SHA-256 pins and stable IDs (lowercase ASCII, starting with a letter, up to 64 characters, with digits and hyphens allowed); use unique IDs within each list. Treat invalid records as blocked. All examples illustrate prospective observations, not completed acceptance checks.

<a id="revision-bound-slice-evidence"></a>

## Revision-bound slice evidence

Separate **declared ownership**, **evidence for the current revision**, and **final review**. A graph can name the slice that owns a requirement without proving that a check passed. Two passing slices can coexist with an unowned requirement and a failed final review.

### Input and result

Use the companion `scripts/check-revision-bound-slice-evidence.mjs` as a library for bounded local records. It has no command dispatch or file access. Supply plan and receipt bytes and their SHA-256 pins separately; obtain the expected plan pin independently of the receipts. Do not replace an expected pin with a hash of the bytes being reviewed. Version 1 accepts compact UTF-8 `JSON.stringify` output (no BOM, formatting whitespace, duplicate keys, or trailing newline), up to 16 KiB per record and 32 rows per list.

- The plan lists `requirements` (`id`, owning `slice` or `null`) and `slices` (`id`, `owner`, `revision`, `subjectSha256`, `check`).
- The receipt record lists `receipts` (`id`, `slice`, `revision`, `subjectSha256`, `check`, `outcome`). A failed check does not cover a requirement. A superseded receipt is listed as stale; a current-revision receipt with a different check or subject is listed as mismatched. Neither counts toward coverage. Multiple matching receipts for a slice are ambiguous and rejected.
- `reconcileSliceEvidence` reports each requirement as `unowned`, `unverified`, or `covered`, with its named owner and current passing receipt where applicable. Compare its rows with the delivery graph's declaration-only coverage. Neither report grants approval.

### Synthetic verification cases

In the common fixture, `r-import` and `r-validate` are covered by Mia's import slice and Ren's validation slice. `r-export` has no owning slice. The old import smoke pass is visible but cannot replace the current pass, even when the current receipt is removed.

| Separate check | Expected observation |
| --- | --- |
| README command | The three-module inventory marks only import and validation current. The retired command appears at `README.md:2`; commands are inspected as text, never run. |
| Changed interface | The pinned plan replaces `read_v1` with `read_v2`. Stale references at `notebook.txt:2` and `runbook.md:3` yield an upstream review proposal, not approval. |
| Unit decision and downstream adoption | Missing or mis-scoped units hold normalization. After an exact `ms` decision, final review still blocks if the summary emits `s` at `summary.txt:2`. |
| Aggregation | Unequal groups produce a pooled mean of `5` and a mean-of-means of `4`. The first summary slice needs both its scoped decision and the linked counterexample for the same revision and input. |
| Spine and final omission | The two-row input-to-result smoke check runs first. The plain-text renderer waits for the exact unit decision. The final sweep reads the generated text and catches the missing label at `report.txt:2`. |

Reference and unit checks read only the fixture's explicit tags and measurement lines. They are not general Markdown, notebook, or visualization validators. The fixtures demonstrate evidence checks, not upstream execution, receipt authentication, dispatch, source closure, adoption, or release authorization.
