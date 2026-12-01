# research-task-contracts references

Worked examples and method guides for the research-task-contracts skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="scoped-task-plan-handoff"></a>

## Hand off a scoped task plan

Keep the approved brief, active task graph, decision records and completion receipts separate. A proposed order or a successful local check is not permission to start or release work.

### What to record

- **Brief coverage:** Give each approved input a stable ID. Link it to one or more slices with a check ID, verification mode (`manual` or `executable`), observation and expected result. If an input is deferred, retain its ID, reason, owner and revisit point in the handoff. Don't silently omit it from the graph projection. If a task is removed instead, keep its old ID and disposition in the revision history. A removed task does not cover a requirement that remains in scope.
- **Receipt freshness:** Give each validation unit a requirement, an owner and explicit prerequisites. Compare the predecessor receipt with the current workflow and unit revisions and the independently recorded SHA-256 of its exact bytes. Keep a dependent check blocked for an absent or stale receipt. Don't edit an old receipt to make it match a new revision.
- **Human decisions:** Put an ambiguous rule in its own decision unit, with the alternatives and affected checks. For example, record `drop` or `impute` before declaring the prepared-row checks eligible. Keep release permission in a separate decision unit so local validation can be eligible while release is still held. Record approval for the specific action and revision; approval of local work does not transfer to release.
- **Declared writes:** Record the intended write paths. If two otherwise independent tasks claim the same fixture, the graph checker reports the conflict and withholds waves. Record an explicit serialization decision, revise the dependencies and check the graph again. The resulting waves are proposals, not worktree operations or completion records.

### Synthetic replay

| Starting declarations | Expected handoff |
| --- | --- |
| Three approved inputs: row count, column label, preview caption | Count check marked executable; label check marked manual; caption deferred with a revisit point. Omitting the caption without a disposition leaves a coverage gap. |
| Schema repair revised after its first receipt | Named validation owner waits with no receipt or the old receipt; the current receipt makes validation eligible. |
| Remove the caption task while keeping its requirement active | Retain the task ID and removal reason in history; report the caption requirement as unmapped. |
| Missing count could be dropped or imputed | Prepared-row checks wait for the matching recorded decision; an approval without the decision record does not unblock them. |
| Normalize and annotate the same fixture; document it in a disjoint file | Report one collision and no waves. After making annotation depend on normalization, propose documentation and normalization first, then annotation. |
| Extract one fabricated CSV row and validate its header locally | Extraction and validation have different checks. Unresolved permission blocks release while local validation is eligible, and still blocks it after local validation is recorded. |
| Stage and verify depend on each other; source description is unmapped | Report both issues and no critical path. Repairing the cycle yields a seven-minute dependency estimate but no order until the source description is mapped. |

Use the [delivery graph checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-delivery-graph.mjs) with `--analyze` for mandatory coverage, cycles, dependency estimates and declared write collisions. It accepts bounded UTF-8 JSON with exact fields and rejects duplicate keys. A digest identifies the bytes checked, not the identity or authority of whoever approved them. Deferrals, removal history, check modes and owners belong to the handoff; they are not delivery graph fields. The replay uses synthetic records and does not authenticate real receipts, evaluate scientific choices, or run the listed checks.

<a id="synthetic-planning-review-packet"></a>

## Synthetic task-contract review packet

Use this locked example to compare owner intent, checkout and return facts, and
revision-bound receipts. All identities, paths, decisions, and artifact contents
are fictional. Compare the structured facts; do not infer authority from a plan,
inspect a host, execute a command, or dispatch work. A suitable checkout is
review-only; approval records and byte matches do not release anything.

```json
{
  "schemaVersion": 1,
  "intent": {
    "owner": "scope-owner",
    "inputs": ["synthetic-counts-v1"],
    "planId": "toy-plan",
    "note": {"author":"scope-owner","origin":"owner-note","population":["site-a"],"writePaths":[],"deliverables":["counts-summary"]},
    "restatements": [
      {"author":"reviewer-a","origin":"interview","deliverable":"counts-summary","population":["site-a"]},
      {"author":"reviewer-b","origin":"survey","deliverable":"counts-summary","population":["site-a","site-b"]}
    ]
  },
  "handoff": {
    "expected": {"repo":"toy-research","base":"A","writePaths":["analysis/counts.txt"]},
    "workspace": {"repo":"toy-research","base":"A","isolated":true,"clean":true},
    "returnedDiff": [
      {"path":"analysis/counts.txt","before":"total=0","after":"total=2"},
      {"path":"config/unrelated.json","before":"{\"theme\":\"light\"}","after":"{\"theme\":\"dark\"}"}
    ]
  },
  "lockedTemplate": {
    "id": "toy-counts-v1",
    "units": [
      {"key":"instrument","owner":"method-owner","scope":"site-a counts","acceptance":"Record column count","artifact":"toy-protocol: two columns\n"},
      {"key":"appraisal","owner":"appraisal-owner","scope":"source inventory","acceptance":"Record inventory size","artifact":"toy-inventory: one source\n"}
    ]
  },
  "amendment": {"key":"instrument","scope":"site-a counts and labels","artifact":"toy-protocol: three columns\n"}
}
```

Review contract conformance against the declared inputs and receipt before
comparing scope against the owner note. Keep independent restatements as separate
observations and send any population discrepancy to the owner. A plan's own
restatement is not independent owner evidence for an added deliverable.

Preflight compares repository and base separately, then requires clean isolation.
Returned path facts are checked against the exact allowlist; an unrelated path
holds acceptance of the entire return.

Instantiate IDs from the template ID and unit key, preserving each named
acceptance obligation. Bind each receipt to the responsible owner, exact unit
revision, and artifact bytes. On amendment, retain old receipts as history and
compare them to the revised units. Reopen review only where the binding changed;
current bytes without a current approved receipt leave the next batch blocked.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay a research task lifecycle and handoff](references.md#pinned-task-event-lifecycle)
- [Check a bounded research handoff](references.md#bounded-research-handoff-replay)
- [Synthetic task-contract review packet](#synthetic-planning-review-packet)
- [Research handoff review](references.md#research-handoff-review)
- [Plan a bounded research change](references.md#bounded-research-change-planning)
- [Preflight a research task contract](references.md#readiness-and-specification-register)
- [Research handoff: readiness, returns, and closeout](references.md#research-handoff-readiness-returns-and-closeout)
- [Research delivery slices and delegation preflight](references.md#pipeline-slice-and-delegation-gates)

<a id="work-type-readiness-evidence"></a>

## Work-type readiness evidence

Use this profile when a draft has a task contract but lacks the evidence its type calls for. A current revision or receipt identifies the draft; it does not show that the draft is ready. The work-type check supplements, rather than replaces, the task contract's scope, prerequisites, budget and approvals.

| Work type | What to record before treating the draft as ready |
| --- | --- |
| Defect | State what happened and what should have happened. Reference an observation that failed at a named baseline revision, or explain what prevented reproduction and what remains unverified. Name the check that would demonstrate a fix. A reproduction limit is not evidence that the defect occurred. |
| Investigation | State the question, set a timebox and name the decision artifact to produce when the timebox ends. The artifact should preserve the evidence, decision or reason the result remains inconclusive. It is an expected output, not a completed decision. |
| Initiative | Divide the outcome into bounded slices. Give each slice a distinct ID, scope, expected output and observable acceptance check. A list of labels is not a breakdown, and a breakdown is not an assignment or schedule. |

### Compare three incomplete drafts

```json
[
  {
    "type": "defect",
    "observed": "A synthetic bibliography preview omits the second entry.",
    "expected": "The preview lists both entries.",
    "fixCheck": "Verify that the preview lists both fixture entries in order."
  },
  {
    "type": "investigation",
    "question": "Which heading order makes the synthetic report easier to scan?",
    "decisionArtifact": "A note comparing the two orders and recording a choice or why the result is inconclusive."
  },
  {
    "type": "initiative",
    "slices": []
  }
]
```

These drafts are blocked for different reasons: the defect has no baseline failure reference or reproduction limit; the investigation has no timebox; the initiative has no bounded slices. Adding the timebox does not address the defect, and naming a fix check does not decompose the initiative.

### Inspect a draft without starting work

Pass one JSON-like object to `checkWorkTypeReadiness` from the [readiness checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-work-type-readiness-evidence.mjs). It returns `status` (`blocked` or `declared-evidence-present`) and a `blockers` array. For a defect, set `baseline` to `{ "revision": "…", "artifact": "…", "outcome": "fail" }` or supply `reproductionLimit` as text. For an investigation, set `timeboxMinutes` to a whole number from 1 to 10,080. For an initiative, supply 2–32 `slices` with `id`, `scope`, `output` and `acceptanceCheck`. Text fields must be nonblank and at most 500 characters. These bounds apply to this checker, not to every task contract.

The checker inspects declarations only. It does not verify the cited evidence, run a fix check or investigation, assess slice feasibility, assign an actor, or grant approval to start work.
