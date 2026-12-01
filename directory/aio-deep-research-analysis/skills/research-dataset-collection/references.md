# research-dataset-collection references

Worked examples and method guides for the research-dataset-collection skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="archived-extract-uncertainty"></a>

## Check uncertainty in saved extracts

Use this offline check when a saved worklist contains an ambiguous record, a gap in a monthly series, or a truncated ranking. It reports what the saved rows support without filling a gap, choosing a duplicate, or declaring a rank loss. It does not collect, repair, or authenticate data.

### Run the synthetic checks

From the checkout root, with Node.js 22 or newer:

```sh
node --test test/research-dataset-collection/scripts/check-archived-extract-uncertainty.test.mjs test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs
```

The three uncertainty worklists are independent synthetic fixtures. Each test uses a fixed SHA-256 pin for the exact UTF-8 bytes, including the BOM and CRLFs. The existing coverage gate separately checks a denied attempt, a revised observation with unchanged observation dates, and a declared parent/component overlap. Denial has no recorded field or count, and conflicting inputs are withheld rather than summed.

### Inspect a saved worklist

From the checkout root, pipe the **unchanged bytes** of a permitted `dataset-extract-worklist` v1 into the checker. Replace `SHA256` with the lowercase digest retained independently of those bytes. These examples use POSIX shell redirection; do not pass the worklist through a text pipeline that changes encoding, line endings, or the BOM.

```sh
node skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs SHA256 duplicate RECORD FIELD EXTRACT < saved.json
node skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs SHA256 monthly RECORD FIELD YYYY-MM FIRST SECOND THIRD < saved.json
node skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs SHA256 top-k RECORD RANK_FIELD PRIOR CURRENT K < saved.json
```

- **Duplicate.** A repeated record ID produces `completeness-rejected` (exit 1 with a receipt). Each matching row retains its page, one-based row number, recorded capture digest, and exact field locator when available. No field is selected. Even if the captured row count equals the declared total, a missing terminal page stays unverified.
- **Monthly.** Supply three distinct extracts in consecutive calendar-month order, starting at `YYYY-MM`. A stored zero, an unavailable observation, and an estimate have distinct states. A blank cell may retain its exact `locator` on an `unknown` field with `value: null` and a `reason`; a wholly absent row has no locator. A requested month is not evidence of observation. Captured numeric fields must cover the requested month exactly. The receipt keeps retrieval dates separate, retains estimates' method labels, and does not print numeric counts. Incomplete coverage remains visible and does not make a month eligible for aggregation.
- **Top K.** Use the same field ID for the declared ranking scope in both extracts (for example, the same marketplace, keyword, and ordering). `K` is 1–100. The prior extract must reconcile and contain an observed positive integer rank for the record. The current extract must be partial and nonterminal, and contain exactly the ordered positions 1 through K in one later observation window, without the record. The receipt keeps the prior rank and locator; the current rank and locator are `null`, with reason `not-in-captured-prefix`. This is not a loss event or proof of removal. A terminal list, a different period ordering, or a record present in the prefix does not meet this check.

Monthly and top-K receipts exit 0 when the diagnostic runs, not when the collection is complete. Invalid requests, stale pins, malformed inputs, and failed replay exit 1 without a receipt. The checker reads at most 1 MiB, replays the existing coverage checker on the pinned bytes, and rejects duplicate JSON keys and unexpected fields. A receipt binds references to the supplied worklist; it does not verify separate page-capture bytes, semantic scope, or source accuracy. Keep the original page bytes and verify those separately.

<a id="calendar-alignment-and-administrative-inventory"></a>

## Local calendar and inventory receipts

Use these checks on held fictional records, not as provider adapters. From the checkout root, replay both behaviors in one fixture with Node.js 22 or newer:

```sh
node --test test/research-dataset-collection/calendar-alignment-and-administrative-inventory.test.mjs
```

The shared fixture also replays the existing [held economic-series pages check](#held-economic-series-pages) for complete and incomplete pagination and fallback refusal. Establish capture coverage there before using a previously captured extract for alignment. A partial capture does not show that a period is absent.

### Align held series without changing vintages

Import `checkCalendarAlignment(left, right, { asOf, rule })` from `scripts/check-calendar-alignment-and-administrative-inventory.mjs` in this skill. Pass `{ bytes, sha256 }` for each snapshot. Pins identify exact UTF-8 `JSON.stringify` bytes; they must be recorded independently of checking, not regenerated to approve altered bytes. Inputs are bounded to 64 KiB each and read from supplied memory only.

Each `toy-economic-series` snapshot uses `schemaVersion: 1`, `source`, `revision`, `indicator`, `economy`, `unit`, `measure` (`additive-flow` or `other`), `frequency`, expected `periods`, exact `vintages` (ISO dates), `coverage`, and `rows` (`period`, `asOf`, `value`). Supply annual `YYYY`, quarterly `YYYY-Qn`, or monthly `YYYY-MM` periods according to native frequency. Set `coverage` to `complete-as-recorded` only when checked separately; the helper checks the pin and schema, not page coverage for you. Use `incomplete` otherwise. A pair with different native frequencies must not be compared or substituted as identical; even the same frequency is not proof of provider equivalence. A requested vintage must exist on both sides; no latest-vintage fallback is applied.

The only supported rule here is `sum-complete-calendar-months`, for three months of a declared additive integer flow in the same economy, indicator and unit, paired with an independently recorded quarterly target. Choose the rule explicitly; it is not a general recipe for stocks, rates, fiscal quarters or different geographies. The receipt preserves both digests, source revisions, row pointers, native dimensions, as-of dates, separate observations and the chosen rule. A missing month and a row with `null` both withhold the sum but have different diagnostics; zero contributes normally. An incomplete quarter does not erase a good quarter, and a derived sum never overwrites a reported quarterly value or original vintage.

### Reconcile two local administrative exports

Import `reconcileAdministrativeInventory(inventory, notebooks, { workspace, expectedItems })` from the same module. Supply only the two selected, separately pinned local exports for the named workspace. Use `toy-equipment-inventory` and `toy-administrative-notebooks` respectively, each with `schemaVersion: 1`, `source`, `revision`, `workspace` and `rows`. An inventory row carries `id`, `revision` (or explicit `null`) and `notebook` (`{ id, revision }` or explicit `null`). An index row carries `id`, `revision`, and `itemId`. `expectedItems` is the caller's explicit list of inventory IDs to reconcile, not inferred from the source rows.

The receipt keeps source and revision, both export hashes, and exact JSON Pointers for observed conflicts. It distinguishes an absent expected item, a missing inventory revision, duplicate inventory IDs, no linked notebook row, a notebook revision mismatch, and a mismatching item on the notebook index row. Do not choose a winning row for a conflict. Keep the receipt open when any expected item has an issue. Only metadata fields are returned; provide redacted exports and keep note content out of the receipt. This is a read-only toy audit, not evidence of approval, access, or any external action.

### Scope left open

The cancer-cohort and human-reference units remain open. Fictional calendar and administrative records cannot establish biomedical cohort, license, annotation, or coordinate provenance. This fixture makes no biomedical, clinical or scientific claims and tests no biomedical lookup or integration.

<a id="economic-series-acquisition-replay"></a>

## Synthetic economic-series acquisition receipt

Use this offline example to check whether two series can be compared as recorded, whether observations belong in country totals, and what to record when a fallback offers a different frequency. All entities, providers, series and values below are invented. The checker makes no provider requests and computes no totals or resampled values.

```json
{"series":[{"label":"Elm output","basis":"nominal","adjustment":"unadjusted","currency":"SYN-CREDIT","asOf":"2024-01-15"},{"label":"Elm output","basis":"real","adjustment":"seasonally-adjusted","currency":"SYN-CREDIT","asOf":"2024-06-15"}],"entities":[{"entity":"X-ELM","kind":"country"},{"entity":"X-REGION","kind":"aggregate"}],"observations":[{"entity":"X-ELM","period":"2022","asOf":"2024-01-15","value":null,"status":"suppressed"},{"entity":"X-ELM","period":"2023","asOf":"2024-01-15","value":0},{"entity":"X-REGION","period":"2023","asOf":"2024-01-15","value":80}],"request":{"frequency":"annual","primary":{"provider":"SYN-PRIMARY","status":"unavailable"},"fallback":{"provider":"SYN-LOCAL","status":"available-local","frequency":"quarterly","observations":[{"period":"2023-Q1","value":5}]}}}
```

With trusted, preinstalled Node.js, import `compareSeries`, `partitionObservations` and `recordProviderChoices` from [`scripts/check-economic-series-acquisition.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-dataset-collection/scripts/check-economic-series-acquisition.mjs). Parse the JSON above as `example`; call `compareSeries(...example.series)`, `partitionObservations(example.observations, example.entities)` and `recordProviderChoices(example.request.frequency, example.request.primary, example.request.fallback)`.

- The shared label and currency do not make the two series comparable: basis, adjustment and as-of vintage differ. The receipt preserves both inputs, including their currency.
- Entity metadata, not the entity code, puts the aggregate in a separate list. The suppressed country-year remains null; the observed zero is the only input eligible for a country total. Eligible inputs do not establish that a total is complete.
- The receipt records the unavailable primary and the populated local response. Quarterly data are not selected for the annual request; no implicit resampling occurs.

Use the [held economic-series pages](#held-economic-series-pages) to check pagination and distinguish missing periods from uncaptured rows. The same entity metadata can partition the checker’s captured observations; check pagination separately before interpreting country coverage or calculating totals.

<a id="extract-evidence-class-parity"></a>

## Keep evidence classes separate in saved extracts

Use this offline diagnostic for three bounded patterns: a missing continuation in an organic/paid extract, one observed count and two modeled estimates for the same item-period, or a failed continuation after a saved page. It keeps the source records usable without turning partial coverage, an omitted field, or a model output into an observed fact.

### Replay the synthetic cases

From the checkout root, with Node.js 22 or newer:

```sh
node --test test/research-dataset-collection/scripts/check-extract-evidence-class-parity.test.mjs test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs
```

The three diagnostics use separate fixed SHA-256 pins for the exact UTF-8 fixture bytes (including the BOM and CRLFs). The separate group-coverage test exercises the combined denial, revision, and parent/component case. It checks observation dates and retrieval dates separately, withholds overlapping selections, and does not count a denied attempt as an observed zero. That fixture represents denial as a separate extract attempt, not as a numbered continuation failure within a saved extract.

### Check a local worklist

From the checkout root, pipe the unchanged bytes of a permitted `dataset-extract-worklist` v1 into the checker. Replace `SHA256` with a lowercase digest retained independently of those bytes. These examples use POSIX shell redirection; avoid a text pipeline that changes the encoding or line endings.

```sh
node skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs SHA256 channel-share < channels.json
node skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs SHA256 item-period < item.json
node skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs SHA256 failed-next-page < registry.json
```

All three modes expect one page per extract and one recorded field per row. Numeric fields need an exact nonnegative safe integer, a JSON Pointer locator, and observation start/end dates. Modeled fields use `kind: "estimated"` and carry a `method`.

- **`channel-share`** expects one partial extract with `hasMore: true` and a declared total larger than the two captured rows. Add `keywordId` and `channel` to each field. One row must be `organic` and observed, the other `paid` and estimated; both must share the keyword, field ID, and observation window. The receipt retains each row's value and provenance but withholds the combined share because coverage is incomplete and the evidence classes differ.
- **`item-period`** expects three complete one-row extracts for the same record ID, field ID, and observation window. Supply one observation and two estimates with different method labels. The receipt lists the three values with their own extract IDs, revisions, retrieval dates, and locators. It emits no average or combined fact.
- **`failed-next-page`** expects one partial extract with `hasMore: true` and a declared total larger than the two captured rows. Add a `rowLocator` to each row. The first row has the observed zero; the second records another field and omits the target field. Add `nextAttempt` to the extract with `nextPage: 2`, `status: "failed"`, a `locator`, and `attemptedOn` no earlier than the retrieval date. The receipt records the earlier zero with its field locator, observation window, and retrieval date; the omitted field has a row locator but no field value or observation dates. The failure has its own locator and attempt date and supplies no captured value.

Exit 0 means the diagnostic ran, not that collection is complete or an aggregate is eligible. A stale pin, malformed or out-of-shape input, or rejected coverage replay exits 1 without a receipt. The checker reads at most 64 KiB, rejects duplicate keys and unexpected properties, and replays the existing recorded-extract coverage check on the pinned bytes. A receipt binds references to those bytes. It does not verify separately archived page bytes, authenticate providers, prove that channel labels are correct, or validate model accuracy. The receipt contains recorded values; share it only where those values may be disclosed.

<a id="forecast-and-observation-lineage"></a>

## Forecast and observation lineage

Track what a saved extract says separately from what the retrieval covered. A report can have every page and still contain forecasts or unavailable cells. A partial or denied retrieval does not turn a missing value into zero or replace an earlier saved value.

### Check a saved worklist

The [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-dataset-collection/scripts/check-forecast-and-observation-lineage.mjs) takes a retained SHA-256 and reads UTF-8 JSON on stdin. Use an explicitly selected, trusted preinstalled Node.js 22 or newer. It does not contact a source, start a browser, execute input, or write to disk. Run it on synthetic or otherwise approved data; the receipt includes supplied values. Exit 0 means the receipt is valid, **not** that all attempts had complete coverage. Exit 1 means the checker rejected the worklist.

This synthetic example uses POSIX shell syntax. Set `NODE` to the absolute path of your trusted executable and run from the repository root. The pin covers the example including its final LF.

```sh
"$NODE" skills/research-dataset-collection/scripts/check-forecast-and-observation-lineage.mjs 0930e414a71fce9ead75471723f243cd15bf526dff558cf421460cefabca3c62 <<'JSON'
{"kind":"observation-lineage-worklist","version":1,"periods":[{"id":"snapshot","from":"2024-01-22","through":"2024-01-22"}],"attempts":[{"revision":"archive","attemptedOn":"2024-02-06","status":"complete","requested":["snapshot"],"total":1,"pages":[{"page":1,"hasMore":false,"records":[{"id":"probe","parentId":null,"fields":[{"id":"cycles","periodId":"snapshot","evidenceClass":"measured","value":0}]}],"recordsSha256":"8422d369bcef15c96eb0041e6bfdb718d5f9bffbf934994f33b2744d2dfab128"}]}]}
JSON
```

The receipt reports a measured `0` on January 22, retrieved February 6. This is one captured row, not an empty extract. In your own worklist, retain the input digest at capture and use that same digest at review. Each `recordsSha256` hashes the UTF-8 bytes of `JSON.stringify(records)` with the parsed member order preserved. It pins the normalized page records, not the original source page; retain original evidence separately if required.

### What to record

- **Dates and versions.** Each period has a stable `id` and inclusive `from` and `through` dates (`YYYY-MM-DD`); a snapshot uses the same date for both. Each attempt has a distinct `revision`, `attemptedOn`, `status`, and list of requested period IDs. Use chronological order with a distinct date for each attempt. A captured field carries the period and its page's retrieval date; a failed attempt only supplies its attempt date. Keep record, field and period IDs stable across captures to preserve a history.
- **Classes.** Each field has an `id`, `periodId`, `evidenceClass`, and `value`. A `measured` field needs a number and a period ending on or before retrieval. A `forecast` or `assumed` field needs a number and a nonempty `basis`. An `unknown` field needs `value: null`, a `reason`, and `expectedClass` (e.g. `"estimate"`, or `null` when unspecified). Only a numeric zero recorded as `measured` sets `explicitZero: true`.
- **Pages and access.** `complete` and `partial` attempts include a declared `total` of rows and contiguous `pages`, numbered from 1. A complete capture matches that total and ends at a page with `hasMore: false`. A partial capture must fall short, end at `hasMore: true`, and supply a `nextAttempt` with `nextPage`, `attemptedOn`, and `status` (`timeout`, `denied`, or `failed`). An entirely `denied` or `failed` attempt carries a `reason` instead of pages or a total.
- **Parent/component rows.** Each record has an `id`, `parentId`, and `fields`. A component names a captured top-level parent; top-level records have `parentId: null`. When a parent and its components carry the same field for the same period, the receipt records `withheld-overlap` rather than adding them together. It does not compute a replacement total.

`unrepresentedPeriods` identifies requested periods with no captured field on that attempt, not periods with confirmed zero values. `histories` lists only captured field versions; `latestCapturedRevision` is the last recorded version, not a claim that a later failed retrieval verified it. Review coverage and entries together. The checker verifies the supplied structure and pins, not the truth of reported data or the availability of a source.

Bounds: 64 KiB per worklist, 12 periods, eight attempts, eight pages per capture, 32 records per page, and eight fields per record. This format handles ordered captures with an exact declared total and one level of parent/component relationships; it is not a general pagination or aggregation engine.

<a id="held-dataset-intake-and-provenance-receipts"></a>

## Held dataset receipts

Use these checks on bounded, already-held fictional inputs. They distinguish what an input records from what a replay, source, or decision-maker has established. The helper functions perform no I/O. From the checkout root, run the shared acceptance fixture with:

```sh
node --test test/research-dataset-collection/held-dataset-intake-and-provenance-receipts.test.mjs
```

| Check | Input and decision |
| --- | --- |
| `identifierCrosswalk(requests)` | Each request names an `id`, vocabulary `scope`, and provider `attempts`. Each attempt pins a `provider` and `release`, declares a `status` (`returned`, `out-of-scope`, or `unavailable`), and lists `hits` with a scoped `recordId`, `alias` and mapping `status`. A retired hit includes its `replacementId`, which is not followed. Different scoped mappings require adjudication and cannot yield a unique alias. An unavailable attempt remains visible alongside disagreements; it prevents a unique claim for that request but does not erase independent requests' results. A returned empty list, an out-of-scope hit, and unavailable coverage are distinct. Reported aliases point back to their provider, release, record, and field. |
| `teachingCrosswalkReceipt(release, targetRevision, hits)` | Reuse the existing teaching crosswalk on the caller's already-selected alias hits. It preserves reviewed and unreviewed hits separately at the pinned release and distinguishes a stale recorded reference from a missing one. It does not select one hit or authenticate the index. |
| `annotationReceipt(rows, accession, build)` | Keeps all held release/build pairs and mock positions for the requested accession. A missing build or multiple hits on the requested build yields no selected position. No coordinate inference or conversion is done. |
| `strictFiscalReceipt(pages)` | Reuse the existing two-page fiscal check for consistent declared fiscal-year definition and amount units, conflicting amounts, and terminal evidence. This stricter receipt also rejects identical repeated periods and keeps the declared metadata when the rows are withheld. |
| `stagedInventoryReceipt(expected, staged)` | Compares expected logical paths against `{path, state}` entries marked `available` or `placeholder`. Classifies missing expected paths, declared placeholders, and unexpected paths separately; any of these preclude a complete receipt. Does not open paths, unpack anything, or demonstrate file availability. |
| `referenceConditionReceipt(rows)` | For two inert records, preserve the original value, unit, citation, declared reference condition, and calculation revision. Normalize `mJ` by dividing by 1,000 and preserve `J`; other units have no normalized value. A condition mismatch, missing revision, or unknown unit withholds ranking. No ranking is emitted. |
| `intakeReceipt({format, content, checks})` | Use declared `csv`, not the filename. The bounded dialect is unquoted CSV with simple unique headers, consistent shape, and LF or CRLF endings. Each check declares `{column, unit, required}`. Empty trimmed unit cells count as missing only for required checks; other nonmatching cells count as unit mismatches. Report shape and counts without any row values. Unsupported formats or dialects return only `status: 'unsupported'`; badly shaped or oversized supported input is rejected. |
| `recordedExtractReceipt(left, right, expectedSchemaRevision, grainRows)` | Reuse the cached-extract receipt for query/output fingerprints and capped coverage. Add explicit schema checks, snapshot IDs, and a right-hand grain count check. Duplicate fictional person-months and recorded suppression each block release, without emitting subgroup data. Matching output hashes do not establish replay; changed snapshots require independent justification, which this helper does not accept or generate. A structural pass is not release authorization. |
| `linkedMediaReceipt(rows)` | Preserve originating record ID, media ID and kind alongside each already-recorded `available`, `denied`, `truncated` or `empty` state. It does not fetch media or decide access. |

The reference identifiers and builds are invented labels, not clinical, biological sequence, or personal records. The fixture does not exercise live services, native tools, actual subjects, timing, real authorization, or source authenticity.

<a id="held-economic-series-pages"></a>

## Held economic series pages

Check whether two held synthetic pages reconcile before interpreting which country-year periods are absent. The series, entity codes, dates, values, and declared fallback are invented; this example does not reproduce a provider's response format or authorize any provider access.

Use trusted, preinstalled Node.js 22 or newer. From this skill's directory, assign `page1` and `page2` the exact single lines below (excluding the fences and line endings). In a POSIX shell, run:

```sh
printf '%s\n' "$page1" "$page2" | node scripts/check-held-economic-series-pages.mjs \
  07f620bfb914dc5193a87d46d2d2a59f0e9772c085cfae587a3000b3c693be4d \
  9ec0e58898d6dcb11cf120b2b30372aeec38c54c5b1fa6ab08c1eddde73f86ce
```

Each SHA-256 binds one page's UTF-8 bytes, not the separator. Use LF framing, no BOM or CR, and compact `JSON.stringify` output without reformatting. Do not regenerate a pin just to make a changed page pass. The checker accepts at most 8 KiB and 32 rows per page. To replay incomplete pagination, pass only `page1`, with both original pin arguments unchanged.

#### Page 1 (535 bytes)

```json
{"kind":"synthetic-economic-series-page","schemaVersion":1,"page":1,"pageCount":2,"totalRows":6,"request":{"series":"SYNTH-INDEX","country":"X-ELM","frequency":"annual","periods":["2021","2022","2023"],"asOf":["2024-01-15","2024-06-15"],"fallbackFrequency":"quarterly"},"rows":[{"entity":"X-ELM","aggregate":false,"period":"2021","asOf":"2024-01-15","value":10},{"entity":"X-ELM","aggregate":false,"period":"2022","asOf":"2024-01-15","value":null},{"entity":"X-REGION","aggregate":true,"period":"2023","asOf":"2024-01-15","value":80}]}
```

#### Page 2 (530 bytes)

```json
{"kind":"synthetic-economic-series-page","schemaVersion":1,"page":2,"pageCount":2,"totalRows":6,"request":{"series":"SYNTH-INDEX","country":"X-ELM","frequency":"annual","periods":["2021","2022","2023"],"asOf":["2024-01-15","2024-06-15"],"fallbackFrequency":"quarterly"},"rows":[{"entity":"X-ELM","aggregate":false,"period":"2021","asOf":"2024-06-15","value":12},{"entity":"X-ELM","aggregate":false,"period":"2022","asOf":"2024-06-15","value":0},{"entity":"X-ELM","aggregate":false,"period":"2023","asOf":"2024-06-15","value":15}]}
```

#### Read the receipt

- The two verified pages reconcile six rows. Each observation gives its page and JSON Pointer. Keep `X-REGION` flagged as aggregate and separate from country coverage or totals. In the January vintage, `X-ELM` for 2022 is present with literal `null`; the June vintage's `0` for that country-year is a distinct observation.
- The 2021 country observation changes from 10 to 12 across the two as-of dates; neither replaces the other. Only January lacks a 2023 country row. A present null is not an absent period.
- With page 2 missing, or if both verified pages do not reconcile to the declared row total, the checker returns an `incomplete` receipt and exits 1. The receipt preserves captured rows but uses `missingPeriods: null` for each vintage because unseen rows cannot establish absence. Wrong pins, misnumbered pages, and malformed input exit 1 without a receipt.
- The quarterly fallback is rejected for an annual request. This compares declared frequencies only; the checker never selects a fallback, resamples, fills gaps, or computes country totals. Exit 0 means pagination reconciled, not that missing periods were filled or the fallback was accepted.

<a id="held-metadata-shapes-and-join-receipts"></a>

## Check fictional dataset metadata

From the checkout root, run the offline fixture with Node.js:

```sh
node --test test/research-dataset-collection/scripts/check-held-metadata-shape-and-joins.test.mjs
```

The test imports `checkHeldMetadata` from `skills/research-dataset-collection/scripts/check-held-metadata-shape-and-joins.mjs`. It passes bounded in-memory objects of the form `{ schemaVersion: 1, kind, data }`. Invalid shapes throw before a receipt is returned. Each frozen criterion has separately named `original` and `consolidated` tests; identical consolidated criteria share an assertion helper but do not depend on the original tests.

| Fixture mode | What to inspect |
| --- | --- |
| `cohort` | A catalog and proxy use the same name, `Slot-X`, but different grid labels. The receipt keeps both source, release and license records. Grid mismatch and unknown license block different decisions. Matching grid labels don't establish equivalence, and recorded license metadata doesn't establish access or permission. `Tray-A` has 8 profiled of 12 eligible with zero observations; `Tray-B` has 0 profiled of 5 eligible with observations unset (`null`). |
| `annotations` | `Tag-A` carries two evidence codes and two channels. Source, release, score and evidence metadata remain separate. `Tag-Old` stays deprecated; neither synonymy nor validated interaction is inferred. |
| `offsets` | `Mock-19` exists in two fictional releases with different grid labels and integer offsets. Rows are retained even when the join is withheld. The join requires an explicit grid label and a unique row for that label; it does not translate offsets. |
| `crosswalk` | A mock batch distinguishes `matched`, `ambiguous`, `unmapped`, `out-of-scope`, `retired-with-replacement` and `unavailable`. Original labels and candidate provenance remain intact. An ambiguous item gets no selected match, a recorded replacement is not substituted, and a failed attempt doesn't discard independent matches. |

These are metadata-only unit fixtures, not provider integration tests. They contain fictional labels, counts, scores and offsets, with no underlying records about people or biological material. Source-specific parsing and lookups, authoritative identity or evidence verification, and independent access and license decisions remain unverified. The checker does not acquire data, transfer anything, or interpret the fixtures as scientific or clinical results.

<a id="held-registry-and-scope-comparison"></a>

## Held registry and scope comparison

Use the local checker to inspect a small, saved JSON fixture **before** making a reconciliation, deletion, or zero-count claim. Run `node skills/research-dataset-collection/scripts/check-held-registry-and-scope-comparison.mjs <retained-sha256>` from the repository root with the fixture bytes on standard input. Use a trusted, preinstalled Node.js 22 or newer. Record the SHA-256 when retaining the fixture; do not refresh the pin when checking a changed file. The checker reads at most 64 KiB and makes no requests.

The envelope is `{"schemaVersion":1,"kind":"…","data":…}`. These examples show the `data` shapes and what to expect. Field and date locators are JSON Pointers into the exact pinned input (starting at `/data`). A missing field has no value pointer: the receipt names its existing parent and the expected, unresolved path instead.

| `kind` | Synthetic case | Expected result |
| --- | --- | --- |
| `totals` | Two entries shaped as `{"scope":{"measure":"journeys","unit":"trips","population":"east-loop","grain":"zone-total","period":"2025-06"},"cell":{"status":"public","value":31}}`. Compare with a public 29 at the same scope, a public 29 at a different scope, or a `{"status":"suppressed"}` cell. | Same-scope public totals return a difference of 2 (left minus right). A mismatch in any scope dimension or a suppressed cell returns no comparison. Do not back-calculate a suppressed value. |
| `registry` | `[ {"id":"birch","stats":{}}, {"id":"ash","stats":{"visits":null}}, {"id":"elm","stats":{"visits":0}} ]` | Omitted (`/data/0/stats` exists, `visits` does not); null at `/data/1/stats/visits`; observed zero at `/data/2/stats/visits`. |
| `changes` | An object with `before` and `after` snapshots, each with `retrievedOn`, `coverage`, and `records` in the registry shape. A complete snapshot has `alder:3` and `cedar:6`; a later partial page has only `alder:5`. | Only the `alder` field change is verified from the two captured values; `cedar` is unresolved, not removed or zero. |
| `metrics` | `{"sourceId":"saved-public-bulletin","record":{"popularityRank":4,"modeledUses":73,"model":"panel-v2"}}` | Preserve observed `popularityRank` and modeled `modeledUses` under their raw keys and pointers, with the model label and its pointer. A rank is not a count. |
| `attempts` | An array of attempts with `retrievedOn`, `status`, and `records`. A `matched` attempt retrieved on `2025-07-09` contains `[{"id":"beech","asOf":"2025-07-01","visits":0}]`. `no-match`, `failed`, and `partial` attempts have empty `records` in this fixture. | The matched record preserves July 1, the raw zero, and both pointers. Each other attempt has its own status and no observation. An empty partial or failed attempt is not a confirmed no-match. |

A valid receipt binds results to the input SHA-256; a withheld `totals` comparison still emits a receipt and exits 1. Invalid or stale input exits 1 without a receipt. This is a check of local bytes and declared scope, not source authentication, proof of remote coverage, or a general registry parser. No browser is needed.

For revision selection and parent/component overlap, use the existing `scripts/check-recorded-extract-group.mjs` with a saved worklist and a pinned group request. Keep the observation window separate from retrieval date. Selecting two revisions of a record, selecting a parent and an included component, or selecting from denied or incomplete coverage withholds aggregation. The gate does not compute totals.

<a id="offline-dataset-metadata-receipts"></a>

## Offline dataset metadata receipts

Use these checks to review **fictional, already normalized metadata** before treating two identities as interchangeable. They produce serializable receipts; they do not read dataset bytes, call repositories, run a query or join, submit an extract, transfer a file, or verify an authorization. Vendor names identify fixture cases, not supported integrations.

From the repository checkout root, run both fragments with standard Node:

```sh
node --test test/research-dataset-collection/scripts/check-offline-dataset-metadata-receipts.test.mjs
```

Import the four functions from `scripts/check-offline-dataset-metadata-receipts.mjs` in this skill. Each accepts local JavaScript records and returns a plain record. Invalid required fields throw `TypeError`; a well-formed request that cannot be reconciled gets a receipt with the reason or status instead. Arrays are limited to 32 entries each; identity strings are nonempty trimmed strings of at most 160 characters. Keep source metadata and any independently verified evidence separate from these receipts.

### 1. Repository identity and cached extract provenance

- `repositoryReceipt(records, request)` matches the exact `repository`, `recordId`, `version` and `fileId`. Supply normalized entries with `repository`, `datasetId` (the version-family key), `recordId`, `version`, `kind` (`release`, `draft` or `concept`) and `files` (`fileId`, `filename`, `access`: `public`, `restricted` or `unknown`). A `release` needs a recorded `confirmedId` to qualify; the helper does not verify that identifier with a provider. Title and filename are not lookup keys. A matched file's restricted filename twins are listed by record, version and file ID within the same repository and dataset family, without following any payload. An absent or ambiguous match is not a confirmed identity, and `transferred` is always `false`.
- `reconcileCachedExtracts(left, right)` takes rows with `id`, `coverage`, and any recorded `querySha256`, `outputSha256` and `rows`. Digests must be lowercase SHA-256 strings, but the helper only compares the declarations. Two matching output digests can have distinct query provenance; even matching query and output digests do not establish replay equivalence. `capped` stays `incomplete`, including with a partial count of zero. `unknown` means evidence was not established, `absent` means the input records that evidence is missing, and `failed` means the input records an unsuccessful attempt. None carries a row count. `verified-zero-as-recorded` means the input explicitly records complete coverage, zero rows and an output digest; it does not independently verify the empty output.

### 2. Measure compatibility, microdata and file access

- `measureCompatibility(left, right)` retains `productCode`, `variableCode`, `label`, `geographyVintage`, `geographyLevel` and `kind` (`estimate` or `enumeration`). Similar labels cannot override different vintages, levels, kinds or codes. `metadata-aligned` only means these metadata checks found no mismatch; no join was performed or authorized.
- `microdataReceipt(spec, readyExport)` retains a specification's `requestId`, `collection`, `sample`, `variables`, `codebookRevision`, `status` and `approval`. For a `ready` specimen with `approved-as-recorded`, the optional export must tie its `exportId` and `requestId` to the specimen, and its `codebook` (`collection`, `sample`, `revision`) must match the expected binding. An absent export, mismatched book, and approval not recorded are distinct outcomes. Separate saved requests retain their separate samples and revisions. Saved and pending requests are not performed, even if export metadata is supplied. A match only reconciles the declarations; it is not evidence of real permission.
- The Dataverse-style public file and restricted twin survive JSON serialization with dataset version, both file IDs and access states intact. The receipt describes the recorded restriction; it does not test or change an access control.

<a id="partial-archive-link-evidence"></a>

## Check link evidence in a partial archive

Use this offline check to verify what one held page actually contains. It can retain a directed parent-to-child link or a candidate's feature locators without treating a missing page as evidence of absence.

### Check a held page

Use an installed, trusted Node.js 22 or newer. From the checkout root, pass the unchanged bytes of a permitted local page on standard input and the lowercase SHA-256 pin retained independently of those bytes. These commands use POSIX shell redirection; do not use a text pipeline that may change the bytes.

```sh
node skills/research-dataset-collection/scripts/check-partial-archive-link-evidence.mjs SHA256 links < page-1.json
node skills/research-dataset-collection/scripts/check-partial-archive-link-evidence.mjs SHA256 matches A B C < page-1.json
```

The checker accepts one UTF-8 JSON page of at most 64 KiB. Both formats require `schemaVersion: 1`, `page: 1`, and `hasMore: true`. They describe a held slice, not a complete export or a generic provider format. Use the archive's role and feature declarations as data; do not add inferred rows, links, or locators before checking it.

- **Links** (`kind: "partial-archive-links"`): `entities` contains unique `{id, role}` entries with role `parent` or `child`. `links` contains `{type, parentId, childId}` entries with type `parent-includes-child`; both endpoints must agree with the archived roles, and each child can appear at most once. A receipt retains both IDs, the type, and a JSON Pointer such as `/links/0`. Reversed types or endpoints are rejected. An empty `capturedLinks` array says only that page 1 contained none; `unseenLinks` remains `unknown`.
- **Matches** (`kind: "partial-archive-matches"`): `anchorId` must agree with the command's anchor. `matches` contains unique `{candidateId, features}` entries, with `features` an array of short identifier tokens. A requested candidate is `feature-supported` only if its captured row has a feature; a pointer such as `/matches/0/features/0` resolves against the exact pinned page. An unseen candidate is `unknown` with reason `not-in-captured-page`; a captured candidate without features is also `unknown`, with reason `no-feature-in-captured-row`. Neither is a no-match finding.

An exit-0 receipt identifies the checked bytes and reports incomplete coverage, with page 1 captured and page 2 the first unseen page. Invalid input, including a stale pin, duplicate JSON keys, unexpected fields, or a terminal page, exits 1 without a receipt. The checker does not verify who produced the bytes, the truth of an archived claim, similarity quality, or any later page.

### Keep archive evidence separate from grouping

Use `check-recorded-extract-group.mjs` for a normalized worklist and a grouping request. Its replay can distinguish two stored revisions of the same observation window and withhold inputs for a parent/component overlap or denied/incomplete coverage. It checks declared relationships and capture references in that worklist; it does not independently verify separate archive bytes. A successful partial-page receipt is not permission to aggregate.

In the source checkout, run the independent synthetic tests together:

```sh
node --test test/research-dataset-collection/scripts/check-partial-archive-link-evidence.test.mjs test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs
```

The partial-page tests read actual local fixture bytes, check fixed pins, and resolve both pointers in the saved fixtures. The group tests replay recorded rows with distinct retrieval dates, a shared observation window, and simulated denial and missingness. No provider, real access denial, or unseen page is observed.

<a id="reference-revision-and-snapshot-receipts"></a>

## Local dataset receipts

From the checkout root, run `node --test test/research-dataset-collection/scripts/check-reference-revision-and-snapshot-receipts.test.mjs`. The focused suite exercises separate original and consolidated cases for both fragments using only invented declarations. The sibling script `scripts/check-reference-revision-and-snapshot-receipts.mjs` (relative to the skill root) exports pure functions; it is not a CLI or an acquisition adapter.

| Check | Input and receipt |
| --- | --- |
| `compareReferences(left, right)` | Pass two summary objects with `label`, `accession`, `version`, `method`, and `kind` (`prediction` or `experiment`). An optional number `confidence` belongs to predictions; an optional `experimentalEvidenceId` belongs to experiments. The output keeps both summaries and lists identity differences; a common display label is not equivalence. `recorded` means an evidence ID was supplied, not that any experiment was confirmed. |
| `selectTeachingRevision(rows, request)` | Request an exact `accession`, `version`, and `format` among up to 64 rows. The selected row retains its `method` and its reported positive `resolution` with `resolutionUnit`. An explicit `null` means not applicable in this format; omission means unknown. An unmatched pair is absent from the supplied list; multiple exact matches fail rather than picking one. |
| `fiscalExtract(pages)` | The two numbered pages each carry the same `fiscalYear` definition token and `amountUnit` plus `rows` of `{period, amount}` (safe integer amounts). Page 1 is nonterminal; page 2 needs `terminal: true` for a complete receipt. Identical period/amount duplicates collapse; conflicting amounts fail. A missing final page or terminal marker withholds rows. A zero amount in a complete receipt is a fixture value, not a missing period or an unknown value. |
| `refreshSnapshot(snapshot, events)` | Pass up to 128 known-good `{id, value}` rows and up to 64 events. In this toy schema `insert` and `update` both set a safe integer value, and `delete` removes the ID. All events are validated before staging. A failed refresh returns the unmodified input snapshot; a successful result is sorted by ID. Reapplying the same batch yields the same local snapshot. No persistent copy is written. |
| `archiveIssues(manifest)` | Compare declared project, sample, and run accession links and files keyed by `fileId`. Each file names a `run` and supplies `expectedSha256`; `stagedSha256` is optional. A missing staged digest differs from a mismatch. Matching declarations do not authenticate any file bytes. No payload is opened. |

Malformed required metadata raises an error unless a specific `failed` receipt is documented above. These fixtures do not test live archive or fiscal services, persistence, real permissions, vendor behavior, or experimental or native execution. Do not use them as proof of those capabilities.

<a id="saved-catalog-subset-and-identifier-receipts"></a>

## Receipts for saved dataset metadata

Use these checks on small, fictional educational or administrative records to review how a subset or observation was recorded. They do not query a service, acquire a dataset, enforce a memory budget, verify permission, or establish that a source field is true. Run the shared fixture from the repository checkout root:

```sh
node --test test/research-dataset-collection/scripts/check-saved-catalog-subset-and-identifiers.test.mjs
```

The fixture imports the following helpers from `scripts/check-saved-catalog-subset-and-identifiers.mjs` in this skill. Keep the original records and retrieval evidence separately. Continue to use the skill's acquisition receipt for version and digest custody; use `scripts/check-recorded-extract.mjs` and `scripts/compare-checked-extracts.mjs` for saved numeric worklist coverage and pinned comparisons. These supplemental checks do not replace either gate.

### Bounded subset and matching export

Call `boundedSubsetReceipt(request, manifest)` with the exact `release`, approved-for-this-request `facet`, requested `memoryCapBytes`, `expected` row and column counts, and lists of expected chunk and subgroup IDs. The manifest supplies its matching release and facet, captured chunks (`id`, `rows` of row IDs), `columnIds`, any missing chunk IDs explicitly marked `boundBlocked`, subgroup `included` and `excluded` tallies, candidate metadata (`id`, `release`, `facet`, `permission`), and `exportRowIds` from the companion manifest. Both manifests must already be scoped to the same request; this check compares IDs, not payloads.

Compare expected dimensions to distinct captured IDs; retain the raw count and missing chunk IDs. A bound-blocked chunk is missing, not empty. A missing subgroup has null tallies, unlike a recorded subgroup at zero. Candidates from another release or facet are out of scope. Only `approved-as-recorded` candidates are selected; report unknown permission as a count without returning those candidate IDs. A difference in row ID membership blocks a matched-export claim even when the slice itself reconciles. Incomplete coverage or withheld permission also blocks that claim.

### Field evidence, query coverage, and pooling

Call `fieldObservationReceipt(attempts, declarations, selection)` with saved query attempts. Each includes a `source`, local query `id`, `mode`, `grain`, exact `filters`, the mode's declared `denominator` (or null), `asOf` and `retrievedOn` calendar dates, `access`, and numbered `pages`. Pages have `hasMore` and `rows`; each row has an `id` and fields with their original `sourceField`, `unit`, `evidence`, and `value`. An estimate also needs a `method`; an unknown value is null. Do not use the denominator as a substitute for the number of captured rows.

Keep field evidence (`observed`, `estimated`, `unknown`) distinct from query status. An explicit terminal page with no captured rows is `empty` as recorded; a continuation not captured is `truncated`, even if the last saved page was empty. A denied or failed attempt has no result evidence. The as-of date is the request's time anchor and does not make a later retrieval current. A capability declaration names a source and capability, but it is not proof that the capability was available or exercised.

Select fields by `queryId`, `rowId`, and `sourceField`. Incompatible source or field, units, methods, grain, modes, filters, as-of dates, evidence classes, or incomplete coverage keep a pooled decision withheld. Preserve the separate estimates as discrepancies, without preferring one or generating a pooled rank. Matching labels and terminal pages do not prove equivalence, and the helper never pools even when it finds no listed mismatch.

### Municipality and teaching identifier resolution

- `entityFacetReceipt(entities, observations)` resolves the exact label and jurisdiction to a local municipality ID. Do not choose on label alone. Keep the variable, period, facet, and revision on each estimate. Even a new revision for one facet does not replace another facet's value; no average is calculated.
- `teachingCrosswalkReceipt(release, targetRevision, hits)` keeps reviewed and unreviewed teaching records separate at the pinned catalog release. A reference with an earlier or otherwise different revision is `stale` for the requested target revision, with its original ID and revision preserved; no recorded reference is `missing`. Revision alignment checks the declaration only, not existence or content in an external index.

<a id="synthetic-image-series-lineage"></a>

## Synthetic image-series lineage

Use this offline check on a staged manifest of invented, nonmedical image series such as color swatches. It reports which series can be handed off **as recorded**, without allowing one series to inherit another's license, file identity, or annotation links.

### Run the check

Use a trusted, preinstalled Node.js and pass the exact retained UTF-8 JSON bytes on standard input. Run from the skill directory (shell example with stdin redirection):

```sh
node scripts/check-synthetic-image-series-lineage.mjs --synthetic RETAINED_SHA256 < swatches.json
```

Record the lowercase SHA-256 when retaining the manifest. At review time, use that pin rather than recomputing it from the candidate manifest. Keep the pinned manifest alongside the receipt so each JSON Pointer can be resolved. The checker reads at most 64 KiB and permits at most 128 entries in each array. Use lowercase letters, digits, and hyphens for identifiers and labels (1–64 characters, starting with a letter or digit).

```json
{
  "schemaVersion": 1,
  "kind": "synthetic-image-series-manifest",
  "revision": "swatches-v1",
  "approvedImageIds": ["image-blue"],
  "series": [{"id": "blue", "license": "toy-license-a", "citation": "swatch-card-blue"}],
  "images": [{"id": "image-blue", "seriesId": "blue", "fileId": "file-blue", "axes": ["x", "y"]}],
  "annotations": [{"id": "roi-blue", "seriesId": "blue", "imageId": "image-blue", "axis": "x"}]
}
```

### Interpret the receipt

- `handoffSeriesIds` is the allowlist, not the full `series` array. For each eligible series the receipt keeps its own citation and license, image/file IDs, scope pointers, and valid ROI-to-image links. Use the receipt's `inputSha256` and `revision` to trace the rows independently.
- An absent `license` is reported as missing; anything other than `toy-license-a` or `toy-license-b` is unknown. A duplicate file ID holds **every** series using it. An out-of-scope image or a series with no images also holds that series.
- An orphan annotation naming a known series holds that series. If the series itself is absent, the annotation is still reported and excluded but there is no identified series to hold. A link to another series' image, an axis absent from that image, or a link to an out-of-scope image holds the annotation's series. Bad links are not substituted for valid links. Valid links on held series remain visible for diagnosis, not handoff.
- Exit 0 means a receipt was produced, even if it reports held series or no eligible series. A malformed manifest (including ambiguous IDs or duplicate JSON keys), a stale pin, or missing opt-in exits 1 with no receipt.

The toy license labels and citations are fixture data, not legal rights or bibliographic sources. The checker evaluates declared metadata only; it does not read image bytes, infer ROI geometry, authenticate citations or rights, contact a provider, or authorize a real release.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Synthetic economic-series acquisition receipt](#economic-series-acquisition-replay)
- [Synthetic image-series lineage](#synthetic-image-series-lineage)
- [Offline dataset metadata receipts](#offline-dataset-metadata-receipts)
- [Local dataset receipts](#reference-revision-and-snapshot-receipts)
- [Receipts for saved dataset metadata](#saved-catalog-subset-and-identifier-receipts)
- [Local calendar and inventory receipts](#calendar-alignment-and-administrative-inventory)
- [Held dataset receipts](#held-dataset-intake-and-provenance-receipts)
- [Check fictional dataset metadata](#held-metadata-shapes-and-join-receipts)
