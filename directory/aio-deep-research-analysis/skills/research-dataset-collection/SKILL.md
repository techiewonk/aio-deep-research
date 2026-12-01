---
name: research-dataset-collection
description: Collect an authorized dataset revision with a source, access record, expected digest, split lineage, and a reproducible acquisition receipt.
---

# Collect a versioned dataset

Use this after selecting a dataset and confirming who is authorized to acquire and use it. Record source, version, license or access terms, file list, expected digests and split definitions before transfer. Keep restricted data in its approved workspace, never the repository or npm package. Do not fall back to fetching another version without a new decision.

## Optional public adapter

When the authorized dataset is a public Zenodo record file, run `node adapters/fetch-public-file.mjs zenodo RECORD FILE SHA256 NEW-FILE --allow-network` from the npm package root. The digest must come from a trusted record or decision. There is no authentication, redirect fallback, or automatic provider selection. Record the acquisition receipt, license/access conditions and split lineage for the retrieved file before using it.

## Local acquisition

The bundled helper copies one already authorized local dataset file. It requires an independently recorded SHA-256 value and will not overwrite an existing destination:

```sh
node scripts/collect-local.mjs dataset.csv acquisition-input.json collected.csv > acquisition-receipt.json
```

The metadata input contains `source`, `revision`, `accessTerms`, `split`, and `sha256` as nonempty strings. Use `unsplit` when a split has not yet been assigned. This helper supports regular files up to 10 MiB. It does not fetch from the network, establish legal rights, validate the dataset's semantics, or check leakage. Hand the receipt and copied file to data quality review; a mismatch stops acquisition before writing the destination.

Use the [archived-extract uncertainty check](references.md#archived-extract-uncertainty) to retain competing locators without choosing a value, distinguish zero from missing and estimated months, and avoid treating absence from a truncated ranking as a rank loss.

Use the [extract evidence-class check](references.md#extract-evidence-class-parity) to keep observations, separate estimates, omissions, and failed page attempts visible. Partial coverage does not support a pooled share.

- [Compare a held registry and scope](references.md#held-registry-and-scope-comparison): pin nested source locators and distinguish a verified field change from an entity absent from a partial page.
- [Trace forecasts and observed values](references.md#forecast-and-observation-lineage): keep observations, forecasts, assumptions, and unknowns separate across revisions, page failures, and both date axes.

- [Check held economic-series pages](references.md#held-economic-series-pages): retain as-of vintages, distinguish aggregate codes and nulls, and reject a frequency-mismatched fallback.
- [Check partial archive links](references.md#partial-archive-link-evidence): preserve the parent-to-child direction and verify exact feature locators; an unseen page does not imply no link or no match.

## Reconcile a recorded numeric extract

Keep the original capture and its provenance separately. For paginated extracts, retain the observation window and retrieval date independently. Do not substitute a denied or incomplete response for a zero-result extract, and never turn a withheld or unknown field into an observed zero.

Pipe a permitted local UTF-8 JSON worklist into `node scripts/check-recorded-extract.mjs`. Use `kind: "dataset-extract-worklist"`, `schemaVersion: 1`, and `extracts`. Each extract records `id`, `revision`, `retrievedOn` (ISO date, or `null` for skipped), `status` (`complete`, `partial`, `denied`, `failed`, `skipped`), an exact `total` (or `null`), and `pages`. Give non-complete extracts a `reason`. Denied, failed, and skipped extracts must have no pages and a `null` total.

Each page has `page` (one-based), `hasMore`, `captureSha256`, and `records`. Each record has a distinct `id` within its extract and `fields` with distinct IDs and a `kind`. An `observed` or `estimated` field needs a finite numeric `value`, `locator`, and ISO dates `observedFrom` and `observedThrough`. Estimates also need a `method` label. An `unknown` or `withheld` field uses `null` and a `reason`.

The checker reports page coverage and aggregate field classes without printing record IDs, locators, or values. It does not fetch or authenticate captures, determine access rights, or recompute estimates. Verify the actual captured bytes and field meanings separately.

## Check whether two recorded summaries are comparable

Pipe one local UTF-8 JSON object into `node scripts/compare-recorded-extracts.mjs`, with `kind: "recorded-extract-summary-pair"`, `schemaVersion: 1`, and `left` and `right` summaries. Each summary describes one field at one grain:

- `id`, `revision`, and `retrievedOn` identify the extract and its retrieval date (`null` only if skipped).
- `coverageStatus` records `coverage-recorded`, `incomplete`, `partial`, `denied`, `failed`, or `skipped`. Use the extract's own coverage decision, not the whole worklist's status. `coverageInputSha256` is the SHA-256 of the exact coverage checker input, available as `inputSha256` in its output. Verify the coverage decision against that receipt before preparing the summary; the comparison helper does not verify the link.
- `observedFrom` and `observedThrough` are ISO dates for the window being compared. When the field is unavailable, these mark the requested window, not evidence of collection. Record `unit` and `grain` with consistent definitions; include the relevant entity/population level in the grain label.
- `field` has an `id` and a `kind`: `observed`, `estimated`, `unknown`, or `withheld`. Available fields need a recorded `locator`; estimates also need a `method` or source label in `method`. Unavailable fields need a `reason`. Do not include numeric values in the summary.

The checker returns `compatible-as-recorded` only when the field ID, observation window, unit, grain, and available evidence class match and both coverage decisions are `coverage-recorded`. Retrieval dates and estimate labels stay side by side; a retrieval-date difference alone does not block comparison. A valid but incompatible pair exits 1 with `comparison-withheld` and reasons; invalid input exits 1 without a receipt. The receipt hashes the exact pair bytes. Compatibility checks metadata only: it does not establish source or method equivalence, compute values or rates, or fill gaps in coverage.

## Replay coverage before comparing saved extracts

Use the checked handoff when both original worklists are available as permitted local regular files:

```sh
node scripts/compare-checked-extracts.mjs LEFT.json RIGHT.json < comparison-request.json
```

The request is `kind: "checked-extract-comparison-request"`, `schemaVersion: 1`, with `left` and `right` objects. Each side has `inputSha256` (the previously recorded SHA-256 of the original raw worklist bytes), `extractId`, `recordId`, `fieldId`, `unit`, and `grain`. Unit and grain are **declared in the request**, not verified by replay; use different grain labels for parent and component scopes. Do not pass derived coverage, dates, or evidence classes as request fields.

Both pins must match before the local coverage checker replays the exact bytes. For each side the handoff uses the selected extract's own coverage decision, then binds its record and field to the checked page. A different extract in the same file cannot supply coverage for the selection. Revision and retrieval date come from the extract; observation dates and field class come from the field. The comparison helper receives only compatible metadata contexts, never field values. The receipt records the request digest, checked views and (on success) the metadata comparison receipt. A stale pin, unavailable field, incompatible scope, or incomplete coverage exits 1 with `comparison-withheld` and no comparison. A confirmed empty extract still cannot supply a field. Malformed requests, including duplicate decision keys, exit 1 without a receipt. No network or source writes are performed; this does not verify capture bytes, establish access rights, or infer a missing value.

## Check a proposed group of aggregate inputs

Use this offline check to screen selected rows from **one saved numeric extract worklist**, not to calculate a total or shares. Use Node.js 22 or newer, as for the coverage helper. From this skill's directory:

```sh
node scripts/check-recorded-extract-group.mjs SAVED.json < group-request.json
```

The request describes one field and one observed window. For example (replace `SHA256` with the digest of the exact saved worklist bytes):

```json
{
  "kind": "recorded-extract-group-request",
  "schemaVersion": 1,
  "inputSha256": "SHA256",
  "fieldId": "counts",
  "observedFrom": "2025-01-01",
  "observedThrough": "2025-01-31",
  "entities": [{"recordId": "station", "role": "parent"}, {"recordId": "north", "role": "component"}],
  "relations": [{"type": "parent-includes-component", "parentId": "station", "componentId": "north"}],
  "select": [{"extractId": "march-file", "recordId": "north"}]
}
```

Use stable record IDs across revisions. Declare each needed entity as `parent`, `component`, or `standalone`. A parent needs at least one declared component; a component needs exactly one declared parent. Relations are one level and directional; reversed, untyped, duplicate, or ambiguous links are invalid. This is a caller-declared relationship model, not one learned from captured values, labels, or IDs. Review it against the source before relying on the decision.

The checker reads a local regular worklist (up to 1 MiB), matches its digest, and replays `check-recorded-extract.mjs` on those same bytes. A request is limited to 64 KiB, 128 entities, 256 relations, and 128 selections; duplicate JSON keys are invalid, including equivalent escaped spellings. Each selection uses its own extract's coverage, even when another extract in the worklist reconciles. Unique saved fields retain page and locator provenance, evidence class, observation window, and the extract's separate revision and retrieval date. Estimate method labels are kept as recorded. An incomplete extract can still supply diagnostic field metadata, never an eligible input. A denied extract, an absent extract or row, a confirmed-empty extract, an unavailable field, and an explicit observed zero are distinct states. The requested window is not evidence of collection.

`eligible-as-recorded` exits 0. Incomplete coverage, absent/unavailable or mismatched-window fields, mixed observed and estimated inputs, competing revisions of the same record, and simultaneous selection of a declared parent and component produce `aggregate-inputs-withheld` (exit 1). The receipt preserves selection order and never picks a preferred revision. Stale byte pins and coverage replay failures withhold the decision without selection evidence. Invalid requests or unreadable worklists exit 1 without a receipt.

Run `node --test test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs` from the repository root for the synthetic saved-page case: two cached pages, a denied attempt, a missing page, a January observation retrieved in March and revised in April, a located estimate, an explicit zero, and a typed parent/component conflict. Eligibility checks only the selected rows and declared relations. It does not prove coverage of a larger population, units or method equivalence, disjointness beyond declared links, or additivity. It neither verifies page capture bytes nor infers subtotals, rates, or missing values. There is no provider integration.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
