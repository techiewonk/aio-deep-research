# Hand off a scoped task plan

Keep the approved brief, active task graph, decision records and completion receipts separate. A proposed order or a successful local check is not permission to start or release work.

## What to record

- **Brief coverage:** Give each approved input a stable ID. Link it to one or more slices with a check ID, verification mode (`manual` or `executable`), observation and expected result. If an input is deferred, retain its ID, reason, owner and revisit point in the handoff. Don't silently omit it from the graph projection. If a task is removed instead, keep its old ID and disposition in the revision history. A removed task does not cover a requirement that remains in scope.
- **Receipt freshness:** Give each validation unit a requirement, an owner and explicit prerequisites. Compare the predecessor receipt with the current workflow and unit revisions and the independently recorded SHA-256 of its exact bytes. Keep a dependent check blocked for an absent or stale receipt. Don't edit an old receipt to make it match a new revision.
- **Human decisions:** Put an ambiguous rule in its own decision unit, with the alternatives and affected checks. For example, record `drop` or `impute` before declaring the prepared-row checks eligible. Keep release permission in a separate decision unit so local validation can be eligible while release is still held. Record approval for the specific action and revision; approval of local work does not transfer to release.
- **Declared writes:** Record the intended write paths. If two otherwise independent tasks claim the same fixture, the graph checker reports the conflict and withholds waves. Record an explicit serialization decision, revise the dependencies and check the graph again. The resulting waves are proposals, not worktree operations or completion records.

## Synthetic replay

| Starting declarations | Expected handoff |
| --- | --- |
| Three approved inputs: row count, column label, preview caption | Count check marked executable; label check marked manual; caption deferred with a revisit point. Omitting the caption without a disposition leaves a coverage gap. |
| Schema repair revised after its first receipt | Named validation owner waits with no receipt or the old receipt; the current receipt makes validation eligible. |
| Remove the caption task while keeping its requirement active | Retain the task ID and removal reason in history; report the caption requirement as unmapped. |
| Missing count could be dropped or imputed | Prepared-row checks wait for the matching recorded decision; an approval without the decision record does not unblock them. |
| Normalize and annotate the same fixture; document it in a disjoint file | Report one collision and no waves. After making annotation depend on normalization, propose documentation and normalization first, then annotation. |
| Extract one fabricated CSV row and validate its header locally | Extraction and validation have different checks. Unresolved permission blocks release while local validation is eligible, and still blocks it after local validation is recorded. |
| Stage and verify depend on each other; source description is unmapped | Report both issues and no critical path. Repairing the cycle yields a seven-minute dependency estimate but no order until the source description is mapped. |

Use the [delivery graph checker](../scripts/check-delivery-graph.mjs) with `--analyze` for mandatory coverage, cycles, dependency estimates and declared write collisions. It accepts bounded UTF-8 JSON with exact fields and rejects duplicate keys. A digest identifies the bytes checked, not the identity or authority of whoever approved them. Deferrals, removal history, check modes and owners belong to the handoff; they are not delivery graph fields. The replay uses synthetic records and does not authenticate real receipts, evaluate scientific choices, or run the listed checks.
