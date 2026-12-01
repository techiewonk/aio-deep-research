# Receipts for saved dataset metadata

Use these checks on small, fictional educational or administrative records to review how a subset or observation was recorded. They do not query a service, acquire a dataset, enforce a memory budget, verify permission, or establish that a source field is true. Run the shared fixture from the repository checkout root:

```sh
node --test test/research-dataset-collection/scripts/check-saved-catalog-subset-and-identifiers.test.mjs
```

The fixture imports the following helpers from `scripts/check-saved-catalog-subset-and-identifiers.mjs` in this skill. Keep the original records and retrieval evidence separately. Continue to use the skill's acquisition receipt for version and digest custody; use `scripts/check-recorded-extract.mjs` and `scripts/compare-checked-extracts.mjs` for saved numeric worklist coverage and pinned comparisons. These supplemental checks do not replace either gate.

## Bounded subset and matching export

Call `boundedSubsetReceipt(request, manifest)` with the exact `release`, approved-for-this-request `facet`, requested `memoryCapBytes`, `expected` row and column counts, and lists of expected chunk and subgroup IDs. The manifest supplies its matching release and facet, captured chunks (`id`, `rows` of row IDs), `columnIds`, any missing chunk IDs explicitly marked `boundBlocked`, subgroup `included` and `excluded` tallies, candidate metadata (`id`, `release`, `facet`, `permission`), and `exportRowIds` from the companion manifest. Both manifests must already be scoped to the same request; this check compares IDs, not payloads.

Compare expected dimensions to distinct captured IDs; retain the raw count and missing chunk IDs. A bound-blocked chunk is missing, not empty. A missing subgroup has null tallies, unlike a recorded subgroup at zero. Candidates from another release or facet are out of scope. Only `approved-as-recorded` candidates are selected; report unknown permission as a count without returning those candidate IDs. A difference in row ID membership blocks a matched-export claim even when the slice itself reconciles. Incomplete coverage or withheld permission also blocks that claim.

## Field evidence, query coverage, and pooling

Call `fieldObservationReceipt(attempts, declarations, selection)` with saved query attempts. Each includes a `source`, local query `id`, `mode`, `grain`, exact `filters`, the mode's declared `denominator` (or null), `asOf` and `retrievedOn` calendar dates, `access`, and numbered `pages`. Pages have `hasMore` and `rows`; each row has an `id` and fields with their original `sourceField`, `unit`, `evidence`, and `value`. An estimate also needs a `method`; an unknown value is null. Do not use the denominator as a substitute for the number of captured rows.

Keep field evidence (`observed`, `estimated`, `unknown`) distinct from query status. An explicit terminal page with no captured rows is `empty` as recorded; a continuation not captured is `truncated`, even if the last saved page was empty. A denied or failed attempt has no result evidence. The as-of date is the request's time anchor and does not make a later retrieval current. A capability declaration names a source and capability, but it is not proof that the capability was available or exercised.

Select fields by `queryId`, `rowId`, and `sourceField`. Incompatible source or field, units, methods, grain, modes, filters, as-of dates, evidence classes, or incomplete coverage keep a pooled decision withheld. Preserve the separate estimates as discrepancies, without preferring one or generating a pooled rank. Matching labels and terminal pages do not prove equivalence, and the helper never pools even when it finds no listed mismatch.

## Municipality and teaching identifier resolution

- `entityFacetReceipt(entities, observations)` resolves the exact label and jurisdiction to a local municipality ID. Do not choose on label alone. Keep the variable, period, facet, and revision on each estimate. Even a new revision for one facet does not replace another facet's value; no average is calculated.
- `teachingCrosswalkReceipt(release, targetRevision, hits)` keeps reviewed and unreviewed teaching records separate at the pinned catalog release. A reference with an earlier or otherwise different revision is `stale` for the requested target revision, with its original ID and revision preserved; no recorded reference is `missing`. Revision alignment checks the declaration only, not existence or content in an external index.
