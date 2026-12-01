# research-data-quality-audit references

Worked examples and method guides for the research-data-quality-audit skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="alignment-and-eligibility-audit"></a>

## Audit alignment and eligibility on fictional records

Run the shared fixture from the repository checkout:

```sh
node --test test/research-data-quality-audit/column-drift-retention-and-overlay-audits.test.mjs
```

These opt-in helpers work on small, prepared in-memory inputs. The fixture supplies its own answers. A match does not certify another dataset, permission, an external action, a native format, or scientific support.

### Retest and denominator receipts

- **Profile and retest:** See [pinned column retest](#pinned-column-retest).
- **Stage counts and ranks:** [Stage denominators](#observation-and-schema-checks) and [within-account rank](#within-account-rank) are separate checks.
- **Retention matrix:** [Observed horizon retention](#observed-horizon-retention) retains the classifier and denominator gates when follow-up is incomplete.

#### Pinned column retest

Pin the source profile release, categorical allowlist, and mean-shift threshold before inspecting or repairing the candidate. `auditColumn` compares the candidate's `quantity` mean with the pinned mean; an absolute gap strictly greater than the threshold is a flag. The mean check does not detect every distribution change. Rerun each failed rule on the repaired records with the same profile. Close a finding only on an observed pass; an incomplete rerun stays open (`retest-indeterminate`).

### Shape and measurement receipts

- **Named matrices:** See [ordered matrix layer fidelity](#ordered-matrix-layer-fidelity).
- **Toy pixel intensity:** See [toy pixel intensity](#toy-pixel-intensity).
- **Toy grids:** [Affine control point](#affine-control-point). The independent target/source control is not a full overlay.

#### Ordered matrix layer fidelity

Keep a separate expected manifest of ordered sample IDs, ordered feature IDs, and named layer values. Compare the JSON reload to that manifest. An unchanged shape doesn't excuse swapped labels, and a named layer must match both dimensions and values. The fixture counts occupied cells on invented exercise sheets; it is not a backed or native H5AD check. The [ordered-layer replay](#matrix-label-and-offset-snapshot-replays) compares `compareLayer` against pinned expectations: original JSON cases isolate row/column permutations, short layers and equal-shaped value mismatches; a separate consolidated case uses a non-contiguous, reordered selection with independently specified IDs and values. These are reload/selection observations, not the matrix diagnostic or proof of a native round trip or backed slice.

#### Toy pixel intensity

Record each region and the background rectangle as zero-based `(x, y, width, height)` with the declared clipping ceiling. Subtract the background mean from each usable region mean. A region containing a ceiling pixel keeps its locator but has no quantitative value. This is an invented pixel-array test, not a laboratory or biological measurement procedure.

### Limits

Native H5AD and FCS, compound and clinical rules, and biodiversity occurrence conformance are not demonstrated here. Keep those findings open; a generic analogue cannot certify the missing format or domain contract.

<a id="approved-cleaning-receipts-and-reshape-gates"></a>

## Review cleaning decisions on a copy

Record the expected effect of each operation before applying it. At each step compare the candidate to the last accepted snapshot by stable row ID, then verify the output grain of any reshape. If a required check fails, keep the receipt but withhold the candidate from handoff. Do not use this synthetic example to set real count limits, approve a correction, or choose an imputation policy.

### Freeze the toy table and rules

A sorting tray has a stable physical row ID, a tray key, a label, applicability, and morning and afternoon counts. This is the raw snapshot; never edit it in place.

| Row | Tray | Label | Applicable | Morning | Afternoon |
| --- | --- | --- | --- | --- | --- |
| a | red | ` Plain ` | yes | 12 | 9 |
| b | blue | `plain` | yes | 99 | 10 |
| c | green | `plain` | yes | -1 | 5 |
| d | white | `plain` | yes | `""` | 8 |
| e | black | `plain` | no | 0 | 0 |
| f | yellow | `plain` | yes | `null` | 7 |

Freeze these morning-count rules before reviewing: an applicable count must be an integer from 0 through 100; counts above 60 within that range are rare but valid. `""` is a blank, `null` is a separately recorded missing value, and the inapplicable zero is a structural value, not missingness. Those categories must survive any operation that was not approved to change them.

### Worked receipts

**Overlapping rules and first failure.** Assume label spaces and case are formatting only; approve `a.label: " Plain " → "plain"`. Reconcile 6 rows before and after, zero deletions or additions, one changed ID (`a`). Separately approve `a.am: 12 → 10` based on the reviewed tally. In the failure case the correction changes `a.am` as intended but also deletes `d`: 6 before, 5 after, 5 retained, 1 deleted, zero additions, 1 changed ID among retained rows. Block at that step; do not apply subsequent rules or reshape. Do not add the two rules’ affected-ID counts and report that as two distinct IDs.

**Only the authorized correction.** Start again from raw and approve only `a.am: 12 → 10`. Compare all rows and fields: the successful copy differs in just that cell. In particular, keep `d` blank, `e` at zero and `f` explicitly null. A second cell correction or deletion blocks export. For a clean reshape, require one long row per declared tray and period, including blank readings: six trays × two periods = 12. A repeated `red` source key produces two rows each for `red/am` and `red/pm`, and 14 rows overall; block export even if the cleaning step itself passed. Check key multiplicities, not just totals.

**Approved missing-value treatment before a failed reshape.** In a separate run, add a physical row `g` with the same fields as `a` except for its ID; the grain still declares one row per tray and period. Approve `d.am: "" → 8` only, using its afternoon count as the proxy in this toy scenario. Keep the row ledger: `a 12→12`, `b 99→99`, `c -1→-1`, `d ""→8`, `e 0→0`, `f null→null`, `g 12→12`. The fill reconciles 7 rows to 7 with no deletions or additions. The reshape produces 14 rather than 12, with both red periods duplicated. Retain the successful fill receipt for review, but withhold the failed long table.

**Separate anomaly dispositions and compare estimates.** Report `b=99` as rare-valid and retain it; report `c=-1` as impossible and leave it unresolved until a decision is reviewed. In this case `d` is left missing because no morning reading or fill was approved. A reviewed recount of 5 authorizes `c.am: -1 → 5` on a copy only. The row count remains 6; the sole cell difference is the approved correction, and the raw snapshot is unchanged. For a descriptive sensitivity check, the mean of applicable numeric morning values is `110/3` before and `116/3` after, with `n=3` in both. The before value deliberately includes the impossible input to quantify the correction’s effect; it is not an inference-ready estimate.

### Replay scope

From the source checkout, run `node --test test/research-data-quality-audit/approved-cleaning-receipts-and-reshape-gates.test.mjs`. The replay is in memory and uses only Node built-ins. It checks the toy receipts and handoff decisions, not production data, real approvals, or a general-purpose data-cleaning engine.

<a id="archive-recording-mask-and-snapshot-replays"></a>

## Synthetic data integrity replays

From the repository root in a development checkout, run:

```sh
node --test test/research-data-quality-audit/scripts/check-pinned-membership-windows.test.mjs
```

The tests exercise the original and consolidated checks separately for frozen bundle `B-108b482e884eb20a`, fragments `F-2f60ded3c270b62f` and `F-a0a63f61d9bdd086`. The local helper takes bounded, fictional metadata records in memory. It does not call services, read scientific formats, inspect pixels, or establish operating permissions. A SHA-256 match binds the exact UTF-8 JSON fixture to the supplied pin; it does not establish who approved the pin or whether a declaration is true outside the fixture.

### Archival record conversion

`auditArchive(rows, destination, tree)` projects accepted records to the declared destination types and fields. It preserves text IDs, including leading zeros. Duplicate candidates and malformed rows go to the issue list, not into the conversion. For otherwise valid rows, the loss list names each dropped field by ID, including every field of a type that cannot be represented. The optional nested tree lists tip IDs; compare its missing, unexpected, and duplicate tips to the converted ID set. An omitted tree is unknown, not verified.

The [fictional JSONL archival conversion](#fictional-archival-conversion) is a separate adapter: it reconciles surviving ordered IDs after a reload, not the optional tree or typed-field projection above.

### Recording metadata

`auditRecordings(recordings, sidecars, events, derivatives)` resolves the toy task, subject-task, and subject-task-run keys from least to most specific. Each field retains its source key. The synthetic event window is `0 <= onset` and `onset + duration <= recording duration`, with nonnegative duration; the derivative label must equal the declared parent recording ID. Defects carry the parent recording ID and row ID. An absent metadata field is not a zero default. This is not a full BIDS validator.

### Region and frame lineage

`auditTiles(pinnedGrid, tiles)` checks rectangles against a rectangular metadata grid, scales accepted rectangles to level zero, and retains magnification and the grid fixture digest. It flags an out-of-bounds rectangle without clipping. A background-only flag comes from the declared block labels; blur is a separate declared flag and is unknown when omitted. Neither is a diagnosis or a measured pixel property.

`auditSpots(pinnedTransform, spots, frame)` checks a positive integer scale and translation against three noncollinear pinned control locations. A reflected fixture fails the control check before any matches are released. After the check, spot IDs are joined exactly; missing IDs are reported separately from coordinate mismatches. This does not estimate a transform or establish registration outside the toy frame.

#### Shape mask measurements

Pin the SHA-256 of the exact UTF-8 annotation raster (including line separators). `auditMaskMeasurements` checks one letter per expected shape against supplied mask pixels at zero-based `[x,y]` positions. Withhold measurements with no mask, a merged or incomplete region, competing mask ownership, or inconsistent area. Each retained area carries the image digest and its exact overlay pixels. Object boundaries come from the fictional annotation, not automated segmentation.

### Snapshot reconciliation

`auditSnapshots(pinnedExpected, pinnedObserved, pinnedScope)` joins exact IDs and reports on-time, timing (observed after cutoff), closed-no-match (explicit toy disposition), unresolved (expected but absent), and unexpected. The fixture cutoff is inclusive. Aggregate only when each expected ID is assigned to exactly one cohort, every cohort is finalized in the fixture, and every disposition is resolved. Add numerators and denominators, not percentages: `1/2 + 9/10` gives `10/12` with residual `2`. Overlap fails the check; an unfinished window or unresolved absence prevents verification. Both suppress the total (`null`), which differs from a verified residual of `0` after complete accounting.

<a id="capture-catalog-and-matrix-audits"></a>

## Audit toy captures and matrices before comparison

Use these checks on small, hand-built synthetic fixtures. They run in memory and do not contact a provider, read files, fit a model, map a query, or produce a prediction. The reports may echo synthetic values and IDs; do not use them with real records.

Import `auditMeasurements`, `auditVariations`, or `auditMatrix` from [the local Node module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-quality-audit/scripts/check-measurement-variation-and-matrix-audits.mjs). Each accepts a plain object and returns a report without modifying the input. Malformed fixture fields throw rather than returning an audit result.

### Recorded measurements and catalog relationships

For either page audit, give the independently declared `expectedPages` (1–32) and the captured `pages`, each with its one-based `page` number and up to 32 `rows`. A captured empty page is not a missing page. Coverage applies only to this declaration, not to an external catalog.

- **`auditMeasurements`**: Supply `requestedGrain` and on each page `grain` and `collectionDate`. Each row has `observationDate` and `fields`: entries with `id`, numeric `value`, and `kind` (`fact` or `estimate`). Estimates also require a `method` label. Dates are `YYYY-MM-DD`; the observation date cannot follow collection. The output keeps each field's source page, zero-based row index, grain, class, and dates. Missing pages or grain mismatches independently withhold comparison; passing these checks does not establish comparability on other dimensions.
- **`auditVariations`**: Supply a target `market`. Each row has `id`, `market`, and `kind` (`parent` or `child`); a child also has `parentId`. Valid children remain attached to captured parents even if their pages arrived first. Wrong-market rows and children whose parents were not captured are flagged and excluded from the observed valid count. The declared-capture child total is withheld if a page or relationship is unresolved or any wrong-market row appears.

### Read-only toy matrix checks

Call `auditMatrix` with the declared `layerKind`, query `columns`, `referenceColumns` in expected order, `referenceCategories`, and `query` rows with `category` and positional `values`. Query and observation arrays allow up to 32 rows each. The checker requires a `counts` declaration and nonnegative integer cells, exact ordered feature equality, and known categories. Plausible integer cells do not prove layer provenance. Do not silently sort the columns or coerce an unseen category. If an audit blocks, resolve column identity and reindex values explicitly, resolve category compatibility explicitly, and rerun; this utility does not perform those changes.

Supply paired `observations` with an opaque `group`, `split` (`train` or `holdout`), one of exactly two toy class `label` values, and scalar `before` and `after` coordinates on the same scale. The checker reports cross-split group reuse and compares the absolute difference between the two class means before and after. A smaller gap flags weaker separation by this toy measure. Neither a weaker gap nor passing the input checks establishes that a correction worked.

#### Frozen matrix diagnostic adapter

Use the layer, ordered-feature and category checks above against frozen teaching fixtures and keep the original and consolidated receipts separate. The original rejects a mislabeled layer and includes a confounded control where batch and class coincide. The consolidated fixture plants fractional counts, permuted features, an unknown category, and group reuse across splits. Lost separation is not evidence of correction. For value and label fidelity through a reload or selection, use [ordered matrix layer fidelity](#ordered-matrix-layer-fidelity) instead.

<a id="cleaning-decision-replays"></a>

## Cleaning decision replays

Use these two independent synthetic recipes to check that a reviewed change affects only the intended data on a copy. Their rules, fixtures, and replay commands are separate: the tray example checks tray-period grain after a reshape; the MAD example checks only the membership and multiplicity of observed candidate IDs.

### Tray counts and reshape grain

Record the expected effect of each operation before applying it. At each step compare the candidate to the last accepted snapshot by stable row ID, then verify the output grain of any reshape. If a required check fails, keep the receipt but withhold the candidate from handoff. Do not use this synthetic example to set real count limits, approve a correction, or choose an imputation policy.

#### Freeze the toy table and rules

A sorting tray has a stable physical row ID, a tray key, a label, applicability, and morning and afternoon counts. This is the raw snapshot; never edit it in place.

| Row | Tray | Label | Applicable | Morning | Afternoon |
| --- | --- | --- | --- | --- | --- |
| a | red | ` Plain ` | yes | 12 | 9 |
| b | blue | `plain` | yes | 99 | 10 |
| c | green | `plain` | yes | -1 | 5 |
| d | white | `plain` | yes | `""` | 8 |
| e | black | `plain` | no | 0 | 0 |
| f | yellow | `plain` | yes | `null` | 7 |

Freeze these morning-count rules before reviewing: an applicable count must be an integer from 0 through 100; counts above 60 within that range are rare but valid. `""` is a blank, `null` is a separately recorded missing value, and the inapplicable zero is a structural value, not missingness. Those categories must survive any operation that was not approved to change them.

#### Worked receipts

**Overlapping rules and first failure.** Assume label spaces and case are formatting only; approve `a.label: " Plain " → "plain"`. Reconcile 6 rows before and after, zero deletions or additions, one changed ID (`a`). Separately approve `a.am: 12 → 10` based on the reviewed tally. In the failure case the correction changes `a.am` as intended but also deletes `d`: 6 before, 5 after, 5 retained, 1 deleted, zero additions, 1 changed ID among retained rows. Block at that step; do not apply subsequent rules or reshape. Do not add the two rules’ affected-ID counts and report that as two distinct IDs.

**Only the authorized correction.** Start again from raw and approve only `a.am: 12 → 10`. Compare all rows and fields: the successful copy differs in just that cell. In particular, keep `d` blank, `e` at zero and `f` explicitly null. A second cell correction or deletion blocks export. For a clean reshape, require one long row per declared tray and period, including blank readings: six trays × two periods = 12. A repeated `red` source key produces two rows each for `red/am` and `red/pm`, and 14 rows overall; block export even if the cleaning step itself passed. Check key multiplicities, not just totals.

**Approved missing-value treatment before a failed reshape.** In a separate run, add a physical row `g` with the same fields as `a` except for its ID; the grain still declares one row per tray and period. Approve `d.am: "" → 8` only, using its afternoon count as the proxy in this toy scenario. Keep the row ledger: `a 12→12`, `b 99→99`, `c -1→-1`, `d ""→8`, `e 0→0`, `f null→null`, `g 12→12`. The fill reconciles 7 rows to 7 with no deletions or additions. The reshape produces 14 rather than 12, with both red periods duplicated. Retain the successful fill receipt for review, but withhold the failed long table.

**Separate anomaly dispositions and compare estimates.** Report `b=99` as rare-valid and retain it; report `c=-1` as impossible and leave it unresolved until a decision is reviewed. In this case `d` is left missing because no morning reading or fill was approved. A reviewed recount of 5 authorizes `c.am: -1 → 5` on a copy only. The row count remains 6; the sole cell difference is the approved correction, and the raw snapshot is unchanged. For a descriptive sensitivity check, the mean of applicable numeric morning values is `110/3` before and `116/3` after, with `n=3` in both. The before value deliberately includes the impossible input to quantify the correction’s effect; it is not an inference-ready estimate.

#### Replay scope

From the source checkout, run `node --test test/research-data-quality-audit/approved-cleaning-receipts-and-reshape-gates.test.mjs`. The replay is in memory and uses only Node built-ins. It checks the toy receipts and handoff decisions, not production data, real approvals, or a general-purpose data-cleaning engine.

### Frozen MAD and reviewed dispositions

From the repository checkout root, run `node --test test/research-data-quality-audit/scripts/check-frozen-mad-cleaning-and-extract-contract.test.mjs`. The tests call the import-only helper `scripts/check-frozen-mad-cleaning-and-extract-contract.mjs` in this skill. It works on in-memory fictional records only. It does not access a pipeline, export files, validate genuine approvals, or certify a dataset for inference. The cleaning checks are part of frozen packet `B-84b670ff4f6f8795` (fragments `F-435fdf5291acf332` and `F-70c47206e707dd39`), with separate tests for original and consolidated criteria.

#### Review before changing a row

1. Profile the unchanged table with `replayToyCleaning(rows)`. The pinned `TOY-MAD-v1` rule uses reference values `9, 9, 10, 10, 11, 11`, median 10, and median absolute deviation (MAD) 1. It flags a valid integer in `[0, 100]` whose distance from 10 exceeds 5. The domain check comes first: `toy-7` at 80 is rare but valid; `toy-8` at 180 is impossible. Neither flag edits the input. `null` in an applicable row is a blank; `{ applicable: false, value: 0 }` is an inapplicable structural zero. Numeric text is a type conflict, not a number.
2. Submit only explicit `{ rowId, action, value? }` requests. Match each to a unique fictional accepted review with the same row, action, replacement value (for a correction), rule ID, and input digest, plus an opaque review ID and a nonblank rationale. A keep records a disposition without a mutation; a quarantine removes the row from the analysis copy and records its ID separately. Arbitrary deletion and unreviewed coercion are blocked. When checking a reshape, pass `projectedIds` as the **observed** candidate IDs: missing, extra, or repeated IDs block the toy export gate. This is a membership and multiplicity check, not verification of reshape contents. A failed branch returns proposals and diagnostics, but no output copy or completed report.
3. For an accepted branch, compare the input and output counts and estimates with the linked decisions. SHA-256 receipts bind the ordered JSON arrays of `{ id, applicable, value }`; they do not hash a source file or establish provenance outside the replay. A successful gate only means the requested changes and optional projection passed these checks. It does not resolve all flags left in the copy.

The exploratory numerator and denominator include every applicable numeric value, including the seeded impossible value in the no-cleaning comparison. They exclude blanks, numeric text, and structural zeros. In the fixture, the separate scenarios are:

| Replay | Applicable numeric denominator | Exploratory mean |
| --- | ---: | ---: |
| No cleaning | 8 | 40 |
| Keep the extreme and correct 180 to 12 | 8 | 19 |
| Keep the extreme and quarantine the impossible row | 7 | 20 |
| Zero-fill the blank in an independent reviewed sensitivity replay | 9 | 320/9 |

Zero-fill is not a recommended default. It changes the denominator precisely because a blank is not a structural zero. An estimate with zero observed values is `null`, not zero.

The same bundle includes a separate [aggregate-only toy extract contract](#check-a-toy-extract-without-printing-rows). A passing cleaning replay does not verify that contract.

#### Cleaning decision and final report

Reuse [the Frozen MAD replay](#review-before-changing-a-row) for the input profile, correction check, and projection membership. `reportReviewedCorrection(raw, options)` takes one proposed `correction`, its exact `review`, an independent `approvedDigest`, the observed `projectedIds`, and a separate `disputed` record for the audit. The report pin is SHA-256 of the tuple `["reviewed-correction/v1", inputSha256, outputSha256, ruleId, decisions]` prepared independently from the reviewed transformation, not from the candidate or the disputed list. Hash the UTF-8 `JSON.stringify` representation, preserving its declared member and array order; this is neither a raw-file checksum nor a signature. Keep disputes visible and unapplied. Preserve the applicable blank and the inapplicable zero. Withhold the report on an unmatched review, a digest mismatch, a missing observed projection, or missing, extra, or repeated projection IDs; membership alone does not validate reshaped values. A toy accepted review is not actual authorization.

<a id="data-quality-handoff-replay-index"></a>

## Audit held records before handoff

Use these checks after the first dataset profile, before producing a rank, joined brief, transformed table, or feature handoff. Keep the declared input contract independent of the candidate. Record failures with the affected outputs and leave unperformed checks open.

From the repository checkout root, use a trusted Node.js 22 or later:

```sh
node --test test/research-data-quality-audit/scripts/check-toy-record-evidence-and-lineage.test.mjs
```

The replay calls the import-only [toy checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-quality-audit/scripts/check-toy-record-evidence-and-lineage.mjs) with fictional classroom and administrative records. It has no I/O beyond the test runner and does not establish authority, verify real measurements, run a model, or export data. Digests here bind UTF-8 `JSON.stringify` representations of the stated records in their declared member and array order, not original file bytes or signatures. Do not regenerate an expected pin from the candidate under review.

### Measurement identity and rank sensitivity

See [Measurement identity and rank sensitivity](#measurement-identity-and-rank-sensitivity).

### Exposure on a frozen panel

See [Exposure on a frozen panel](#exposure-on-a-frozen-panel).

### Cleaning decision and final report

See [Cleaning decision and final report](#cleaning-decision-and-final-report).

### Coordinate and feature lineage

- `auditIntervals`: [Coverage against pinned classroom slots](#coverage-against-pinned-classroom-slots).
- `auditFeatureRows`: [Feature row lineage](#feature-row-lineage).

### Saved snapshot comparability

See [Saved snapshot comparability](#saved-snapshot-comparability).

<a id="dataset-compatibility-and-fidelity-audit"></a>

## Audit dataset compatibility and fidelity

A valid schema, plausible preview, or matching row count does not establish compatibility or fidelity. Freeze the input revisions and check assumptions separately from observed results. Stop the affected output on a failed control; keep it open if a required check is unassessed.

### Run the fictional cases

From the repository root, use `node --test test/research-data-quality-audit/scripts/check-toy-threshold-rules.test.mjs`. An installed skill may not include the repository tests. The [checker module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-quality-audit/scripts/check-dataset-compatibility-and-fidelity-audit.mjs) exports the functions below and operates on small, in-memory teaching records. These replays do not verify a live dataset, external action, or scientific claim. They are not general-purpose file readers or converters.

### Establish compatibility before combining inputs

- **Raster alignment (`rasterReceipt`):** Use the [grid metadata check](#grid-compatibility) for direct overlay; see [raster selection and sampled controls](#raster-selection-and-sampled-controls) for the separate selection and sampled-value fixture.
- **Spatial adjacency (`adjacencyReceipt`):** [Spatial adjacency controls](#spatial-adjacency-controls) preserve the asymmetric axis-swap fixture.
- **Cohort denominator (`cohortReceipt`):** [Study roster intersection](#study-roster-intersection) uses a compatible study roster, not the results manifest.
- **Indexed intervals (`intervalReceipt`):** [Half-open interval primitive](#half-open-interval-primitive). The compact source serialization used here is the primitive’s input pin, not the separate original-record adapter.

### Verify the features a round trip must preserve

- **Archived trees (`treeReceipt`):** See [archived tree lineage](#archived-tree-lineage).
- **Event conversion (`eventReceipt`):** See [event conversion](#event-conversion).
- **Cell conversion (`cellReceipt`):** See [cell conversion](#cell-conversion).
- **Directed graph (`graphReceipt`)**: Preserve standalone node records, the declared parallel edges (by edge ID), directed endpoints, weights, and node labels. Compare weakly connected component membership as well as the records: a reversed edge can leave components unchanged. The fixture uses a named-record graph and a tuple encoding, not a package-specific interchange format.

#### Archived tree lineage

`treeReceipt` checks round-trip fidelity. Compare exact, unique tip sets before comparing nontrivial unrooted splits. Canonicalize each split so swapping children or exchanging complementary sides is harmless. A changed split is not equivalent; differing tips are incomparable. Fixture syntax is a small Newick subset for unlabeled internal nodes, without branch lengths or annotations; no biological interpretation is involved.

For archive provenance, supply the tree revision, alignment revision and tip IDs, original input revision, inference record ID, and independently recorded previous root. `auditTreeArchive` checks the tip sets and declared root and retains support labels on the original undirected edges. It does not estimate support, reroot the archive, or make directional claims. Root and support-label provenance are not established by split equality.

#### Event conversion

`eventReceipt`: Report schema, clock, and round-trip findings separately. Pin the offset, tolerance, and an independent before/after clock control. Compare events by ID only after schema and clock checks pass; missing, extra, or displaced events fail the round trip. This tests a fictional room counter, not an acquisition format or system.

#### Cell conversion

`cellReceipt`: Round-trip an invented unit cell between named site records and tagged site tuples. Compare fractional positions and partial occupancies, and identify any unsupported field by site. Missing data are not rounded, defaulted, or treated as preserved. No real material or file format is modeled.

### Keep evidence and decisions distinct

- **Revision admission (`revisionReceipts`):** See [revision admission](#revision-admission).
- **Observation triage (`observationReceipt`):** See [observation triage](#observation-triage).
- **Curation (`curationReceipt`):** See [curation](#curation).
- **Rule ledger (`ruleReceipt`):** See [rule ledger](#rule-ledger).

#### Revision admission

`revisionReceipts`: Generate a variable codebook from declared fields, types, units and missing sentinels. Bind it and the validation receipt to the identical UTF-8 CSV digest and dictionary revision. Report unit defects separately from declared missingness. Record schema and freshness independently at a frozen evaluation time and age budget; an invalid column does not erase a stale-revision finding. Do not infer a missing timestamp. The checker only accepts the fixture's simple unquoted CSV dialect.

#### Observation triage

`observationReceipt`: Keep exact normalized text repetition and day-level bursts separate, report their overlap by opaque ID, and separate declared boilerplate from copy flags. Mark missing or invalid dates unassessed. Retain an override with its rationale without deleting the observations. Neither signal establishes intent or authenticity.

#### Curation

`curationReceipt`: Quarantine planted unresolved identifier tokens before grouping exact and near copies. Record duplicate families on their original split assignments before retaining one representative per family. Reconcile quarantine, retained and duplicate IDs against the input; do not echo document text. Token overlap is a teaching rule, not a semantic duplicate or privacy guarantee.

#### Rule ledger

`ruleReceipt`: Use a versioned set of classroom score rules with explicit inclusive or exclusive thresholds. Report independent property and interference rule outcomes as `triggered`, `not-triggered`, or `indeterminate`; missing data are not negative evidence. The cards are invented numbers, not compound assessments or evidence for any scientific ruleset.

### Limits

Structure-specific compound notation equivalence and scaffold grouping remain open. Opaque aliases or generic split keys would not verify that identity or scaffold evidence.

<a id="dataset-review-bounds"></a>

## Replay a bounded dataset review

Use this read-only check to count blanks and flag numeric readings outside a review interval declared before inspecting the table. This is a detection step: a flagged reading may be valid, and no record is removed or changed. The output cannot establish a cause or determine whether the data are suitable for analysis.

### Replay the synthetic example

From the source checkout, run `node --test test/research-data-quality-audit/scripts/check-dataset-review-bounds.test.mjs`. The test supplies the original synthetic table, its predeclared bound, and two separately retained exact-byte SHA-256 pins. The expected output for that replay is:

```json
{"schemaVersion":1,"counts":{"rows":8,"blank":2,"null":1,"absent":1,"numeric":4,"outsideReviewBound":1},"reviewRequired":true}
```

The two blanks are empty or whitespace-only strings. One explicit null and one absent field are counted separately. All four numeric readings count toward `numeric`, including the one flagged reading. The report does not show which row was flagged, any reading, or either endpoint.

### Run on a permitted local table

Before inspecting the readings, record the unit, reason for the review interval, inclusive endpoints, and maximum row count. Keep the bound file's SHA-256 in a trusted record separate from the input file. Obtain the table's SHA-256 from a separately retained receipt for the approved snapshot. Do not regenerate either expected digest from the files about to be replayed. The script checks exact bytes, including whitespace and line endings; it cannot attest to who retained the pins or when the bound was set.

```text
node skills/research-data-quality-audit/scripts/check-dataset-review-bounds.mjs BOUND_FILE TABLE_FILE BOUND_SHA256 TABLE_SHA256
```

- The bound file is a JSON object with exactly four keys: `schemaVersion` (must be `1`), `maxRows` (integer from 1 to 128), `lowerInclusive`, and `upperInclusive`. Both endpoints must be finite JSON numbers and the lower endpoint must be strictly less than the upper one.
- The table is a JSON array of row objects with one optional key, `reading`. A present reading must be a finite JSON number, an empty or whitespace-only string, or `null`. A numeric string is invalid. Comparisons use JavaScript's double-precision numbers; use a different check if rounding near an endpoint could change a decision.
- Use stable local regular files. Both inputs must be UTF-8 JSON without a byte-order mark. The bound file is capped at 1 KiB and the table at 16 KiB. Reads request no more than the cap plus one byte per file, and JSON nesting may not exceed eight levels. Duplicate keys, including keys that match after decoding escapes, are rejected. A failed check exits nonzero and emits no partial profile.

### Review what the flag means

Check units, coding rules, and source lineage with the data owner before deciding whether a flagged reading is plausible or needs correction. Review blanks, nulls, and absent fields against the collection protocol and planned analysis denominators. `reviewRequired: false` only means no numeric reading crossed the declared endpoints; it does not validate units, missingness, lineage, or study design. Check disclosure rules before sharing even aggregate counts from small or sensitive datasets.

<a id="delimited-dialect"></a>

## Profile a delimited file before coercion

Use this opt-in check on a permitted local export when its filename is misleading or when importing it could change padded IDs, numeric notation, or missing-value codes. It reports evidence for review, not a schema or a cleaned copy. It does not change either input.

### Run the check

Keep the lowercase SHA-256 digests of the **exact data bytes** and **exact review-plan bytes** in a trusted local record separate from the files being checked. Obtain the expected data digest from a verified handoff or snapshot, and record the expected plan digest when the plan is reviewed. Do not compute either expected digest from the file currently under review just to make the check pass. Changes to line endings, whitespace, or the UTF-8 BOM change the digest.

From the skill directory, run:

```sh
node scripts/check-delimited-dialect.mjs --profile DATA_PATH DATA_SHA256 PLAN_PATH PLAN_SHA256
```

The UTF-8 JSON plan must contain exactly these keys (values below are examples):

```json
{"schemaVersion":1,"idColumns":[1],"suspectSentinels":["HOLD_AMBER"]}
```

- `idColumns` lists distinct 1-based column ordinals to retain as text. Use `[]` if none were declared. Ordinals are evaluated separately in each candidate dialect; an out-of-range ordinal triggers review.
- `suspectSentinels` lists up to 32 distinct, nonblank text tokens, each up to 128 UTF-16 code units. Use `[]` if none are known. Match is exact after parsing quotes, without case folding, trimming, or Unicode normalization. A match is counted as **unresolved**, separately from empty or whitespace-only cells; it is not marked missing. The checker does not discover undocumented tokens that were not supplied.
- Duplicate JSON keys are rejected, including keys that decode to the same string via JSON escapes.

### Read the evidence

Candidate delimiters are semicolon, comma, tab, and pipe; the extension is ignored. A plausible candidate has a header record and at least one data record, two or more fields, strict double-quote syntax, and a consistent width. Escaped quotes (`""`) and line breaks inside quoted fields are supported. Counts for quoted fields, embedded separator characters and quoted line breaks help explain the interpretation. If two candidates are plausible, the checker reports both and leaves the selected candidate unset. It treats the first record as a header by convention; it does not verify header labels.

The column report uses ordinals only. Declared ID columns and columns with digit strings that start with zero and contain at least two digits get `retainAsText`. Exact repeated ID strings beyond the first instance are counted, skipping blanks and suspect sentinels. For instance, `00309` and `309` remain distinct. Do not merge IDs based on numeric equality. Counts of lexical shapes are not validated types. Outside text-retention columns, a mixture of dot and comma decimals, grouping-like syntax, or a token with an ambiguous grouping/decimal separator triggers numeric review. A mix of year-first hyphenated and year-last slash date shapes triggers date review. Numeric/date-like text mixed with other shapes is also flagged. These checks do not validate dates or determine units, numeric locales, or possible scientific notation. No cell is coerced.

| Exit | Status | Next step |
| --- | --- | --- |
| 0 | `profile-only` | One candidate, no flags in the checks performed. Verify the interpretation before importing. |
| 1 | `review-required` | Resolve competing dialects, column flags or a candidate hitting a work cap before coercion. Confirm sentinel meaning with a data dictionary or owner. |
| 2 | `rejected` | No usable profile. Check pins, file type, quoting, shape, or limits as indicated by the fixed diagnostic codes. |

The checker reads only regular files, at most 512 KiB of data and 8 KiB of plan (one extra byte can be read to detect growth past either cap). It tries at most four parses, each capped at 1,000 data records plus a header and 64 columns. A candidate exceeding a cap is not partially reported. Non-UTF-8 bytes, unsupported controls (including NUL), and recognized PDF or GIF signatures are rejected without format fallback, decompression, or workbook parsing. Valid UTF-8 that looks like a rectangular table is not proof of origin; this is not a universal file-type detector.

Output is one JSON report with candidate and column counts, ordinal decisions, and fixed diagnostic codes. It includes no paths, input digests, header names, cell values, rows, or accepted schema. Review aggregate counts before sharing them; they are not a privacy guarantee. Use the separately retained pins to associate the local report with its inputs.

<a id="denominator-schema-and-score-audit"></a>

## Local denominator and schema audit

Use these checks on small, fictional records to decide which comparisons the supplied definitions support. The module is opt-in, takes in-memory inputs, and does not run a pipeline, verify provenance, or grant access. From the repository checkout, run both sets of original and consolidated acceptance tests:

```sh
node --test test/research-data-quality-audit/scripts/check-denominator-and-schema-audits.test.mjs
```

### Observation and schema checks

| Helper | Supply | Read the result |
| --- | --- | --- |
| `auditChannels(channels)` | Two records with `id`, `viewDefinition`, `followUpDaysKey` (e.g. `14d`), `mature`, and separate `{ eligible, observed }` pairs for `view`, `completion`, and `retention`. For one bounded comparison, supply `completion.aligned` on each with a shared `basis` and subset counts. | Keep each stage's eligible denominator. Different view definitions or follow-up lengths block pooled lift; the helper never calculates lift. Immature retention keeps its counts but no rate or outcome label. The common-basis completion comparison is descriptive; the counts cannot verify that the subsets really were aligned. |
| `reconcileWindow({ total, nestedSubtotal, open })` | A total that already includes its nested subtotal, with `open` indicating whether follow-up is unfinished. | For total 10 and subtotal 4, report 10 and rate 0.4. With `open: true` the rate is provisional, not final. |

#### JSON sample schema diff

`diffSamples(before, after, moves)`

**Supply:** Two parsed JSON samples and optional, nonoverlapping `{ from, to }` JSON Pointer moves. A move must map a path present only in the before sample to a path present only in the after sample.

**Read the receipt:** Lists changed paths and types, not values. Without a mapping the old and new paths are removal and addition. Arrays are compared by index; changed subtrees are summarized at the first changed path. Paths contain sample key names and must be screened before sharing. The diff describes samples, not a schema inferred for all records.

#### Within-account rank

Invoke `rankAccount` separately for each roster with a fixed account, view definition, and window. A positive median yields descriptive within-account view-to-median ratios with local locators; ties share rank. A zero median yields no rank or lift. No pooled lift is computed.

### Cohort and score checks

| Helper | Supply | Read the result |
| --- | --- | --- |
| `auditActivations(cohorts)` | Two cohorts with `id`, `eligibleIds`, `activationIds`, `expectedEligible`, `tolerance` (absolute count), `loggingBasis`, and `retentionWindow`. | Count distinct eligible IDs, deduplicate in-roster activations by ID, and report excluded events and guardrail status. Out-of-tolerance counts or incompatible logging/window definitions block retention comparison. Matching definitions alone do not establish retention; no outcomes are supplied. |
| `diagnoseDropOff(channels)` | The channel records above. | Report observed completion counts and separate denominators. If rates differ, consider eligible exposure volume, audience relevance, and offer or completion friction. Recount at a common follow-up in matched intake and audience strata, then compare rates by offer within strata. Do not infer which hypothesis caused the gap. |

#### Versioned score alignment

`auditScores(rows)`

**Supply:** Rows with `namespace`, `id`, `release`, `scoreBasis`, and a finite `score` or explicit `null` for unscored.

**Read the receipt:** Same ID in different namespaces stays distinct. A repeated scoped key is flagged and no score is chosen for it. Incompatible releases or score bases block pooling. `aligned` only describes the checked metadata and score presence; it is not a pooled estimate.

The [score adapter replay](#metadata-adapter-replays) has separate original and consolidated observations: state the score basis in the original, and preserve `null` for unscored rows in the shared check. Treat duplicate-key, mixed-release and mixed-basis failures separately; no coercion or pooling.

#### Observed horizon retention

Supply deduplicated, disjoint cohorts under one versioned outcome definition, one cutoff day, and one positive horizon. Call `retentionMatrix` with enrollment day, last observed day, and the measured outcome at that horizon. A cohort can include both eligible and unclassified entries. Unobserved, immature, or missing outcomes never enter the retained or nonretained denominator. A zero eligible count has no rate.

#### Fully observed versioned retention

`auditVersionedRetention(definition, groups, reports)`

**Supply:** A `revision`, `unit: 'distinct-person'`, half-open integer-day `window`, and `denominatorLineage`. Give two disjoint group rosters (`id`, `eligibleIds`, `events` of `{person, day}`) and two reports with the same definition fields and keyed `totals` (`id`, `eligible`, `retained`).

**Read the receipt:** Count only distinct roster members with a return inside the window, noting repeated and out-of-roster events. Match both reports to the pinned definition and recomputed group totals by ID. If either report counts events, has a different window, uses a different revision or denominator lineage, or reports different totals, block comparison. This example assumes the declared window is fully observed.

This does not establish maturity or admissible outcomes under the separate observed-horizon rule.

`absent` means a required field or observation was not supplied; `unknown` means the available record does not establish an outcome or a comparison; `failed` means validation or a declared guardrail failed. An explicitly unscored or immature record is not a verified zero. A verified zero rate requires a zero numerator and a positive denominator; a zero denominator leaves the rate undefined (`null`). Here `verified` refers only to the supplied fictional record or count check, not independently measured data.

<a id="feature-row-lineage"></a>

## Feature row lineage

`auditFeatureRows(manifest, output)` compares hand-authored educational descriptor rows with a separately held manifest. Keep source ID, disposition and rejection reason; for accepted rows, record the fixed expected vector, split, and an independently supplied equivalence-group ID. Match the output `revision` and `settingsSha256` to the manifest revision and the digest of `manifest.settings` (including `width`). Use SHA-256 of the UTF-8 `JSON.stringify` representation in declared member and array order, not original file bytes. Do not derive the expected pin or vectors from the candidate. Verify values by source ID after filtering, not by position in the unfiltered table. A shifted vector can have the correct shape and still belong to the wrong source. Flag equivalence groups appearing in more than one split even if rows are otherwise aligned. This checks declared aliases and precomputed descriptors only; it does not infer aliases, compute descriptors, or use public chemistry records.

<a id="field-card-index-and-versioned-export-replays"></a>

## Held metadata audit replay

From the `aio-deep-research` checkout root, run:

```sh
node --test test/research-data-quality-audit/scripts/check-opaque-metadata-ledgers-and-offsets.test.mjs
```

The replay operates on invented labels, dates, number pairs and revision identifiers in memory. It does not read datasets or contact a service. Original and consolidated assertions have separate test cases, including where the consolidated checks share the same implementation.

- **Field cards (`S-5ceb3ca4bc7a75a6`).** [Field cards](#credited-occurrence-intake). The original and shared checks retain separate results.
- **Offset and index declarations (`S-83f554976a282ff1`).** [Offset and index declarations](#declared-offset-and-index-adapter). Native-index and release-pinned figure checks remain open.

### Versioned paper export ledger

An invented rule release (`paper-export-r1`) checks domain terms and the `(domain, entry)` compound key. The ledger exposes only fixture IDs, reason codes, the release label and counts; a different release blocks the check. This exercises the ledger mechanics only. Clinical conformance remains open without an authoritative pinned ruleset and a conformance check against it.

<a id="format-batch-and-occurrence-lineage"></a>

## Local checks for comparability and lineage

Use these checks on small fictional teaching or administrative records before comparing outputs. Each check returns a local receipt, not a validation of an instrument, dataset, or causal claim. The helpers take in-memory data, do not change the inputs, and do not collect records.

### Format snapshot comparison

From the checkout root, this example compares two aggregate bulletin snapshots. The poster total rose by three; the other format is absent from the second period, so there is no comparable overall trend.

```sh
node --input-type=module -e "import {compareFormatSnapshots} from './skills/research-data-quality-audit/scripts/check-batch-occurrence-recording-and-retention-audits.mjs'; const first={period:'p1',measure:'count-v1',days:14,formats:[{format:'poster',total:12},{format:'notice',total:3}]}; const second={period:'p2',measure:'count-v1',days:14,formats:[{format:'poster',total:15}]}; console.log(compareFormatSnapshots(first,second));"
```

#### Matched format and period

`compareFormatSnapshots(left, right)`

**Supply:** Distinct period labels (`period`), measurement revision (`measure`), period length (`days`), and one `{format, total}` per observed format in each snapshot.

**Read the receipt:** Compare shared formats only when the metric and period length agree. List formats observed on just one side; do not fill an absent count with zero. An explicit observed zero is a count, not a missing format. `comparable` describes the checked basis and coverage, not the direction of a pooled trend.

Missing formats are distinct from equal-direction changes of a stored series.

### Decide what can be compared

- [Crossed batch contrast](#crossed-batch-contrast)
- [Credited occurrence intake](#credited-occurrence-intake)
- [Disposition-aware export reload](#disposition-aware-export-reload)
- [Format snapshot comparison](#format-snapshot-comparison)
- [Fully observed versioned retention](#fully-observed-versioned-retention)

#### Crossed batch contrast

`auditBatchSignal(rows, {batches, groups})`

**Supply:** Two ordered batch labels and two ordered group labels; rows with unique `id`, `batch`, `group`, and a small integer `value`.

**Read the receipt:** Check all four cell counts first. With equally sized, nonempty cells, subtract each batch mean and add the grand mean. `before` and `after` report second-minus-first marginal mean differences on both axes. A toy preservation result requires reduced absolute batch contrast and a nonzero group contrast unchanged within numerical tolerance. A confounded design has no corrected rows; its two raw contrasts cannot identify separate effects. Unequal cells are outside this checker’s scope.

#### Credited occurrence intake

`auditOccurrenceIntake(dataset, policy)`

**Supply:** A saved fictional catalog with `id`, `query`, `attribution`, `license`, and `rows`; each row has `id`, `match`, `taxonId`, `date` (`YYYY-MM-DD`), `latitude`, `longitude`, `uncertainty`, and `area`. Set `asOf`, `maxUncertainty` (in the same declared units), and `effortByArea` (`area`, `visits`).

**Read the receipt:** Hold non-exact matches, invalid or future dates, out-of-range coordinates, over-threshold uncertainty, and rows from undeclared or unsampled areas. Never swap coordinates automatically: reversal can leave both numbers in range. Retain the query and credit on the receipt; unequal or zero declared effort makes retained rows `coverage-limited`, not invalid. Equal visits do not establish representative coverage. Match labels and licensing are supplied, not verified here.

For the field-card replay, keep opaque card receipt IDs distinct from the occurrence labels used for duplicate checks. Quarantine every member of a repeated occurrence key and retain credit for the dataset. This is not taxon resolution, a Darwin Core validator, or an estimate of sampling bias.

### Reuse the stage and cohort checks

For fictional notices with equal observed reach but different eligible follow-through, use [the local denominator audit](#denominator-schema-and-score-audit) for stage-specific eligibility and any bounded common-audience comparison, rather than one overall conversion rate.

When follow-up is incomplete, use [the retention matrix](#alignment-and-eligibility-audit) for the observed-horizon eligibility rule, not the fully observed versioned-report comparison.

Compound-specific canonicalization, descriptor replay, and scaffold grouping remain outside these local checks. A generic join by ID would not demonstrate that the upstream identities or descriptors were correct.

<a id="frozen-mad-cleaning-and-extract-contract"></a>

## Replay toy cleaning decisions and dataset contract checks

From the **repository checkout root**, run:

```sh
node --test test/research-data-quality-audit/scripts/check-frozen-mad-cleaning-and-extract-contract.test.mjs
```

The tests call the import-only helper `scripts/check-frozen-mad-cleaning-and-extract-contract.mjs` in this skill. It works on in-memory fictional records only. It does not access a pipeline, export files, validate genuine approvals, or certify a dataset for inference. Exact replay scope: frozen packet `B-84b670ff4f6f8795`, fragments `F-435fdf5291acf332` and `F-70c47206e707dd39`. Original and consolidated criteria have separate tests.

### Review before changing a row

See [Review before changing a row](#review-before-changing-a-row) for the frozen MAD rule, reviewed dispositions, observed projection checks, and denominator comparisons.

### Check a toy extract without printing rows

See [Check a toy extract without printing rows](#check-a-toy-extract-without-printing-rows) for independent schema and freshness findings and the aggregate-only inference gate.

<a id="frozen-panel-exposure"></a>

## Exposure on a frozen panel

`auditRankPanel(eligible, observed, target, k)` takes unique query/time keys and fetched `{ key, items }` records in rank order. No fetched record means unfetched; an empty fetched list means observed absence. A target below `k` is observed but not exposed in the top `k`. Return coverage as fetched/eligible and exposure as top-k hits/fetched, both as count pairs. For four eligible lists, one hit, one observed absence, one below cutoff, and one unfetched, report coverage `3/4` and exposure `1/3`, not `1/4`. A zero denominator is undefined, not zero exposure. Define panel eligibility and list completeness before interpreting either count. Do not pool ranks across lists; count each fetched list once against the same cutoff.

<a id="grid-unit-and-coverage-checks"></a>

## Synthetic checks for grids, units, and coverage tracks

Import the named functions below from [the bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-quality-audit/scripts/check-grid-unit-and-coverage.mjs). It uses Node.js built-ins and never reads files, invokes other tools, or contacts external services. Pass only small, synthetic records with opaque identifiers. These are metadata and arithmetic checks, not instructions to ingest or transform production data.

### Grid compatibility

Call `reviewGrid(expected, raster)` with two cached metadata records. A raster has `objectId`, a declared `crs` token, `shape` (two positive integer dimensions), `origin` (two finite coordinates), `resolution` (two positive cell sizes), and `hasNoDataMask` (explicitly `true` if the mask was retained). Use the same coordinate, axis order, and unit conventions for both inputs. Equal dimensions do not rule out a shifted origin or a missing mask. A `blocked` result lists the mismatches and holds the overlay.

For a catalog-to-raster check, call `reviewGrid(catalogRecord, raster, { catalog: true })`. The catalog record declares `objectId`, `crs`, and `resolution`; the check retains both object IDs and blocks an unreviewed transform when the declarations disagree. Record the reasons with the source IDs. `metadata-compatible` is not approval to transform: this checker does not interpret CRS definitions, verify actual mask pixels, assess rotation or skew, or perform reprojection.

#### Raster selection and sampled controls

Use [grid compatibility](#grid-compatibility) for direct overlay. Even equal-looking center bounds can hide a frame and pixel-size mismatch. Record each candidate's date, cloud fraction, and selection reason against a pinned policy. For the selected layer, hold the overlay until a revisioned source-to-target translation and nearest-center resampling rule are recorded. Check both the coordinate residual against a prescribed tolerance and the sampled value at an independently known target control. The fictional CRS labels are tokens; translation and one sampled cell do not establish a general projection or certify a raster.

#### Affine control point

Record the grid definitions, why the pair and sampling rule were chosen, and an independent expected control value. Do not overlay different coordinate systems or cells directly. `auditControlPoint` checks a declared axis-aligned affine map from a target cell center to the source coordinate space and samples the nearest source center on a regular, positive-resolution rectangular grid. The containing cell is the tie rule on an interior boundary. This verifies one control point, not a full overlay or a real-world coordinate conversion.

#### Spatial adjacency controls

Pin axis order, per-axis scale, distance rule, and expected pairs before testing a neighborhood graph. The fixture uses unequal axis scales so switching input columns changes which pair is close. Withhold interpretation on a changed or unassessed control. A symmetric grid alone may not expose a swap.

### Unit-aware descriptive calculation

Call `auditBlockLoading(row)` with `system`, numeric `mass` and `height`, and explicit `massUnit` and `heightUnit`. Use `metric` (`kg`, `m`) or `imperial` (`lb`, `in`). The inert-block example converts to SI and returns mass divided by squared height with the formula and version. Mixed or undocumented units and invalid heights return a rejection reason without a derived value. The result is a toy mechanical descriptor, not a human measurement or a diagnosis.

### Reference and denominator lineage

Call `reviewCoverage(reference, counts, denominator)` using a trusted toy reference `{ axisId, binWidth, binCount }`. Its identity is the SHA-256 of the UTF-8 JSON tuple `["toy-reference/v1", axisId, binWidth, binCount]`, also available via `trackReferenceSha256(reference)`. The `{ objectId, referenceSha256, values }` count record must carry the reference digest from when those counts were produced; do not replace it to clear a mismatch. Use an independently identified denominator `{ objectId, value }`.

Use one slot per bin, `null` for unobserved and `0` for observed zero. A wrong digest blocks normalization and plotting. A valid result records the count digest, reference and denominator identity, numeric bin fractions, and their sum over observed bins. The sum can exceed 1 if a sample contributes to multiple bins. The terminal plot labels exact half-open bin intervals; `gap` means unobserved and `.` means observed zero. Read exact values from the bin records rather than from the rounded bar lengths. This checks invented counts on a toy coordinate axis, not file-format compatibility or biological data.

#### Declared bin grid comparison

Compare the declared axis, bin size and bin count before comparing precomputed bin records. Different bin sizes can make rows incomparable even when axis and count match. On matching grids, an absent bin also makes its counterpart incomparable; a measured zero does not. Do not rebin or fill gaps. A declared comparison grid is not the reference tuple, an exact-byte pin, or denominator evidence. The [wrong-ruler replay](#reuse-existing-checks-for-matched-contracts) is a separate reference-binding control.

<a id="indexed-track-compatibility-replay"></a>

## Toy offset and track compatibility receipt

From the checkout root:

```sh
node --test test/research-data-quality-audit/scripts/check-indexed-track-compatibility.test.mjs
```

This replay uses compact JSON held in memory as a toy file, a separate toy offset index, fictional assembly/axis labels, and already-assigned numbers. It does not read external data. The script reuses the owner's `auditIndexedSpans` check for reference, digest and interval validation.


- **Track compatibility:** Refuse a direct comparison when reference, axis, length, or normalization labels differ. Matching labels permit this toy comparison; they do not authenticate the metadata. Coverage reports `observed` with the actual value (including `0`), `absent` with `null`, or `held` with `null` when overlapping rows were excluded.
- **Descriptive plot:** Hold both rows in each overlap pair. For the overlap fixture, only `gamma` is accepted: `....###.` marks its occupied offsets `[4,7)` on an eight-slot axis (`#` occupied, `.` outside the row); its supplied value is `2`. The plot contains no marks or values from held rows.

The suite separates five original assertions from two consolidated cases, one of which is shared by the four units with identical consolidated criteria. It establishes only toy metadata behavior. Native-format indexing and tool/provider compatibility, authoritative reference identity, and domain interpretation or workflows remain unverified and are not inferred from this replay.

### Original record pin and indexed spans

`auditIndexedSpans` checks the index reference and exact original compact JSON (`JSON.stringify`, UTF-8) before normalizing using the [half-open interval primitive](#half-open-interval-primitive). Check the declared axis bound; an end at the bound is valid. A changed span invalidates the saved index even if its reference label is unchanged. Reconcile the saved offset entries, and compare hit IDs and counts from a matching index against a direct scan. Retain original row and query coordinates. The temporary canonical digest only serves the in-memory call; it is not independent evidence. Report unordered overlapping hit pairs after clipping separately from union coverage.

### Declared offset and index adapter

For the declaration fixture, `compareToyTracks` compares the two declared offset pairs and preserves both original conventions and pairs. Refuse a missing coordinate declaration rather than inferring one. Convert a declared one-based closed pair `[start, end]` to zero-based `[start - 1, end)` before comparing. Converted equal intervals agree; touching endpoints do not overlap. Hold comparison on incompatible assembly, reference, or manifest/index declarations even when pairs agree. This comparison is separate from the digest-bound union-coverage primitive below and does not verify any serialized or native index. Keep the release-pinned figure and strand-specific feature-order and coordinate checks open.

### Half-open interval primitive

`intervalReceipt` checks the index, query and row reference labels and the digest of the supplied source serialization (`JSON.stringify`, UTF-8) before checking endpoints. Zero-based `[start,end)` excludes its end. Convert one-based inclusive `[first,last]` to `[first-1,last)` before comparison. Clip to the query, then compute union coverage so overlapping offsets count once. Touching endpoints do not overlap; a span beginning at the query end contributes nothing. This is a toy binding, not a test of an external index format.

<a id="matrix-label-and-offset-snapshot-replays"></a>

## Fictional metadata integrity replay

From the checkout root, run the bounded replay with Node's built-in test runner:

```sh
node --test test/research-data-quality-audit/matrix-layer-and-offset-snapshot-comparisons.test.mjs
```

The replay uses only invented exercise-sheet labels, two numeric layers, and card IDs with zero-based offsets. It reads no upstream files and makes no network or provider calls.

- **Ordered matrix labels and layers.** [Ordered matrix layer fidelity](#ordered-matrix-layer-fidelity). Original JSON and consolidated selection checks are separate; native H5AD and backed slicing remain open.

### Decoded offset snapshot comparison

`compareOffsetSnapshots` takes two decoded `{ width, rows }` snapshots with 1–32 rows and a shared width of 1–256 positions. Each row has a unique fictional `card-` ID and sorted, unique, in-range offsets. It compares by ID, not row order, and counts missing IDs, added IDs, and shared IDs whose offset lists differ (`shifted`). A replacement can hide a missing ID in the total. The original analogue checks the combined defect in two parsed JSON payloads; the separate consolidated check isolates each defect and includes a reorder-only control. The original two-file alignment load is not exercised and remains open. This checker does not parse alignment files or inspect content behind the metadata.

<a id="measurement-and-reconciliation-audit"></a>

## Audit fictional measurement and reconciliation records

From the checkout root, replay the shared acceptance fixture with `node --test test/research-data-quality-audit/mask-tree-waveform-and-span-reconciliation.test.mjs`. It uses only invented records and does not run a provider, laboratory workflow, external index, or native scientific tool. These are proposed acceptance checks, not observed results. A pass on a fixture does not establish a quality finding on real data.

### Bind records before using measurements

- **Shape masks:** [Exact annotation pin and independent mask overlay](#shape-mask-measurements).
- **Archival tree:** [Original root and support-label controls](#archived-tree-lineage).
- **Cluster assignments:** See [declared cluster assignment evidence](#declared-cluster-assignment-evidence).
- **Paired manifests:** See [opaque pair manifests](#opaque-pair-manifests).

### Check differences without collapsing distinct failure modes

- **Stored counters:** See [stored counter change](#stored-counter-change).
- **Waveform controls:** [Timestamp, amplitude and separate two-tone controls](#timestamp-and-spectral-controls).
- **Indexed spans:** [Original-record pin and indexed spans](#original-record-pin-and-indexed-spans). Relate the endpoint and overlapping-pair controls to the union receipt without treating normalization as new evidence.

### Reuse existing checks for matched contracts

- **Snapshot reconciliation:** [Snapshot reconciliation and aggregate gating](#snapshot-reconciliation). This replay has separate expected, observed and membership inputs; uncovered expected IDs are a seeded suppression case.
- **Corpus observations:** [Observation triage and override evidence](#observation-triage). The fixture retains an invented override and rationale; it is not an actual reviewer decision.
- **Coverage bins:** [Reference and denominator lineage](#reference-and-denominator-lineage). This replay plants a wrong-ruler pin and distinguishes a measured zero from an unobserved bin.

### Declared cluster assignment evidence

Supply batch, condition, marker values with source IDs, reference ID, and posterior probabilities. `auditLabelEvidence` flags a condition restricted to one of multiple batches. A label is supported in this fixture only if its supplied probability and lead over the next candidate satisfy the declared thresholds. Keep the source markers, probabilities, and alternatives even when no label is assigned. The receipt does not fit a model or certify harmonization.

### Opaque pair manifests

`reconcilePairReceipts` groups opaque entries by pair and verifies their sides, compares the classifier receipt to the declared reference ID, and reports adjacent and total losses from precomputed counts of the same grain. Reconciled counts do not clear manifest or reference findings. No sequence content is inspected.

### Stored counter change

`compareStoredSeries` aligns two retained series by their ordered period IDs. Check the sign of each change independently from the absolute difference in change sizes. Equal direction is not interchangeable magnitude. The tolerance is an absolute allowance in the supplied units; this assumes identical grain, units, and period definitions.

<a id="measurement-identity-and-rank"></a>

## Measurement identity and rank sensitivity

`auditMaterials(catalog, properties, weights)` joins inert classroom tile scores and quantities by `id`, `structure`, and `revision`. Keep the catalog `composition` label and `stability` disposition and each property row's `metric`, `unit`, `method`, `condition`, and `value`. Preserve a missing property as `null` with its unit. Hold incompatible rows and withhold that item's rank pending reconciliation. A numerical value contributes to a replicate count only within an identical identity, metric, unit, method, and condition; a computed value under a different condition is not a second measurement. These checks do not establish statistical independence even for matching rows.

Rank only eligible catalog entries with a complete set of the declared toy rubric scores in points for `class-set-v1`. Multiply scores by the supplied weights and add; do not zero-fill missing terms. The two retained tiles have scores `(8, 6)` and `(6, 8)`: `(1, 1)` ties at 14, `(3, 1)` favors the first 30 to 26, and `(1, 3)` reverses the order. Display order within a tie is not a win. These weights and properties are fixture values, not materials guidance.

<a id="metadata-adapter-replays"></a>

## Held metadata audit 4

From the checkout root, run the bounded replay:

```sh
node --test test/research-data-quality-audit/metadata-adapter-replays.test.mjs
```

The test calls four in-memory checks in `skills/research-data-quality-audit/scripts/check-declared-metadata-replay-adapters.mjs`. All inputs are fictional declarations, not records imported from another format. The original and consolidated checks have separate assertions. The two study-label entries share the same consolidated check.

| Group | Original check | Consolidated check |
| --- | --- | --- |
| `S-83f554976a282ff1` | Two paper garden cards use different offset grids; their rows are incomparable, and the receipt identifies the missing span separately from a measured zero. | Isolate the bin-size mismatch with the same axis and bin count. On matching grids, an absent bin also makes its counterpart incomparable; a measured zero does not. |
| `S-7623526da140f915` (`137ae9cd…`) | Preserve both declared definitions and scopes; an unverified match blocks pooling. | Exclude rows on the wrong build, report reused item IDs and missing batches, and retain units, adjustment family and suppression status. |
| `S-7623526da140f915` (`265ddf88…`) | An alias with two declared targets and a wrong build each exclude a result without dropping its units. | Same shared check as above, using a separate fixture from either original. |
| `S-3be0b3b83bc90ac1` | A frozen matrix rejects a mislabeled layer. Batch and class coincide in the toy fixture; loss of separation is not evidence of correction. | Reject a fractional array labeled as counts, a permuted feature axis and an unknown category. Flag group reuse across splits and do not credit lost separation. |
| `S-313bd38d6d0c9ef1` | State the score basis; reject duplicate keys and mixed releases independently. | Distinguish equal IDs across namespaces from duplicates within one, reject mixed releases or bases, and preserve unscored entries as null. |

The receipts do not rebin offsets, infer labels, harmonize results, compute pooled values, or apply matrix corrections. `aligned` in the score receipt only describes declared metadata and scored-record checks. The replay does not verify native formats, provider records, accession authority, real-world compatibility, or analytical validity.

### Methods for the fixture rows

- Offset grid: [Declared bin grid comparison](#declared-bin-grid-comparison).
- Both study-label rows: [Declared study label adapters](#declared-study-label-adapters).
- Matrix: [Frozen matrix diagnostic adapter](#frozen-matrix-diagnostic-adapter).
- Score: [Versioned score alignment](#versioned-score-alignment).

<a id="pinned-slot-coverage"></a>

## Coverage against pinned classroom slots

`auditIntervals(contract, vocabulary, spans, dummy)` uses invented classroom schedule slots. Freeze the timeline `reference`, `convention` (`zero-based-half-open`), ordered vocabulary `{ reference, convention, slots }`, its `vocabularySha256` (hash `["schedule-slots/v1", vocabulary]`), and `fixtureWidth`. Both spans and slots declare `{ start, end }`; spans additionally carry `id`, `reference`, and `convention`. Compute the pin as SHA-256 of the UTF-8 `JSON.stringify` representation in declared member and array order, not original file bytes; do not regenerate the expected pin from the candidate. Each covered span must fit wholly inside at least one slot. Reject mixed references, an indexing-convention mismatch, and a stale vocabulary or dummy pin before reporting coverage. Then report uncovered IDs separately from dummy matrix shape, which requires finite vectors of the declared width and IDs aligned to covered spans in their input order. A dummy shape or alignment failure does not erase valid coverage counts. Three input spans can yield two covered rows and a valid `2 × 2` dummy matrix; shape does not imply full coverage or useful representations.

<a id="pulse-clock-imaging-and-export-reconciliation"></a>

## Toy audit receipts: pulse clock, imaging metadata, and snapshots

Use these local checks for fictional records only. They exercise three distinct pre-inference gates from the data quality audit. They neither read source datasets nor establish clinical validity, instrument calibration, or the cause of a discrepancy.

### Pulse clock

Call `auditPulseClock` from `scripts/check-pulse-clock-imaging-and-export-reconciliation.mjs` with `tickMs` from the independent toy clock, `declaredHz` from the simulated header, ordered binary `samples` (`atMs`, `level`), and point `events` (`id`, `atMs`). Reject duplicate, backward, and off-grid sample times. A jump of more than one tick starts a new segment. Check the header against the clock only if an intact adjacent pair is observed. Events on segment endpoints belong to the segment; events strictly between segments are in a gap, and events beyond the recorded range are outside. The rate uses intervals between isolated impulses within each segment, in Hz; fewer than two pulses yields no estimate. This does not detect peaks in arbitrary analog data or correct timestamps.

#### Timestamp and spectral controls

`waveformReceipt` reconciles the declared sampling rate against the annotated millisecond clock, checks time and amplitude at event ticks, and flags a gap before calculating features. Pulse rate uses elapsed time between verified events within each segment. A separate two-tone control checks amplitudes and frequencies in native DFT bins per segment. Do not bridge gaps, resample, filter, or infer timing from a live device.

### Imaging metadata

Call `auditImageMetadata` with a common `space`, a `preprocessingRevision`, a maximum inclusive `maxReferenceLagDays`, and toy scan rows. Each row has a distinct scan `id`, a `subject`, a `split`, an `acquisitionDay`, a `referenceDay`, and the derived output's space and revision. Group by subject before checking splits; a subject in multiple splits blocks validation. Measure reference lag from that scan's acquisition day, not a shared study date. Missing, premature, or late references also block validation. Keep exact provenance failures by scan and field: reject missing or incompatible space/revision for comparison, and do not infer a registration or replace a missing revision. These are gates for the submitted batch, not proof that the study has sufficient validation coverage. No images or identifying fields are needed.

### Reconcile two exports, then check aggregate coverage separately

#### Pinned export discrepancies

`reconcileExports` takes two pinned UTF-8 JSON row arrays as `{ bytes, sha256 }`. Capture each hash at the time of the fixture export and compare it with the bytes held for review. Rows carry the same normalized opaque `id` convention and the fields `inScope`, `effectiveDay`, and `value`. Over the union of IDs, assign one disposition in this order: scope (either present row explicitly out of scope), missing (one side absent), unexplained (unequal values), timing (equal values, unequal effective days), matched (otherwise). A timing flag records a date difference, not evidence that timing caused a value difference. The receipt includes each ID's presence and independent input and union totals; duplicate IDs or invalid pins prevent a receipt.

For the on-time aggregate, see [the snapshot reconciliation rule](#snapshot-reconciliation). Keep the independently pinned expected IDs and cutoff, observations, and cohort membership/window records in this combined fixture. The discrepancy ledger itself is not an observation or a coverage attestation.

### Shared acceptance fixture

From the checkout root, run `node --test test/research-data-quality-audit/pulse-clock-imaging-and-export-reconciliation.test.mjs`. The fixture covers the four units of `F-4683e6c0d3f66daa` together; it uses toy impulses, scan metadata, and export rows. Replay is pending. This is a checkout-only fixture. See [pulse clock](#pulse-clock), [imaging metadata](#imaging-metadata), [pinned export discrepancies](#pinned-export-discrepancies), and [on-time aggregation](#snapshot-reconciliation).

<a id="saved-snapshot-claim-gates"></a>

## Saved snapshot comparability

Use the existing [capture-lineage checks](../research-dataset-collection/references.md#forecast-and-observation-lineage) as a reference for reconciling a paginated saved capture against its own receipt; the toy comparison does not call that checker. `auditSnapshots(snapshots, claims)` adds a comparison and claim gate for simplified toy extracts. Each independently described snapshot carries `id`, `source`, `site`, planned `periods` and `expectedPages`, present `pages`, and comparable `metric`, `currency`, `grain`, `sample`, `window`, and `scope` declarations. Use one row per snapshot/page ID. Report missing pages separately from periods with no usable fields. Preserve source/site series and gaps; never fill a failed period or combine a site total with an item observation. Report all incompatible fields, including differing sites, rolling versus calendar week, and mismatched population scope.

Each field records `id`, `kind`, `value`, `observationDate` and `collectionDate`. Keep observed zero, modeled estimates (both dates), assumptions and failed/null values distinct. For the fixture only, a factual claim with `{ id, snapshot, field, value }` must match an observed field in the named snapshot; a modeled estimate may be described as such, not asserted as observed. Withhold an unsupported brief and block a combined report if coverage or comparability fails. These checks do not establish that a real source is complete or a claim is true.

<a id="study-chunk-and-export-compatibility"></a>

## Audit compatibility before combining records

From the checkout root, replay the fictional worklists:

```sh
node --test test/research-data-quality-audit/chunked-array-and-declared-compatibility.test.mjs
```

Use [`scripts/check-toy-chunked-array.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-quality-audit/scripts/check-toy-chunked-array.mjs) for chunked arrays and [`scripts/check-declared-compatibility-and-lineage.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-data-quality-audit/scripts/check-declared-compatibility-and-lineage.mjs) for compatibility, curation and crosswalk checks. The helpers take normalized local JavaScript records; they do not load external datasets or services. Continue to use the standard quality probe for shape and missingness and the join-grain check for cardinality. Neither establishes the compatibility decisions below.

### Bind batches and results to a comparison plan

`compatibilityReceipt(plan, manifests, rows)` compares fictional workshop-seat summaries to a plan. Before collecting results, pin the reference build, interval convention, expected batch IDs, definition, scope, and a `Map` from each adjustment family to its declared endpoint IDs. A manifest gives its batch ID, build, interval convention, and sample IDs. A row gives its build, interval convention, definition, scope, family, endpoint, units, status and (when reported) value.

Report shared sample IDs and missing, repeated, unexpected or incompatible batches separately. Do not combine incompatible reference builds or interval conventions. Keep result metadata on excluded rows; a suppressed or low-coverage count stays null, distinct from reported zero. The family receipt accounts for each declared endpoint even when its only row is excluded. This checks membership, not statistical adjustment. A compatible manifest does not establish a complete read or round trip; this helper never emits pooled counts or effects. Conflicting fictional definitions and scopes remain distinguishable. Domain-specific tissue alias resolution and ancestry harmonization remain open; the workshop fixture does not supply that evidence.

#### Declared study label adapters

Use the comparison plan above without selecting an alias or collapsing distinct definitions. One original fixture preserves conflicting definitions and scopes and blocks pooling without a verified match. The other excludes ambiguous two-target aliases and wrong builds while retaining units. The separate shared fixture reports wrong builds, reused item IDs and missing batches, preserving units, adjustment family and suppression status. Neither original result is replaced by the shared check.

#### Study roster intersection

`cohortReceipt`: Match study keys before comparing opaque sample IDs. Drop incompatible lists even when IDs collide; recompute the distinct intersection of compatible lists with the profile's eligible roster. If no list is compatible, the denominator is unassessed, not an observed zero.

### Verify only the chunks a slice requires

`writeToyArray(layout, values)` materializes a three-dimensional array of classroom scheduling times as JSON-encoded chunks in a `Map`, with a separate layout snapshot and per-chunk digests. The layout records full shape, chunk shape, ordered named axes and their coordinate vectors, units, codec and fill value. The digest manifest must be held independently of the data under review; regenerating it from suspect chunks defeats the check.

`readToySlice(manifest, observedLayout, read, start, stop)` compares declared layout before reading, then fetches only chunks intersecting the half-open slice. It returns row-major values with the corresponding named coordinates and value units. A missing or digest-mismatched required chunk stops the read; a same-shape axis swap is not permitted. `auditToyInventory(manifest, observedLayout, read)` is a separate full inventory operation: a stored, digest-verified chunk containing only fill is not a missing chunk. These tests use a local toy encoding, not a native compressed array store or any performance measurement.

### Reconcile reviewed IDs with an export

`auditCuration(acquired, reviewed, exported, maxDrift)` checks fictional classroom simulator records keyed by original unit ID with a channel label. Review rows have an explicit keep or exclude decision plus a precomputed drift measure. The drift threshold flags review attention; export acceptance concerns lineage, not signal quality. Compare kept IDs and channels, not just totals: a replacement ID at the same count, a swapped channel or an excluded ID that reappears invalidates the lineage receipt. This fixture checks records and synthetic numeric signals only; it does not acquire or sort recordings or validate a domain method.

#### Disposition-aware export reload

`auditRecordingExport(recording, reloaded, maxDrift)`

**Supply:** A classroom simulator’s untouched sorter record (`id`, `sortRevision`, and `units` with `id`, `channel`, `drift`, `disposition`). Reload an export with `recordingId`, `sortRevision`, accepted `units` (`id`, `channel`), and the complete `dispositions` ledger (`id`, `disposition`).

**Read the receipt:** Keep the raw units separate from review. Move a would-be kept unit over the absolute drift threshold to `uncertain`; preserve existing holds and exclusions. Apply the reviewed-ID and channel gate above to the accepted set, and reconcile the complete disposition ledger separately by ID. This checks a toy export, not native recording or sorting behavior.

Binding the untouched sorter revision to the reload does not establish signal quality.

### Keep crosswalk labels and locators traceable

`auditCrosswalk(labelToId, featureToId, rows)` uses two explicit maps and retains each original fictional dialect label, feature and corpus locator alongside its mapped IDs. Leave an unmatched mapping unresolved rather than guessing. Distinct stable dialect IDs or unmatched features block unqualified pooling. A positive local alignment flag is a prerequisite only, not a statistical justification for pooling.

<a id="toy-extract-contract"></a>

## Check a toy extract without printing rows

`checkToyContract(rows)` checks the independent `TOY-EXTRACT-v1` contract on a bounded, in-memory fictional extract. Each record requires `observedAt`, safe integer `quantity`, and `kind` (`tile` or `block`). The pinned reference time is `2040-04-10T12:00:00.000Z`; canonical UTC timestamps outside the inclusive interval from 24 hours before that time through that time are flagged as `FRESHNESS_STALE` or `FRESHNESS_FUTURE`. Schema findings are independent of freshness on otherwise valid timestamps: a stale timestamp and an invalid quantity on the same row both count. Use `ROW_TYPE` for a malformed row, `REQUIRED_*` for missing, null, or blank required fields, `TYPE_*` for incorrect types, `FORMAT_OBSERVEDAT` for a noncanonical timestamp string, and `CATEGORY_KIND` for a disallowed kind. The result contains rule counts, not row values or identifiers. Any violation fails this toy contract gate and blocks inference. An unprovided extract is `unknown`; a supplied empty extract is `absent`. Both block inference without a violation count. Only a checked, nonempty extract with no violations has a verified count of zero.

A passing cleaning replay cannot clear these findings. This fixture neither exports records nor certifies a real dataset for inference.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Audit toy captures and matrices before comparison](#capture-catalog-and-matrix-audits)
- [Synthetic checks for grids, units, and coverage tracks](#grid-unit-and-coverage-checks)
- [Cleaning decision replays: tray counts and frozen MAD](#cleaning-decision-replays)
- [Synthetic data integrity replays](#archive-recording-mask-and-snapshot-replays)
- [Local denominator and schema audit](#denominator-schema-and-score-audit)
- [Local data-integrity fixture checks](#workbook-image-and-jsonl-integrity)
- [Check a toy extract without printing rows](#check-a-toy-extract-without-printing-rows)
- [Audit alignment and eligibility on fictional records](#alignment-and-eligibility-audit)
- [Audit dataset compatibility and fidelity](#dataset-compatibility-and-fidelity-audit)
- [Audit compatibility before combining records](#study-chunk-and-export-compatibility)
- [Audit held records before handoff: checkout replay and method index](#data-quality-handoff-replay-index)
- [Audit fictional measurement and reconciliation records](#measurement-and-reconciliation-audit)
- [Toy audit receipts: pulse clock, imaging metadata, and snapshots](#pulse-clock-imaging-and-export-reconciliation)
- [Local checks for comparability and lineage](#format-batch-and-occurrence-lineage)
- [Held metadata audit replay](#field-card-index-and-versioned-export-replays)
- [Toy offset and track compatibility receipt](#indexed-track-compatibility-replay)
- [Held metadata audit 4](#metadata-adapter-replays)

### Shared methods

- **Archive, region and timing:** [typed field-loss and tree reconciliation](#archival-record-conversion), [JSONL conversion](#fictional-archival-conversion), [shape masks](#shape-mask-measurements), [clock and spectral controls](#timestamp-and-spectral-controls), [snapshot aggregation](#snapshot-reconciliation).
- **Grid, offsets and coverage:** [direct grid compatibility](#grid-compatibility), [reference and denominator](#reference-and-denominator-lineage), [interval convention and primitive](#half-open-interval-primitive), [decoded offset snapshot comparison](#decoded-offset-snapshot-comparison).
- **Comparability and lineage:** [stage denominators](#observation-and-schema-checks), [observed horizon retention](#observed-horizon-retention), [fully observed versioned retention](#fully-observed-versioned-retention), [score alignment](#versioned-score-alignment), [study-label adapters](#declared-study-label-adapters), [credited intake](#credited-occurrence-intake), [export reload](#disposition-aware-export-reload).
- **Matrices:** [ordered layer fidelity](#ordered-matrix-layer-fidelity) and [read-only diagnostics](#read-only-toy-matrix-checks) check different properties.

<a id="workbook-image-and-jsonl-integrity"></a>

## Local data-integrity fixture checks

Run from the repository checkout root with Node.js 22 or later:

```sh
node --test test/research-data-quality-audit/scripts/check-toy-asset-format-handoff.test.mjs
```

The test file is a checkout fixture, not an installed package entry point. The helper in `scripts/check-toy-asset-format-handoff.mjs` exports in-memory checks for the fictional fixtures below. It does not open paths, launch programs or call external services. A passing test can mean a seeded defect was detected; it does not mean the fixture data passed inspection.

### Workbook copy and audit

`copyToyWorkbook(xml)` parses and serializes a canonical, text-only subset of Excel 2003 SpreadsheetML (XML, not `.xlsx`). The fixtures use `Stock` and `Totals` sheets, positional cells and a named `whole` number format of `0`. The copy retains formula text, cached numeric data, and the supported style assignment and definition. The helper rejects envelopes outside the subset and limits input to 8,192 characters, four sheets, eight rows per sheet, and eight cells per row.

`auditToyWorkbook(xml)` independently computes only an absolute cross-sheet R1C1 reference to a numeric literal plus a single digit. For example, `=Stock!R1C1+3` with source value 5 has expected value 8; a cache of 6 is stale at `Totals!R1C1`. A missing sheet or cell, or literal `=#REF!`, is a broken reference. A present but blank dependency is missing input. An absent cache is not zero; `-3 + 3` can verify a cached zero. Unsupported formulas have no computed value. This is neither a general spreadsheet engine nor evidence of recalculation or rendering in Excel or another native application; the helper does not repair caches.

### Tiny image preflight

`preflightToyImages(rows)` takes up to 64 entries with a fictional `id`, `train` or `test` split, a nonnegative integer `classId`, and image bytes in a `Buffer`. It checks a canonical P5 PGM header (dimensions 1–8, maximum 255) and the exact payload size. Other image formats and noncanonical PGM variants are outside scope. It hashes successfully decoded bytes and reports identical digests spanning train and test, independently of image corruption and manifest class-ID coverage. Class coverage compares declared labels and is unknown if a split is absent. A verified receipt with no blockers is different from an unknown receipt with none. There is no training or provider validation.

### Fictional archival conversion

`convertToyArchive(text)` reads up to 64 canonical JSON lines (16,384 characters total), each written with `JSON.stringify` and using short ASCII tokens for `id`, `title`, and flat `metadata` keys and values. It records malformed line numbers and all occurrences of repeated IDs among well-formed records, excluding those rows from export. It writes and reopens a JSON array of `{id, title}` rows in memory, reconciles the ordered IDs, and lists every dropped metadata field by surviving ID. A reconciled subset does not erase a failed input receipt, and metadata on rejected rows is not a conversion loss. These are invented catalog entries, not domain data or a native format conversion.
