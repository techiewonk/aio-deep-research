# Held evidence receipts

Use these receipts to check provenance and coverage on small fictional administrative collections. They operate on supplied records: the check can match a quoted line to held bytes, but it does not authenticate an archive, query a provider, verify permission, decide legal applicability, or make a clinical judgment.

## Compare timelines without filling gaps

- For an undated archival copy, use `archivalHandoff` from `scripts/check-partial-held-evidence-handoffs.mjs`. Keep the custody trail and the independently located earliest and latest possible years. Keep diplomatic and modernized edition locators separate. Supply each jurisdiction as a labeled comparison window with a surviving-record inventory. Compare only surviving records: an uncovered year is not negative evidence, and the date range is not a precise date.
- For one fictional provision before and after amendment, use `datedLedger` from `scripts/check-scoped-evidence-and-locator-receipts.mjs`. Supply revisions with their own locators and use zero-padded `YYYY-MM-DD` dates. Effective starts are inclusive and ends are exclusive. A `null` effective provision means unknown when no revision covers the date; the helper also returns `null` when it cannot choose a unique revision. It does not decide applicability.

## Keep roles, identities, and export coverage separate

The following functions are exported from `scripts/check-held-evidence-intake-receipts.mjs`. A source consists of `sourceId`, `version`, `text`, and its lowercase SHA-256. An `at` locator contains a one-based `line` and the exact line `quote`. Only use fictional administrative records, such as rules about folders and shelf slots.

- `roleCrosswalk(records)` groups `{id, role, field, value, source, at}` by `guideline`, `annotation`, or `label`. Supply the same field key for comparable assertions and an exact `field: value` line for each. Different literal values on the same field go to research review; this is not semantic contradiction detection or a recommendation.
- `identityReceipt(catalog, aliases, evidence)` takes a catalog with `sourceId`, `release`, and `{id, aliases}` rows, plus two query aliases and the supplied pair evidence. It normalizes ASCII case and spaces and retains all candidates for an ambiguous alias. Pair rows carry `id`, `subject`, `other`, `kind`, `state`, `source`, and `at`. A derived annotation names its label row in `derivedFrom`; it does not become a label assertion. A withdrawn label stays in the history and cannot establish a current claim. A missing current pair assertion stays unknown, not negative.
- `exportIntake(exports)` keeps `label`, `communication`, `recall`, `spontaneous-report`, and `classification` exports separate. Supply `{id, kind, product, period, source, state, pages}` with an inclusive date period and numbered page states (`held`, `missing`, or `failed`). Held pages carry dated record IDs, revisions, and exact line locators. Preserve a classification successor's `supersedes` reference to the earlier row. Different literal values from distinct submitters within one report export are review flags, not consensus, diagnoses, incidence, or recommendations. A completed empty result differs from a failed lookup or a partial export. Page state is supplied, not measured.

## Reconcile an already-held paper derivative

Use `heldDocuments` from `scripts/check-held-document-and-reading-receipts.mjs` to pin the original bytes and held page text. Call `paperIntake(held, papers)` with `{id, sections, inventory, parsed}` for each paper. Supply section bounds as `{name, first, last}` and source bibliography inventory as `{id, at}` with a literal `Title | YYYY` span. Locators are one-based physical pages and lines plus zero-based Unicode code-point spans `[start, end)`; printed page labels are retained separately.

Join saved parser rows (`{id, title, year}`) to the inventory of the same paper. Only matches receive normalized metadata. A missing row is a drop and makes the inventory incomplete; a conflicting year retains both readings, withholds normalization, and requires review. A located span is not an independent verification of citation identity. The fixture uses a held HTML derivative and saved mock parser rows; native document parsing, live provider access, third-party permissions, and human review remain unobserved.

From a source checkout, run the shared fixture with:

```sh
node --test test/research-evidence-extraction/held-evidence-intake-receipts.test.mjs
```
