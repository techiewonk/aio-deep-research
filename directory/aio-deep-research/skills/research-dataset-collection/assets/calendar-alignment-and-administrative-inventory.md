# Local calendar and inventory receipts

Use these checks on held fictional records, not as provider adapters. From the checkout root, replay both behaviors in one fixture with Node.js 22 or newer:

```sh
node --test test/research-dataset-collection/calendar-alignment-and-administrative-inventory.test.mjs
```

The shared fixture also replays the existing [held economic-series pages check](held-economic-series-pages.md) for complete and incomplete pagination and fallback refusal. Establish capture coverage there before using a previously captured extract for alignment. A partial capture does not show that a period is absent.

## Align held series without changing vintages

Import `checkCalendarAlignment(left, right, { asOf, rule })` from `scripts/check-calendar-alignment-and-administrative-inventory.mjs` in this skill. Pass `{ bytes, sha256 }` for each snapshot. Pins identify exact UTF-8 `JSON.stringify` bytes; they must be recorded independently of checking, not regenerated to approve altered bytes. Inputs are bounded to 64 KiB each and read from supplied memory only.

Each `toy-economic-series` snapshot uses `schemaVersion: 1`, `source`, `revision`, `indicator`, `economy`, `unit`, `measure` (`additive-flow` or `other`), `frequency`, expected `periods`, exact `vintages` (ISO dates), `coverage`, and `rows` (`period`, `asOf`, `value`). Supply annual `YYYY`, quarterly `YYYY-Qn`, or monthly `YYYY-MM` periods according to native frequency. Set `coverage` to `complete-as-recorded` only when checked separately; the helper checks the pin and schema, not page coverage for you. Use `incomplete` otherwise. A pair with different native frequencies must not be compared or substituted as identical; even the same frequency is not proof of provider equivalence. A requested vintage must exist on both sides; no latest-vintage fallback is applied.

The only supported rule here is `sum-complete-calendar-months`, for three months of a declared additive integer flow in the same economy, indicator and unit, paired with an independently recorded quarterly target. Choose the rule explicitly; it is not a general recipe for stocks, rates, fiscal quarters or different geographies. The receipt preserves both digests, source revisions, row pointers, native dimensions, as-of dates, separate observations and the chosen rule. A missing month and a row with `null` both withhold the sum but have different diagnostics; zero contributes normally. An incomplete quarter does not erase a good quarter, and a derived sum never overwrites a reported quarterly value or original vintage.

## Reconcile two local administrative exports

Import `reconcileAdministrativeInventory(inventory, notebooks, { workspace, expectedItems })` from the same module. Supply only the two selected, separately pinned local exports for the named workspace. Use `toy-equipment-inventory` and `toy-administrative-notebooks` respectively, each with `schemaVersion: 1`, `source`, `revision`, `workspace` and `rows`. An inventory row carries `id`, `revision` (or explicit `null`) and `notebook` (`{ id, revision }` or explicit `null`). An index row carries `id`, `revision`, and `itemId`. `expectedItems` is the caller's explicit list of inventory IDs to reconcile, not inferred from the source rows.

The receipt keeps source and revision, both export hashes, and exact JSON Pointers for observed conflicts. It distinguishes an absent expected item, a missing inventory revision, duplicate inventory IDs, no linked notebook row, a notebook revision mismatch, and a mismatching item on the notebook index row. Do not choose a winning row for a conflict. Keep the receipt open when any expected item has an issue. Only metadata fields are returned; provide redacted exports and keep note content out of the receipt. This is a read-only toy audit, not evidence of approval, access, or any external action.

## Scope left open

The cancer-cohort and human-reference units remain open. Fictional calendar and administrative records cannot establish biomedical cohort, license, annotation, or coordinate provenance. This fixture makes no biomedical, clinical or scientific claims and tests no biomedical lookup or integration.
