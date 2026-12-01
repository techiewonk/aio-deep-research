# Branching research flows

Use `scripts/serial-flow.mjs` for a serial screening ledger. Do not represent study arms as successive serial stages. The companion module `scripts/check-branching-research-flows.mjs` handles three bounded version-1 records without a renderer, provider, or file writes. Import its functions and pass local data; a rejected input throws before an export is returned.

## Allocation and follow-up

`armFlow({ schemaVersion: 1, received, widthMm, arms })` accepts two to four arms with distinct plain `name` tokens and nonnegative safe-integer `assigned`, `lost`, and `continued` counts. The allocation must exhaust `received`, and each arm must independently reconcile. The editable monochrome SVG shows each arm's assignment, loss, and continuation in its own column. The return value includes the exported SVG bytes as a string, their SHA-256, and a layout preflight at the declared physical width. The SVG embeds a hash of the JSON serialization of the ledger object.

Preflight rejects labels that exceed the fixed column budget. It does not inspect a rendered page. To verify legibility, place the exact SVG at the specified width in the intended export, inspect that export at actual size, and record the export hash and observed readability, clipping, and overlap. Until then the result's `observationStatus` is `not-tested`.

## Procedure with recovery and stops

`procedureFlow({ reviewedText, reviewedSha256, graph })` compares the proposed graph against a local procedure clause inventory. Supply the exact JSON text of the reviewed inventory, its SHA-256 over UTF-8, and a separate graph object. Both contain `schemaVersion: 1`, `entry` (step ID), and `routes` (records of `from`, `outcome`, `to`). The inventory's `clauses` and graph's `steps` contain `locator`, `step`, `kind`, and `text`; `kind` is `action`, `decision`, or `terminal`. Each step binds to a distinct clause with the same step ID, type and label. The graph must preserve every reviewed route, reach all steps from the entry, and offer a path from each step to a terminal. Retry cycles are allowed when a stop remains reachable.

The result is editable Mermaid source with decision/terminal notation, outcome labels, visible clause locators and the input inventory hash. The hash binds the supplied inventory bytes; it is not proof of who reviewed them or of how the inventory was extracted.

## Stage coverage

`transitionLedger({ schemaVersion: 1, participants, stages, observations })` takes an explicit anonymous participant roster, an ordered stage list, and observations with `participant`, `stage`, and `state`. Duplicate participant-stage keys are errors even when the states match. An absent observation or explicit `null` is counted as `unknown`, not silently excluded. Output includes per-stage counts and long-form aggregate transition rows for every consecutive stage pair. Each interval must cover the roster once, and its outgoing and incoming state counts must match the adjacent stage totals. No participant IDs appear in the output.

## Local acceptance

From the checkout root run `node --test test/research-flow-diagrams/scripts/check-branching-research-flows.test.mjs`. The shared fictional fixture covers a 12-record split, a form with retry and withdrawal paths, and six records across three stages. It checks malformed variants and editable output, not an observed print or display.
