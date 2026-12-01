# research-data-preparation references

Worked examples and method guides for the research-data-preparation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="annotation-alias-intervals"></a>

## Annotation aliases and intervals

Use the [pinned candidate lookup rule](#read-the-candidate-lists): keep the literal input and all eligible candidates with their revisions rather than selecting a replacement. Pin the range convention and declared extent independently of lookup. The examples contain fictional labels only, no biological data or engineering, actual reference service, license or external approval.

### Qualified aliases and inclusive extents

A qualified alias returns the exact placeholder ID and release. An unqualified alias retains both candidates without choosing. Compare inclusive one-based offsets with the declared length; preserve the two member releases even when one row is out of range.

The held metadata replay tests the original and consolidated criteria separately; release tags do not authenticate a source.

### Versioned lesson aliases

A supplied catalog namespace narrows lookup, not the historical records. The fictional page intervals are one-based and inclusive; retain both source releases and the rejected interval with its reason. This does not show organism-qualified lookup or protein annotation.

### Fictional reference coverage

Treat the organism and release labels as opaque teaching metadata. Pin the fictional source, release, label scope and exact eligible background. Keep unmapped and out-of-scope results separate, and scoped IDs distinct from reference IDs. Denominators count distinct eligible IDs, not input rows; multiple aliases to one accepted ID count once. Withhold the summary without a background, and block export if terms were not recorded. The fictional-use marker is not a license or authorization.

### Retired alias control

Retain both candidate IDs and reviewed flags for the ambiguous retired teaching label. Report the end beyond the declared inclusive extent. Keep eligible, ambiguous, unmapped and outside-scope decisions with their release; recorded review flags do not establish approval.

<a id="calibrated-coordinate-alignment"></a>

## Calibrated coordinate alignment

Before comparison, bind each input revision to its original coordinate basis and units. A supported transformation must name its source and target bases; assigning a declaration is not a transformation. Preserve rejected records and do not compare equal-looking coordinates on incompatible bases. All points, grids, frames and observations here are fictional.

### Frame, epoch, and time basis

Keep the input revision, original frame, epoch, time-scale label, unit and per-axis units. If metadata is missing or inconsistent, hold the comparison. A correction must have its own revision and does not overwrite the source declaration. A raw UTC/TT mismatch is a hold, not an invitation to relabel either source.

Record both calibration and transformation against each source revision. Calibration identifies input and output units; transformation identifies its input and output bases. The fixture applies explicit scales and offsets for invented frames and epochs. It does not convert time scales or map real sky coordinates.

In the near-threshold image/survey fixture, `0.125` in the common unit is inside the inclusive tolerance `0.125` and outside `0.124`. Hold without the frame, time basis, tolerance or complete alignment receipt.

### Linear WCS control

The separate FITS control rereads an invented primary-image header from encoded bytes. Use one-based linear WCS control points with independently seeded world coordinates and check both directions at `1e-10`. This does not validate a general FITS reader or WCS implementation.

### Projected overlay and dated slices

Require a CRS on each input. Assign a CRS only from evidence about the existing coordinates; assigning metadata is not transforming coordinates. Pin an appropriate projected comparison CRS, transform mismatched inputs explicitly, retain the input and output CRS, and reject area calculations in angular coordinates. Validate geometry before the overlay and again after serialization and reimport. Check feature IDs and area against a declared absolute tolerance; never assume round-trip equality from row count alone.

Declare the predicate and preserve the full set of matches for each input ID. In the fictional classroom grid, `inside` matches `west`, `shared` matches neither rectangle under `within` and both under `intersects`, and `outside` matches neither. Keep the border disposition separate from an outside point even if neither has a `within` match. The replay rejects missing CRS, a mismatched input CRS, angular area, a self-crossing ring, and a tampered export. It uses a fixture-local linear transform and rectangular polygons only; this is not a general CRS, geometry, or file-format library.

For dated layers, pin grid identity, time unit and slice labels; reject dates not covered by the slices rather than silently dropping points. Retain point, grid cell and date IDs.

### Projected point map binding

Bind the map specification to the exact projected rows. Keep the declared neighborhood and the observed pairs as a descriptive check, not an independence test.

The classroom dated-layer check finds equal-sign residuals within both clusters without rendering a map. The held point-map replay separately checks interior, border and outside IDs against one rectangle, two same-sign neighboring pairs, and rejection of missing CRS and angular area. Its original and consolidated assertions are separate; grid and scale are fixture definitions, not native CRS definitions.

### Integer grid raster difference

Pin both scene revisions, the common grid, the per-scene origin and the original red, near-infrared and cloud values. Compare by aligned grid coordinate, never array position; mark non-overlap and clouds separately and leave their deltas null. The fixture includes invariant controls, a spurious cloud difference and one clear changed pixel. This is integer translation on a one-row grid, not reprojection or an imagery adapter.

### Incompatible coordinate metadata

Equal numeric coordinates are not enough. Reject a different frame or epoch when the alignment only supports the original basis. Reject incompatible time scales rather than assuming a conversion.

This false-agreement case remains separate from the [linear-WCS control](#linear-wcs-control); it does not convert time scales.

<a id="codebook-matrix-and-semantic-round-trip"></a>

## Offline data preparation receipts

Use these examples when a prepared-data handoff needs to show how values, axes, and exclusions survived a transformation. They extend the skill's raw-data, join-count, and digest checks without replacing them. The examples use fictional records and generated numbers only.

From the repository root, run `node --test test/research-data-preparation/codebook-matrix-and-semantic-round-trip.test.mjs`. The fixture uses local, in-memory data and Node's standard library. It is a replay of the checks below, not evidence about an external dataset or tool.

### Table and availability checks

- **Codebook and attrition.** [JSON and JSON Lines pins](#json-and-json-lines-pins).
- **As-of availability.** [Reported date and side totals](#reported-date-and-side-totals).
- **Import round trip.** [JSON semantic round trip](#json-semantic-round-trip).
- **Sample-to-matrix lineage.** [Classroom manifest control](#classroom-manifest-control).

### Axis and measurement checks

- **Normalization.** [Normalization axes](#normalization-axes).
- **Nested records.** [Nested record dispositions](#nested-record-dispositions).
- **Numeric traces.** [Calibrated trace window](#calibrated-trace-window) and [Generated peak controls](#generated-peak-controls).
- **Tile lineage.** [Numeric tile reassembly](#numeric-tile-reassembly).

If a required reference, revision, or semantic declaration is missing, keep the affected finding open. A digest identifies the bytes replayed; it does not establish approval, origin, scientific support, or suitability for a real application.

### JSON semantic round trip

Keep distinct missing tags and category labels in the schema and values in the export. Refuse numeric comparisons involving a missing tag. Encode valid dates as integer days from the declared UTC date origin; record invalid dates as rejected, not coerced. Match the requested weight type to the declared type before export; a sampling weight is not a frequency weight. This is a JSON fixture, not proof of native format interoperability.

<a id="evidence-revision-feature-and-cohort-ledger"></a>

## Offline evidence revision ledger

From the repository root, run `node --test test/research-data-preparation/scripts/check-evidence-revision-feature-and-cohort-ledger.test.mjs`. The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-preparation/scripts/check-evidence-revision-feature-and-cohort-ledger.mjs) uses one invented snapshot. The tests check the original scenarios separately from the consolidated requirements. Accession-like labels, cohort labels, and measurements are fictional; the fixture contains no sequences or data about people.

### Revision conflicts

Preserve all conflicting revisions and their dispositions without selecting a consensus.

**Independent evidence ledger.** `revisionLedger(snapshotRevision, revisions)` retains each accession, submitter, revision, grade, caveat, and disposition. It lists the distinct submitted grades when they disagree for the same accession. It does not choose a grade. Missing score versions and unresolved assemblies get separate row-level flags, even when both occur in one row. Duplicate accession/submitter/revision keys are rejected. Recommendations and diagnostic classifications are not output fields. The input digest identifies the UTF-8 JSON serialization of `{ snapshotRevision, revisions }`, not the authority of its inputs.

**Separate offline metadata-integrity replay.** The original and consolidated tests keep the two mock revisions and their review statuses. A disagreement stays unresolved; missing score version and an assembly-pin mismatch are reported separately. Neither checker establishes consensus, provider or release authority, or actual assembly resolution.

### Feature evidence and cohort totals

- **Feature evidence.** `compareFeatureEvidence(expression, association)` keeps the numeric bins and curated association in distinct rows, even if their supplied feature IDs match. A missing or mismatched release blocks pairing. A matching release permits a pair without merging the records or inferring any relationship. Study, trait, and ancestry are copied as scope labels, not interpreted. A missing summary-statistics file yields `fullCoverage: false`; a supplied file label is not checked and leaves `fullCoverage: null`.
- **Cohort totals.** `compareCohorts(left, right)` does not pair a shared display label across different releases or build labels. In the fixture, the counts 3 of 12 and 4 of 32 stay in separate rows, alongside fractions 0.25 and 0.125. A zero denominator has no frequency. Counts must be nonnegative safe integers and cannot exceed their denominator.

This replay checks local metadata integrity only. It does not access a provider, verify publication or submitter authority, validate external files, translate builds or identifiers, or establish real-world coverage.

### Keyed numeric feature export

For already tabulated numerical features, check file/source-to-sample identities against a separate manifest. Collision and swapped-label examples both block export, but only the first repeats a sample ID. Use distinct source IDs and retain feature ID, sample ID, source digest, the mass-axis field and its toy unit, raw retention and unit, normalized seconds, and confidence label through JSON serialization. This is a check on in-memory toy source-file records and export metadata, not instrument acquisition, a native file-format reader, or chemical processing.

This control concerns keyed export, not the separate release-pairing contract above. The focused checkout selector reuses the same case.

<a id="filing-fact-comparability"></a>

## Filing fact comparability

Pin issuer, period, currency, unit, fact locator, filing accession and form. Compare compatible records only; keep consolidated and segment facts separate and do not silently replace an original with an amendment. An untraced bridge stays blocked. These are mock filings, not live data, publication verification or investment evidence.

### Accession selection and restatement

Require an accession, selection rationale and intended comparison. Sum only declared disjoint segments from the same filing, tag, period, currency and unit. Keep original and amended accessions and form variants; the restatement moves from 10 to 12 without erasing the original. The separate toy bridge from 9 cash to 12 earnings is blocked without the locator for adjustment 3; the located control proves arithmetic only, not locator authority.

### Reported date and side totals

Include a filing only if its reported date is on or before the inclusive cutoff, even when its event occurred earlier. Keep filing dispositions and expected-versus-observed source coverage alongside side totals. Use integer minor units and group by source and currency before computing a net. No currency conversion, pooled total, or zero for an unobserved source is inferred. A source with one eligible filing is observed, not necessarily complete.

### Two-issuer negative control

Use the [segment, amendment and bridge rules](#accession-selection-and-restatement) above on both issuers. The separate negative control rejects a raw cross-period or cross-currency difference and holds the untraced adjustment without pooling amended and original figures.

<a id="financial-series-comparability"></a>

## Financial series comparability receipt

Before joining series or computing a return, record the cutoff, period grid, series definitions, session alignment, and corporate-action reference. A missing or incomparable input should produce a reason, not a numeric result.

### Offline example

From the repository root, run `node --test test/research-data-preparation/financial-series-comparability.test.mjs`. This example is self-contained and uses only invented releases, outcomes, sessions, and prices.

- **Monthly vintages:** At the inclusive cutoff `2024-07-15`, select the latest available release per month and left-join the month grid to the corresponding calendar-quarter outcomes. March uses `31`, not the post-cutoff revision `99`. April's release is on the cutoff and is included. May has no release, and June has only a later release; both months retain their Q2 outcome but have a null monthly value.
- **Daily observations:** Keep the series identifier, interval, units, close time basis, and raw or split-adjusted definition with each observation. The throttled session stays in the receipt as `unobserved` with a null close and reason `throttled`; the subsequent return is also unobserved.
- **Event and return:** The Saturday event has no session without an explicit alignment rule. The fixture's `next-session` rule maps it to Monday, the synthetic split session. Retain the recorded action ID on the split-day observations, and block the Friday raw to Monday adjusted comparison. The adjusted-to-adjusted control gives `0.10`.

The test checks these observations separately and checks them together in one receipt. It does not validate a live feed, infer an exchange calendar, derive adjustment factors, or handle real release timestamps, ties, or data corrections. Its quarter mapping and date-only cutoff are fixture conventions, not defaults for external data.

### Price denominator and archive gaps

For prices, record the denominator before conversion (for example, credits per pack versus credits per item) and keep the unavailable month on the requested period grid. For archived series, retain the original release date and unit; an explicitly suppressed value remains null with a reason, while a reported zero stays zero. This control supplements the [split-day and cutoff replay](#offline-example) above; unavailable, suppressed and reported zero are separate states.

### Saved-page cutoff and resampling

Use the inclusive availability cutoff from the [monthly-vintage example](#offline-example) above, without conflating observation and availability dates. Verify coverage of both saved pages, then choose the latest eligible compatible revision per observation. Keep the excluded later revision and reason; it only supersedes the older one at the later cutoff. Require an explicit grid and aggregation policy: sum monthly deliveries and take the last quarterly inventory reading. Reject mixed units and unspecified resampling without imputation or conversion. Held pages and ISO dates do not establish a live provider protocol.

<a id="frozen-data-lineage"></a>

## Frozen preparation receipts

This R24 fixture checks data lineage before handoff. From the checkout root, run `node --test test/research-data-preparation/scripts/check-frozen-data-lineage.test.mjs`. The cases share one local replay; every record and release is fictional. The replay is proposed, not executed or verified here.

| Case | What to retain and what to block |
| --- | --- |
| `S-749aa24336118743` Park raster | [Integer grid raster difference](#integer-grid-raster-difference). No reprojection. |
| `S-764537c77f5fd119` Codebook | [Paired JSON and Markdown](#paired-json-and-markdown). Exact fixture bytes only. |
| `S-7f9402147d6bfbd8` Trace identity | [Pinned response and locators](#pinned-response-and-locators). No instrument decoding or lookup. |
| `S-b6d4174aae5a2348` Cell representation | [One-site cube and occupancy](#one-site-cube-and-occupancy). No native conversion or materials-tool claim. |
| `S-c7cee75ff759a36d` Waveform handoff | [Sample grid and mask](#sample-grid-and-mask). No clock observation, interpolation or clinical interpretation. |
| `S-cb0c0b55b59caf6c` Accession lineage | [Series-only and label controls](#series-only-and-label-controls). No live lookup. |
| `S-d4d71838db14c132` Teaching reference receipt | [Fictional reference coverage](#fictional-reference-coverage). No license or authorization. |
| `S-d481838ce46ac067` Annotation identity | [Distinct eligible IDs](#fictional-reference-coverage) and [Retired alias control](#retired-alias-control). No real reference authority. |

These receipts test only the local schema and handoff decisions. Organism and review tags are literal fixture metadata: no real human or biological data, reference databases, biological engineering, provider execution or external authority are involved.

<a id="held-event-window"></a>

## Offline announcement event windows

From the repository root, run `node --test test/research-data-preparation/scripts/check-held-event-window.test.mjs`. The test checks six invented announcements against a frozen calendar and hand-calculated expected rows. It uses no market feed, exchange calendar, or options model.

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-preparation/scripts/check-held-event-window.mjs) exports the frozen `events` and `sessions` and the function `eventWindows(events, sessions)`. Each session has a unique `session` label, UTC `closeAt`, a `basis` label for the close, and a positive `close` (or `null`). The calendar is for a single series and must be in strictly increasing close-time order. Each event has a unique `id`, UTC `announcedAt`, finite `actual`, `consensus`, and a nonnegative `suppliedOptionsImpliedMove` expressed as a fraction. Use `null` for a missing consensus or implied move; use UTC timestamps with second precision and a `Z` suffix.

Use the first scheduled close strictly after the announcement as the event session, and the preceding scheduled close as the baseline. An announcement at the close rolls forward just like one after the close. Reject an event if the calendar cannot provide both sessions; do not shift the window to skip missing prices. Surprise is `actual − consensus` in the original units; with no consensus it is undefined, represented as `null`. Realized return is `(event close − baseline close) / baseline close`; it is `null` with a `returnIssue` when either close is missing or their basis labels differ. The supplied options-implied move is copied into its own column, never used to compute or fill the realized return.

| Event | Baseline session | Event session | Surprise | Realized return | Supplied options-implied move |
| --- | --- | --- | ---: | ---: | ---: |
| A | June 3 | June 4 | 2 | 0.10 | 0.07 |
| B | June 4 | June 5 | -3 | -0.10 | 0.05 |
| C | June 5 | June 6 | `null` | 0 | 0.04 |
| D | June 7 | June 10 | 4 | -1/6 | 0.09 |
| E | June 10 | June 11 | 0 | 0.25 | `null` |
| F | June 11 | June 12 | 4 | -0.20 | 0 |

D is announced at 18:00 UTC on June 7, one hour after the shortened session closes. The next scheduled close in the fixture is June 10; the return uses the June 7 close of 120 and June 10 close of 100. The fixture checks this convention only. The checker does not establish that a supplied calendar is complete or that matching basis labels describe genuinely comparable prices.

<a id="keyed-codebook-export"></a>

## Keyed codebook export

Generate every representation from the same field records with schema-based IDs, field digests, input locators and the prepared-output digest. Trace derived fields through their inputs and keyed joins. Keep unmatched left rows with null derived values where inputs are missing; an observed unknown code such as `97` is unresolved, not missing. A byte pin is not approval or provenance evidence.

### JSON and JSON Lines pins

Hash the UTF-8 `JSON.stringify` bytes of each field entry before adding its digest. The independent output pins cover JSON and JSON Lines. The receipt records four input rows, one exclusion and two many-to-one room and factor joins. Use the left rows entering each join for its match rate: `2/3` and `1/3`. Count null field values as missing; do not count an unresolved observed code as missing. The derived `adjusted` value is null without minutes or multiplier; its locator follows the multiplier to the exact input revisions and join export.

### Paired JSON and Markdown

Render Markdown from the same JSON field entries, with stable IDs, field and source digests and a separate prepared-output pin. In this paired rendering case preserve the adjusted-field expression and its input locators alongside each join’s matched, unmatched and output counts. The exact bytes and row assertions are independent of the JSON Lines case.

### Contested codebook locators

Keep both revision-qualified section locators for `course-band = 9`. Do not emit a derived category or missing-value replacement while the sections disagree. A locator for another field does not resolve the disagreement.

An unresolved conflict between pinned locators is distinct from a code absent from the dictionary.

<a id="label-coverage-and-metadata-lineage"></a>

## Fictional metadata integrity replay

From the checkout root, run the focused tests with Node.js:

```sh
node --test test/research-data-preparation/scripts/check-label-coverage-and-metadata-lineage.test.mjs
```

The fixtures are small and offline. The test file separates original from consolidated assertions. The [fixture adapter](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-preparation/scripts/check-label-coverage-and-metadata-lineage.mjs) reuses the local annotation crosswalk, pinned vocabulary registration, and synthetic pyramid audit rather than duplicating their checks.

| Fixture | What the tests check |
| --- | --- |
| Numeric matrix and recorded labels | [Expected label coverage](#expected-label-coverage) |
| Fictional catalog crosswalk | [Qualified aliases and inclusive extents](#qualified-aliases-and-inclusive-extents) |
| Pinned evidence ledger | [Evidence codes and registration](#evidence-codes-and-registration) |
| Two fictional slide grids | [Two-grid snapshot control](#two-grid-snapshot-control) |

The fixtures exercise metadata behavior, not native formats, live lookups, model inference, or clinical data processing. No approval record for an annotation source is supplied: the original evidence-ledger authority condition remains open even if its local behavior test and the consolidated assertions pass. The example vocabulary and release tags do not attest to external provenance or authorization.

<a id="metadata-round-trip-and-revision-lineage"></a>

## Offline metadata integrity replay

From the checkout root, run:

```sh
node --test test/research-data-preparation/scripts/check-metadata-round-trip-and-revision-lineage.test.mjs
```

The tests exercise original and consolidated checks separately. All labels, arrays, offsets, and accession-like identifiers are fictional. The checker works only on fixture objects and in-memory JSON. Nothing is looked up, inferred about real records, or written back to a source.

| Case | What to check |
| --- | --- |
| `S-f357fb09daabcbb4` | [Translation and occupancy](#translation-and-occupancy). This is not a native materials-format or general symmetry check. |
| `S-6bc0004774f376d6` | [Half-open interval round trip](#half-open-interval-round-trip). Native interval storage and round trips are not verified. |
| `S-2fe80c6e01ec63db` | [Ordered annotation IDs](#ordered-annotation-ids). No native matrix workflow or independent inference is verified. |
| `S-2896c76f7c20d30e` | [Ordered JSON tree round trip](#ordered-json-tree-round-trip). Native tree formats are not verified. |
| `S-8ca434d384237150` | [Revision conflicts](#revision-conflicts). No provider lookup, release authority, or actual assembly resolution is verified. |

### Half-open interval round trip

The recorded convention is zero-based, half-open (`start <= offset < end`). Compare the reread export with the source offsets and tags. The last inside record matches; the first outside record does not. Report a missing tag without copying it into the export. Native interval storage and round trips are not verified.

This convention is separate from the one-based inclusive alias fixture.

### Ordered JSON tree round trip

Bind the ordered JSON tree check to both revision labels and exact SHA-256 digests. Reject a duplicate leaf label; report a dropped branch length without treating it as zero. Native tree formats are not verified.

<a id="numeric-measurement-fidelity"></a>

## Numeric measurement fidelity

Pin the raw inputs, ordered axes and labels, revisions, operation, scales and units before transforming any array. Keep undefined or quarantined results, masks and exclusions explicit. For reference profiles, pin the same preprocessing (including sum normalization on the fixed bins) for each comparison and carry the original record IDs. These checks use invented arrays only; no acquisition, native decoding, identity, chemistry or clinical claim follows.

### Pinned profile score

The fixed three-bin score is `1 − L1 distance / 2`. Preserve profile ID, input revision, supplied predicted or observed status, and unusable bins; even an exact score leaves assignment unresolved.

### Reference ranking and ambiguity

For a separate near tie, retain both library accessions, versions and supplied provenance classes, plus the preprocessing and scoring versions. The lead is below the declared ambiguity margin: the assignment is null. The `observed` and `predicted` tags are fixture labels, not experimental evidence.

### Seeded peak and saturation

Subtract the pinned baseline only from interpretable positions. Mark saturated positions as explicit exclusions and return no peak when all are saturated. This is separate from the generated tied-band control.

### Ordered counter channels

Keep the two labeled counter channels and their raw events alongside the separately marked doubled values. Validate ordered channel labels and expected event cells. Reject swapped labels and swapped values; the method is a known-transform check, not a general permutation detector.

### Calibrated trace window

Record the precise index window, operation, calibration values, unit and raw digest. An uncalibrated trace is uncheckable, not a zero measurement.

### Generated peak controls

Preserve both raw and baseline-subtracted sequences; compare the reference peak index with its declared tolerance. Leave a tied band unassigned. This is separate from the trace window receipt.

### Pinned response and locators

Resolve the event by exact ID; keep its locator and each trace locator in both retained and quarantined rows. Apply the recorded toy scale and offset only on the trace with a pinned response revision. No instrument decoding or external catalog lookup is implied.

### Sample grid and mask

Report each rate or trigger mismatch independently and block features until both are corrected in a supplied revision. Report signed trigger error in samples and seconds on the declared grid. Keep a sample-index ledger for missing and artifact samples; retain window bounds and mask hits with the feature handoff. Only complete unmasked windows yield a toy mean. No clock observation, interpolation or clinical interpretation is implied.

<a id="offline-data-comparability-receipts"></a>

## Offline data-preparation receipts

From the repository root, run `node --test test/research-data-preparation/offline-data-comparability-receipts.test.mjs`. The shared fixture uses invented library labels, workshop filings, classroom response cards, counter events and inventory releases. It does not read real records, query a service, or validate a domain-specific format. The checks below describe fixture expectations, not observed acceptance results.

### Candidate lookup and placement

[Read the candidate lists](#read-the-candidate-lists) and [Scoped placements and locators](#scoped-placements-and-locators). Placement or a review note is not approval.

### Filings and comparisons

[Accession selection and restatement](#accession-selection-and-restatement). The traced bridge shows arithmetic, not authority.

### Scoring and exclusions

[Response cards and cleaned bytes](#response-cards-and-cleaned-bytes). The receipt records reliability scope but does not estimate reliability.

### Measurements and release history

[Ordered counter channels](#ordered-counter-channels) and [Saved-page cutoff and resampling](#saved-page-cutoff-and-resampling). No general permutation detector or live provider protocol is demonstrated.

<a id="partitioned-join-parity-and-rss"></a>

## Check a partitioned join's result and memory ceiling

Check result equality and memory separately. An eager plan can produce the right table or aggregate and still fail the resource budget.

1. Declare the key type, join rule, missing-key policy, and peak resident-memory cap before running. In this fixture `001` and `1` are distinct string IDs. The many-to-one lookup assigns them to `blue` and `green`, respectively. Reject an all-space (null) key and count that rejection. Treat an unknown non-null key as an error.
2. Keep groups that span partition boundaries. In the fixture both IDs appear in all 16 partitions, and exactly one row has a null key. Compare each group's ID, label, count, sum, and number of contributing partitions, as well as the missing-key rejection count. Compute the expected result independently of the join code.
3. Compare a partitioned run with a small eager run that fits the cap. Then repeat on a larger-than-cap fixture. Read one partition at a time into a reusable buffer for the partitioned run. For the negative control, copy the full numeric column into one buffer before aggregating. Require exactly the same result, but reject the eager run on measured memory.

### Offline repository check

Run from the repository root with Node.js. Point the temporary path at a disposable offline scratch directory that already exists and has at least 176 MiB free. The test creates and removes its own subdirectories there. It does not require a provider, package installation, or research data.

```powershell
$env:AIO_RUN_FRAGMENT_07254888B404E9E8 = '1'
$env:AIO_FRAGMENT_SCRATCH = '<absolute path to disposable scratch>'
node --test test/research-data-preparation/partitioned-join-parity-and-rss.test.mjs
```

The cap is 112 MiB (114,688 KiB). Each plan runs in a fresh process; Node reports that process's lifetime peak RSS, including runtime overhead and native buffers, rather than just JavaScript heap. A peak at or above the cap fails the budget check. The small fixture requires both plans to fit. The large fixture has 176 MiB of input and a 128 MiB numeric column; it requires the partitioned plan to fit and the full-column run to exceed the cap. A crash or a missing memory reading is not evidence of a budget violation.

This is a bounded check of a fixed-width synthetic table, a two-row lookup, and fixed group cardinality. It does not validate a third-party engine, establish a cap for real datasets, or bound memory when the number of groups grows.

### Administrative parity control

Keep the materialized rows and group denominators, not only final sums. Freeze the input and rule revisions and record the runtime for each mode. This check separates a null group key, a literal empty-string key, and an unmatched lookup key. Group `a` spans partitions and has 4 retained rows, 3 non-null values and sum 11. One, two and three partitions agree in the healthy modes. The faulty three-partition merge leaves the kept rows and sum unchanged but changes the denominator from 3 to 2; reject it.

The distinct negative resource control compares the test process’s lifetime peak RSS with a deliberately small 1 KiB cap. Runtime and test overhead are included. It does not measure individual plans, benchmark production, or replace the separately isolated optional replay above. Neither replay establishes parity for third-party runtimes.

<a id="pinned-vocabulary-candidates"></a>

## Pinned vocabulary candidates

Use this offline example to separate **registration eligibility** from **candidate lookup**. It uses an invented lamp inventory: two vocabulary versions and two teaching tables stored as fixed UTF-8 inputs in the bundled checker. It reads no external vocabulary or user data.

From this skill directory, run:

```sh
node scripts/check-pinned-vocabulary-candidates.mjs
```

The checker prints JSON and takes no arguments. `pins` lists each held revision and the SHA-256 digest of its exact fixture bytes. A revision alone is not a pin; a missing or mismatched digest is rejected rather than falling back to another version.

### Registration and reload

Registration produces a demo record only for an exact active ID under the requested pin. The record keeps the original ID and label as entered, even if the vocabulary label differs. Aliases and replacement candidates are not valid registration IDs.

| Input ID | `workshop-v1` | `workshop-v2` |
| --- | --- | --- |
| `ITEM:OLD` | Eligible | Blocked as obsolete; two possible replacements |
| `ITEM:STRIP` | Blocked as unknown | Eligible |
| `ITEM:MISSING` | Blocked as unknown | Blocked as unknown |

`reloaded` rechecks the serialized `ITEM:OLD` record against its stored `workshop-v1` pin after the example registers `ITEM:STRIP` under `workshop-v2`. Rechecking `ITEM:OLD` under `workshop-v2` returns the obsolete term and both replacement candidates, but no record and no selected replacement. Reload checks eligibility, not record authenticity; it does not query a persistent registry.

### Read the candidate lists

`candidateState` is `zero`, `one`, or `multiple`. The output keeps the literal input even when there are no matches. For vocabulary lookups, `matchedTerms` keeps the matched label and status, including the obsolete entry, while `candidates` records each target and how it was found under the pin. For example, `desk arc` has one candidate under `workshop-v1`, `reading light` has two, and `unlisted` has none. Under `workshop-v2`, `reading light` has one. A single candidate is still a lookup result, not a rewrite of the source row.

The fictional stock-to-item crosswalk retains `STOCK:00` with no match, `STOCK:01` with one match, and `STOCK:02` with two. For the teaching synonym `study glow`, `teaching-east-r3` supplies `ITEM:ARC` and `teaching-west-r8` supplies `ITEM:CUBE`; `unlisted` matches neither table. Each teaching result records both examined revisions and their digests, including empty matches. Each candidate names the table that supplied it. A missing or mismatched teaching pin blocks the lookup rather than reporting a partial result.

This example does not establish real-world equivalence, approve replacements, or update any source data.

### Scoped placements and locators

For scoped placement, keep the catalog, layout, position and revision together even when the stable ID is shared. `reading nook` returns two distinct IDs and three placements; one placement has no position. Do not fill that position from a different layout or silently select a candidate. A disposition note cites a literal substring using zero-based, half-open offsets into the held excerpt. With no note, the lookup is unreviewed. Reviewed and provisional labels, historical merges and an unresolved obsolete label stay visible; a recorded label or note does not authenticate a review or establish equivalence. The fixture records the digest of each supplied snapshot serialization; the existing pinned checker separately enforces expected pins on lookup.

This placement replay is separate from registration eligibility; exact bytes and review notes are not authority.

### Evidence codes and registration

The separate fictional evidence ledger retains both codes for the same workshop term with branch and release. Apply the [obsolete-ID registration rule](#registration-and-reload) without dropping the ledger entry or choosing a replacement. The original external authority condition is held: a separate approval record for the exact annotation source is required. Local behavior tests cannot supply it.

<a id="projected-overlay-and-data-comparability"></a>

## Preparation checks for coordinates, comparisons, and identity

From the checkout root, run `node --test test/research-data-preparation/scripts/check-projected-overlay-and-data-comparability.test.mjs test/research-data-preparation/financial-series-comparability.test.mjs`. The second test already covers the split-day basis check and frozen-vintage selection; use it rather than recreating that logic. Both tests use invented records. They do not validate external sources or substantiate an empirical conclusion.

### Coordinates and time

[Projected overlay and dated slices](#projected-overlay-and-dated-slices) and [Projected point map binding](#projected-point-map-binding). The neighbor diagnostic is not an independence test or inferential result.

### Comparable values and explicit gaps

[Qualified measurements](#qualified-measurements) and [Price denominator and archive gaps](#price-denominator-and-archive-gaps).

### Nested counts and versioned annotations

[Keyed group denominators](#keyed-group-denominators) and [Versioned lesson aliases](#versioned-lesson-aliases). These classroom cases do not verify native tools or biological annotations.

### Qualified measurements

Store the original unit, value, qualifier and condition with the normalized value. Convert the numeric component but keep the qualifier: an exact 100 cm and a lower bound of 1 m do not become exact replicates. Only pool exact observations on the same declared measurement and condition; missing conditions leave the comparison unresolved. The replay tests classroom measurements, not assay measurements.

The separately tested held-width replay preserves two width readings, converts centimeters to meters, retains the lower-bound qualifier and refuses pooling under different conditions. Its original and consolidated checks remain separate; no domain-specific observations are verified.

<a id="questionnaire-and-export-lineage"></a>

## Questionnaire and export lineage

From the checkout root, run the shared acceptance fixture with Node.js:

```sh
node --test test/research-data-preparation/questionnaire-and-export-lineage.test.mjs
```

The fixture uses only invented classroom records, teaching coordinates and mock filings. A held result means no derived value or claim is emitted for that operation; the inputs and reasons remain inspectable. The expectations below are not test results.

| Check | Expected behavior |
| --- | --- |
| Catalog alignment | [Incompatible coordinate metadata](#incompatible-coordinate-metadata) |
| Choice questionnaire | [Questionnaire profile keys](#questionnaire-profile-keys) |
| Codebook | [Contested codebook locators](#contested-codebook-locators) |
| Survey | [Instrument-bound survey export](#instrument-bound-survey-export) |
| Filings | [Two-issuer negative control](#two-issuer-negative-control) |
| Ordering | [Ordering direction sensitivity](#ordering-direction-sensitivity) |

### Reused checks

These focused checkout commands replay the existing examples without adding a second implementation:

```sh
node --test --test-name-pattern='series-only search and two-platform sample join' test/research-data-preparation/scripts/check-frozen-data-lineage.test.mjs
node --test --test-name-pattern='known FITS linear-WCS control points' test/research-data-preparation/scripts/check-toy-signal-peak-fidelity.test.mjs
node --test --test-name-pattern='feature export withholds duplicate and swapped labels' test/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.test.mjs
```

[Series-only and label controls](#series-only-and-label-controls), [Linear WCS control](#linear-wcs-control), [keyed numeric feature export](#keyed-numeric-feature-export). These commands do not add independent evidence or verify a live catalog, general file reader, native instrument processing or real identification. Chemical structure normalization is outside this fixture.

### Ordering direction sensitivity

Compare a teaching ranking with its reverse. Report direction sensitivity and leave measured chronology unset because neither ranking supplies an independent timing anchor.

A measured-chronology claim stays held without an independent timing anchor.

<a id="release-label-measurement-and-grid-fidelity"></a>

## Held metadata replay: data preparation

From the checkout root, run:

```sh
node --test test/research-data-preparation/release-label-measurement-and-grid-fidelity.test.mjs
```

This replay uses only fixed fictional labels, numerical arrays and offsets. The original and consolidated criteria have separate test cases. An analogue does not satisfy a domain-specific original criterion.

| Unit | Local check | Boundary |
| --- | --- | --- |
| `S-b05451639b5bcd49` | [Release-label count reconciliation](#release-label-count-reconciliation) | The original remains open: the fixture contains no plant reference counts, transcript mappings or gene totals. |
| `S-27570884fec824e4` | [Qualified measurements](#qualified-measurements) | The original remains open: no food-enzyme observations or pH metadata are used. |
| `S-193b70be0d6b941b` | [Projected point map binding](#projected-point-map-binding) | The grid and scale are fixture definitions, not native CRS definitions. The neighborhood diagnostic is descriptive, not an independence test. |
| `S-f357fb09daabcbb4` | [Lossy JSON conversion](#lossy-json-conversion) | This is a one-site, unit-metric check, not native structure conversion, universal symmetry analysis or physical equivalence. |

The checks make no external calls and require no source data, provider access, or authorization claims. Digests identify the exact serialized fixture inputs or output bytes named by a receipt; they do not attest to provenance or approval.

### Release-label count reconciliation

Sum uniquely mapped label counts by column, retain both candidate labels and the unallocated counts, and reject a mismatched release in either input.

This generic table does not close a real reference criterion; original and consolidated criteria remain separately tested.

<a id="sample-matrix-lineage"></a>

## Sample and matrix lineage

Bind matrix records by sample or row ID, not by position, and validate the study and platform versions against the pinned manifest. Keep orphans and mismatches separate from verified links. Preserve axis order where it is part of the schema, and use the denominator for the unit being summarized. These are local, fictional controls, not live identifier resolution, native matrix workflows, model inference or evidence about people.

### Sensor sample join

Match each matrix sample to the study export and check the study revision, platform ID and platform release. In a benchtop sensor fixture, two rows link, one is orphaned, and one cites an older meter release. Correcting the release and removing the orphan reconciles all three listed samples. This is not a provider adapter.

### Ordered annotation IDs

Retain the matrix digest and compare IDs in order, even when both sets of IDs match. Report the reversed positions. A contrast computed from the same toy grouping is exploratory; a different grouping ID alone does not establish independence. No native matrix workflow or independent inference is verified.

The offline metadata replay checks the original and consolidated assertions separately.

### Classroom manifest control

Reuse the [sensor join contract](#sensor-sample-join), not its fixture outputs. The separate classroom manifest tests an orphan and stale study revision; keep issue rows separate and do not resolve provider identifiers.

### Normalization axes

Declare the axis and method. This fixture divides rows by their sums and uses min–max scaling on columns. Retain paired raw and normalized summaries; keep a zero-sum row or constant column undefined, with a reason, instead of writing zeros.

Undefined results are distinct from filtering a raw record: keep the source and report the unavailable normalized summaries as null, not zero.

### Nested record dispositions

Preserve the raw matrix, ordered row/group bindings, and field IDs. Keep dispositions for rows and fields even when they are excluded. The retained records have deterministic toy memberships; an ambiguous label stays tentative. Check row-to-group bindings against the pinned list and reject a row-level denominator when the question is at group level. A count of retained groups is not an inference result.

### Keyed group denominators

For nested tabular data, keep original counts keyed by row ID, join metadata by that ID, and compare the resulting row-to-group links with the pinned metadata. Reordering metadata rows is not an error, but attaching those labels by position can corrupt the links. Report every filter disposition and count exclusions by batch. Retain the seed and thresholds used for grouping and compare assignment keyed by row ID across versions. Block row denominators for group-level summaries. The replay uses fictional classroom groups and a seeded toy grouping rule, not a single-cell analysis package.

The checkpoint keeps the exact raw values and flags sensitivity to the seeded threshold by row ID. This is a separate control from the nested matrix replay.

### Series-only and label controls

Record the term, series-only filter and fixture date. Reuse [the sample-matrix join contract](#sensor-sample-join) for keyed sample, series and platform revisions. Then validate the label; the replay rejects a cross-platform swap with a bad label and independently rejects a bad label on the correct platform.

The focused checkout selector reuses this same case; do not count it as additional evidence or a live lookup.

### Expected label coverage

Match distinct expected labels against supplied columns. The denominator is the number of expected labels; extra columns do not increase coverage. Below the declared floor, retain the original predictions for audit but release none. Equality with the floor does not trigger abstention.

This strictly-below-floor rule is a release gate on fictional recorded labels, not inference or performance evidence; original and consolidated assertions are separate.

<a id="survey-handoff-and-keyed-materialization"></a>

## Survey handoff and keyed materialization

From the repository root, run `node --test test/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.test.mjs`. The fixture uses invented school and administrative records and generic numeric tables. The values below are expected outcomes, not a report of an acceptance run. None is evidence about real people, external tools, approvals, scientific claims, or production performance.

### Survey crosswalk and scoring handoff

- [Release-qualified item crosswalk](#release-qualified-item-crosswalk): descriptive rates only, not design-adjusted inference.
- Reuse the [fixed reverse-score and reliability example](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-instrument-design/assets/scoring-invariance-and-screener-routing.md). The handoff adds a distinct flag on `p7`, which the baseline can score but does not include in the complete-case reliability calculation. `p8` remains excluded for too few answered items. The sample table therefore reconciles 8 presented, 6 scored and 2 excluded; the reliability denominator independently contains 6. Bind the sample table and reliability receipt to the questionnaire definition, scoring rules, scored input and explicit exclusions. Reconstruct expected fields from the current input, and reject stale hashes or counts rather than patching a published table. A digest is not an approval or proof of response validity.

### Partition parity and the separate cap check

[Administrative parity control](#administrative-parity-control); see the separate [isolated opt-in replay](#offline-repository-check) for the larger-than-cap check. Neither is a production benchmark.

### Numeric reference and feature lineage

[Reference ranking and ambiguity](#reference-ranking-and-ambiguity) and [Keyed numeric feature export](#keyed-numeric-feature-export). Neither validates instrumentation or experimental identity.

### Scope kept open

- `S-b05451639b5bcd49`: no plant reference reconciliation is shown; generic tables do not establish transcript/gene mapping or release compatibility.
- `S-b49cb70425bbcfc4` (`50267ca1`): the numeric ranking does not show paired predicted and experimental spectra for a metabolite.
- `S-f357fb09daabcbb4` (both criteria): no native crystal conversion, occupancy fidelity, or tolerance-sensitive symmetry evidence is supplied. Generic row equality is not proof of structural equivalence.

No upstream bodies were used.

<a id="survey-scoring-handoff"></a>

## Survey scoring handoff

Keep raw responses and typed missingness, separate flags from explicit exclusion decisions, and bind derived receipts to their instrument and cleaned data. Report denominators for the actual decision unit: items, scored responses, complete pairs or a declared per-release design. These controls use fictional classroom records, not response-validity evidence, approval or inference.

### Release-qualified item crosswalk

Define equivalence per item, not per dataset. For the fictional school-bus yes/no item, `bus_now` and `bus_typical` are different field names for the same question by fixture definition. The duration items have different scopes, and clubs coverage is absent in the second release. Mark them `approximate` and `unavailable`, respectively; neither can enter a pooled denominator. Cite a release and codebook location for every mapping, including unavailable fields.

Keep the raw code and its release-specific reason. `-9` is refusal in `A@2040` but inapplicable in `B@2041`, where `-8` is refusal. Check the country/respondent/wave key before using the rows. Validate a crosswalk's item vintage against its associated extract before scoring or counting; pretending the second extract is from 2040 is not alignment.

For the exact item, the per-release weighted yes rates are `2/3` and `1/4`, with 2 valid responses out of 3 and 4 respectively. Keep the named weight, strata and cluster fields and the row-level values in each receipt. The rates are separate descriptive summaries: different collection years prevent treating them as a same-year contrast. The fixture does not estimate design-adjusted uncertainty.

This comparison is not questionnaire scoring or design-adjusted inference.

### Response cards and cleaned bytes

For the 1–5 response cards, reverse B with `6 − B`. Keep structural `skip` distinct from an accidental `null`; require at least two answered items for a mean. Exclude only the flagged card named in the fixture decision, and keep the other flagged card. The audit expects five input, one excluded, four retained and three scored. Two retained cards have complete items; the receipt identifies their IDs as the reliability scope without estimating reliability. The scoring definition, attrition and reliability scope point to the SHA-256 of the exact cleaned JSON bytes. A digest identifies bytes, not approval or evidence about actual respondents.

The classroom export below reuses this scoring convention, not this card count or reliability scope.

### Questionnaire profile keys

Use an explicit header map and retain respondent, task, profile and source column. A completed task with two selections is invalid. An unfinished task remains incomplete. Neither yields a selected profile.

### Instrument-bound survey export

Use the [1–5 reverse-score and two-answer rule](#response-cards-and-cleaned-bytes) with structural skips distinct from accidental blanks. Record attention and straight-line flags separately from explicit exclusions. The sample-table field `excluded` counts all unscored rows; use the eligibility ledger to distinguish an explicit exclusion from a retained response below the scoring minimum. Report exact agreement only among complete rating pairs, retain reliability scope and its cleaned digest, and reject a table with a stale instrument digest.

This classroom case does not reuse the cross-owner questionnaire or its denominator.

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Financial series comparability receipt](#financial-series-comparability)
- [Check a partitioned join's result and memory ceiling](#partitioned-join-parity-and-rss)
- [Offline data preparation checks](#workbook-join-climate-and-csv-lock)
- [Verify toy measurement alignment and signal fidelity](#toy-measurement-alignment-and-signal-fidelity)
- [Preparation checks for coordinates, comparisons, and identity](#projected-overlay-and-data-comparability)
- [Survey handoff and keyed materialization](#survey-handoff-and-keyed-materialization)
- [Offline data-preparation receipts](#offline-data-comparability-receipts)
- [Offline data preparation receipts](#codebook-matrix-and-semantic-round-trip)
- [Frozen preparation receipts](#frozen-data-lineage)
- [Synthetic slide-tile lineage audit](#toy-slide-pyramid-tile-lineage)
- [Questionnaire and export lineage](#questionnaire-and-export-lineage)
- [Held metadata replay: data preparation](#release-label-measurement-and-grid-fidelity)
- [Offline metadata integrity replay](#metadata-round-trip-and-revision-lineage)
- [Offline evidence revision ledger](#evidence-revision-feature-and-cohort-ledger)
- [Fictional metadata integrity replay](#label-coverage-and-metadata-lineage)

<a id="toy-measurement-alignment-and-signal-fidelity"></a>

## Verify toy measurement alignment and signal fidelity

Use the data-preparation skill’s raw-data and versioned-transformation rules. This replay adds checks for alignment before comparison and for preserving uncertainty after scoring. All inputs are invented numeric records. From the repository root, run:

```text
node --test test/research-data-preparation/scripts/check-toy-signal-peak-fidelity.test.mjs
```

### Coordinate and time provenance

[Frame, epoch, and time basis](#frame-epoch-and-time-basis) and [Linear WCS control](#linear-wcs-control). Neither validates time-scale conversion or general FITS support.

### Profile scoring and peak fidelity

[Pinned profile score](#pinned-profile-score) and [Seeded peak and saturation](#seeded-peak-and-saturation). No real identity, instrument or spectrum is validated.

### Existing and open checks

See the [existing opt-in bounded-memory check](#offline-repository-check) for the checkout command and scratch requirements. Null-versus-NaN handling in the same measured run remains open.

Chemical structure equivalence, descriptors and depictions, and conversion fidelity remain open: molecular records and chemistry-specific tooling are outside this generic quantitative fixture's scope. No emulated molecular evidence is substituted.

<a id="toy-periodic-grid-fidelity"></a>

## Toy periodic grid fidelity

Keep coordinates, site labels and occupancy as separate declared fields; agreement on a coordinate representation is not evidence that occupancy survived. These controls use inert geometry only, not native materials conversion, physical equivalence or general symmetry detection.

### Translation and occupancy

An integer translation of a site on the toy periodic grid preserves position and occupancy; changing occupancy changes the represented composition and blocks equivalence. The original's literal salt-crystal fixture remains open: the example uses one fictional site, not a salt. This is not a native materials-format or general symmetry check.

The offline metadata replay attributes the original and consolidated checks separately; this translation does not exercise either format loss or signed-permutation enumeration.

### Lossy JSON conversion

Convert one inert cell to a toy JSON format that drops occupancy. Report 8 and 48 matching fixture operations at the declared tolerances and withhold equivalence.

The held metadata replay checks occupancy loss and the tolerance-sensitive counts in separate original and consolidated tests. Both are needed for the local decision; neither is proof of physical equivalence.

### One-site cube and occupancy

Keep the species label and original fractional positions. Test periodic equivalence and enumerate the declared signed-permutation operations of a one-site unit cube, using a declared coordinate tolerance. Record occupancy disagreement separately from coordinate or symmetry agreement. This does not establish native format conversion, general symmetry detection or materials-tool support.

<a id="toy-slide-pyramid-tile-lineage"></a>

## Synthetic slide-tile lineage audit

Use this R24 replay to account for every candidate window before preparing a slide-level handoff. The example contains two fictional pyramids made of character grids and invented integer scores. It does not load real images or use a native slide reader.

From the repository root, run `node --test test/research-data-preparation/scripts/check-toy-slide-pyramid-tile-lineage.test.mjs`.

1. **Bind the inputs.** Keep the pyramid catalog, candidate plan and submitted tile ledger in a JSON snapshot. Use `check-toy-slide-pyramid-tile-lineage.mjs` to audit the snapshot; the receipt reuses the skill's SHA-256 helper to bind the exact UTF-8 bytes. Join by candidate ID, never by row position. Reject missing or duplicate IDs. The plan identifies the expected slide, level and window independently of the submitted tile row.
2. **Map the window and check the mask.** A box is `[x, y, width, height]` in pixels from the top-left corner, with exclusive right and bottom edges. For these integer-ratio levels, multiply all four values by the level's downsample to get the level-zero box. Multiply the level-zero nanometres per pixel by the same ratio to get the expected scale at the submitted level. Bounds are checked before indexing the mask. A window with `A` is excluded as an artifact; otherwise it needs at least one `T` to pass, and an all-`.` window is recorded as blank. Keep observed and expected slide, level and scale alongside rejection reasons.
3. **Check split proposals before filtering mismatches.** Among tiles that pass lineage and mask checks, group submitted splits by slide and by fictional subject. Report the conflicting tile IDs and splits at each level. Require the catalog's split assignments to agree for all slides from the same subject. Exclude otherwise eligible tiles whose submitted split disagrees with the pinned assignment; do not silently relabel them.
4. **Aggregate only retained IDs.** Return each slide's contributing IDs, count, score sum and mean, with a null mean when none remain. This is a mean over tiles, not over distinct covered pixels: overlapping windows can be valid, and each retained ID contributes once. The existing non-overlapping grid reassembly check is not applicable to this aggregate.

The shared fixture reloads the JSON snapshot and checks fixed expected IDs, boxes, scales, exclusion reasons and aggregates. A variation isolates subject leakage across two slides even when neither slide has an internal split conflict. These checks exercise the declared toy mask, scale and split policy only. They do not establish that input labels are correct, that a split is approved, or that a real dataset is free of leakage.

### Numeric tile reassembly

Pin coordinates, axis order, channel order, scale, and selection before reassembly. Check coverage and compare the result against an independent synthetic mask and index grid. Matching dimensions alone cannot clear a transposed payload, swapped metadata, shifted tile, or incorrect scale.

This is a non-overlapping numeric-grid case. The synthetic pyramid audit above does not validate numeric channel payloads, and reassembly is not applicable to the retained-only aggregate over overlapping windows.

### Two-grid snapshot control

A separate serialized two-grid replay checks the tile IDs, level-zero boxes and pixel scales with the lineage and mask rules above. Reject wrong-grid or wrong-scale mask sidecars and recompute counts, sums and means only from retained records. Original and consolidated assertions stay separate from the pyramid split-leakage controls. No native slide format or clinical evidence is involved.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

See the [synthetic data preparation fixture index](#synthetic-fixture-index) for replay links, assumptions, and known gaps.

<a id="workbook-join-climate-and-csv-lock"></a>

## Offline data preparation checks

Use these checks to keep a data handoff open when joins, comparison metadata, or revisions do not reconcile. The [checker module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-preparation/scripts/check-workbook-join-climate-and-csv-lock.mjs) exports four small workflows for the fixture shapes below. None retrieves or validates real datasets.

From the repository root, run `node --test test/research-data-preparation/scripts/check-workbook-join-climate-and-csv-lock.test.mjs`. For the spreadsheet check, explicitly set `AIO_FRAGMENT_XLSX=1` after confirming that `python` on PATH and its `openpyxl` package are trusted and already installed. In PowerShell, prefix the command with `$env:AIO_FRAGMENT_XLSX = '1';`. Without opt-in, the spreadsheet check is skipped, not passed. The opt-in constructs and reopens toy XLSX bytes in memory; no workbook path is accepted.

| Check | Guide |
| --- | --- |
| `joinToyTables` | [Workbook and CSV joins](#workbook-and-csv-joins) |
| `climateReceipt` | [Climate comparability](#climate-comparability) |
| `lockToyCsv` / `verifyToyCsvLock` | [Logical CSV lock](#logical-csv-lock) |
| `sampleMatrixReceipt` | [Sensor sample join](#sensor-sample-join) |

The join count audit is separate from row-content assertions. The climate comparison uses only two artificial series and does not implement general calendar, CF, CMIP6 or file-format handling. The logical lock is not an approval record, and the matrix check is not a provider adapter. Digests bind the observed fixture bytes or serialized records; they do not certify their origin.

### Workbook and CSV joins

Read `Observations` and `Stations` from the workbook, then join the CSV zone labels. Declare both joins many-to-one and apply the [duplicate lookup key rule](SKILL.md#offline-r24--r25-example) before expanding rows. Recount the serialized export and retain the receipt with its digest. A duplicate station or zone with repeated left keys is rejected. Four rows export: two fully matched and two unmatched. The receipt also records unused lookup rows per stage.

The fixture reopens the serialized export. The separate R25 count audit does not validate workbook row contents. Without the opt-in above, the workbook check is skipped.

### Climate comparability

Pin the model, experiment, revision, calendar, unit and reference year for each series. Declare comparison months and positive cell weights. Align these toy month-end values by month label only after validating each label against its own calendar. Convert the pinned scenario values from `K` to `degC` before differencing. The naive date join is refused. The four differences are 2, 4, 4 and 8 degrees with respective weights 1, 3, 1 and 3; the expected anomaly is 5.25 degrees.

Only the declared artificial calendars, units, scenario and baseline are covered. No general calendar or native-format support is implied.

### Logical CSV lock

Retain the original lock and record both raw and logical digests. The limited dialect accepts unquoted ASCII tokens and empty data cells, preserves column order, row order and cell text, and treats LF and CRLF as equivalent. Review changes before issuing a new lock. CRLF changes the raw digest but not the logical digest. Changing `02` to `2` blocks reuse under the old lock; an explicit new lock is required.

The lock binds logical content for this dialect; a matching lock or a relock does not authorize reuse.
