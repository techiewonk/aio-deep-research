# research-flow-diagrams references

Worked examples and method guides for the research-flow-diagrams skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="branching-research-flows"></a>

## Branching research flows

Use `scripts/serial-flow.mjs` for a serial screening ledger. Do not represent study arms as successive serial stages. The companion module `scripts/check-branching-research-flows.mjs` handles three bounded version-1 records without a renderer, provider, or file writes. Import its functions and pass local data; a rejected input throws before an export is returned.

### Allocation and follow-up

`armFlow({ schemaVersion: 1, received, widthMm, arms })` accepts two to four arms with distinct plain `name` tokens and nonnegative safe-integer `assigned`, `lost`, and `continued` counts. The allocation must exhaust `received`, and each arm must independently reconcile. The editable monochrome SVG shows each arm's assignment, loss, and continuation in its own column. The return value includes the exported SVG bytes as a string, their SHA-256, and a layout preflight at the declared physical width. The SVG embeds a hash of the JSON serialization of the ledger object.

Preflight rejects labels that exceed the fixed column budget. It does not inspect a rendered page. To verify legibility, place the exact SVG at the specified width in the intended export, inspect that export at actual size, and record the export hash and observed readability, clipping, and overlap. Until then the result's `observationStatus` is `not-tested`.

### Procedure with recovery and stops

`procedureFlow({ reviewedText, reviewedSha256, graph })` compares the proposed graph against a local procedure clause inventory. Supply the exact JSON text of the reviewed inventory, its SHA-256 over UTF-8, and a separate graph object. Both contain `schemaVersion: 1`, `entry` (step ID), and `routes` (records of `from`, `outcome`, `to`). The inventory's `clauses` and graph's `steps` contain `locator`, `step`, `kind`, and `text`; `kind` is `action`, `decision`, or `terminal`. Each step binds to a distinct clause with the same step ID, type and label. The graph must preserve every reviewed route, reach all steps from the entry, and offer a path from each step to a terminal. Retry cycles are allowed when a stop remains reachable.

The result is editable Mermaid source with decision/terminal notation, outcome labels, visible clause locators and the input inventory hash. The hash binds the supplied inventory bytes; it is not proof of who reviewed them or of how the inventory was extracted.

### Stage coverage

`transitionLedger({ schemaVersion: 1, participants, stages, observations })` takes an explicit anonymous participant roster, an ordered stage list, and observations with `participant`, `stage`, and `state`. Duplicate participant-stage keys are errors even when the states match. An absent observation or explicit `null` is counted as `unknown`, not silently excluded. Output includes per-stage counts and long-form aggregate transition rows for every consecutive stage pair. Each interval must cover the roster once, and its outgoing and incoming state counts must match the adjacent stage totals. No participant IDs appear in the output.

### Local acceptance

From the checkout root run `node --test test/research-flow-diagrams/scripts/check-branching-research-flows.test.mjs`. The shared fictional fixture covers a 12-record split, a form with retry and withdrawal paths, and six records across three stages. It checks malformed variants and editable output, not an observed print or display.

<a id="handoff-and-survey-sequence-maps"></a>

## Map handoffs and mock survey messages

Use the existing serial-flow helper for counts. This companion applies the same reviewed-record and documented-order rule to a different input: ordered events and messages. It does not use event counts as a proxy for delay or route a multi-lane process through the serial count checker.

Import `mapHandoffs`, `mapSurvey`, or `checkSurveyRows` from `skills/research-flow-diagrams/scripts/check-handoff-and-survey-sequence-maps.mjs`. These functions operate on supplied objects and throw on invalid input. Keep the unchanged input alongside derived rows; use the rows as an editable lane map without dropping source steps.

### Handoffs and wait ranking

Supply `{ schemaVersion: 1, cases }` with up to 24 uniquely named `{ id, events }` cases and up to 120 events per case. Each event has a `type` and a nonnegative integer `minute` on the same fixture clock. Preserve input order, even at equal minutes; do not sort a broken log into apparent validity.

- `start` begins active work. `handoff` ends work and opens a wait in the destination lane until `receive`. Supply `stage` and `owner` at `start` and `handoff`; use `null` for unknown ownership.
- `rework` begins repeated work from active work; `resume` returns to active work. Either work state can end at `finish` or `handoff`.
- Use `lanes` for spans and disjoint per-case totals. Review `flags` for unknown owners before interpreting `rankedWaits`. That list ranks individual destination-lane waits by duration, not active review or rework; ties keep input order. A wait with an unknown owner remains a measured delay, not an assignment of responsibility. Invalid or unfinished sequences produce no ranking.

### Mock consent and survey sequence

Supply `{ schemaVersion: 1, messages }`. Give each message a `type` and `certainty` (`known` or `uncertain`). The supported mock order is `ask-consent`, `give-consent`, optional `clarify`, `prompt`, `response`, `transfer`, and `record`. Only `clarify` and `transfer` can be uncertain. `transfer` also needs an explicit `owner` (use `null` if unknown) and `impact` (`none noted`, `possible follow-up delay`, or `unknown`). The row's destination is not a substitute for its owner.

Use `rows` to show sender, receiver, lane, visibility, and certainty in order. Show `participantImpacts` separately from internal lane rows, keyed by step; an owner flag does not establish actual participant impact. `checkSurveyRows(trace, submittedRows)` rejects omitted steps and altered, reordered, or certainty-upgraded rows against the original trace. A response or record before the mock consent message is rejected.

The shared fixture uses fictional administrative handoffs and survey messages. Its minutes and consent are data for local logic checks, not observed timing, human consent, or authorization. Replay from the checkout root:

```sh
node --test test/research-flow-diagrams/scripts/check-handoff-and-survey-sequence-maps.test.mjs
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Branching research flows](#branching-research-flows)
- [Map handoffs and mock survey messages](#handoff-and-survey-sequence-maps)
