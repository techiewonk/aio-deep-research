# Audit dataset compatibility and fidelity

A valid schema, plausible preview, or matching row count does not establish compatibility or fidelity. Freeze the input revisions and check assumptions separately from observed results. Stop the affected output on a failed control; keep it open if a required check is unassessed.

## Run the fictional cases

From the repository root, use `node --test test/research-data-quality-audit/scripts/check-toy-threshold-rules.test.mjs`. An installed skill may not include the repository tests. The [checker module](../scripts/check-dataset-compatibility-and-fidelity-audit.mjs) exports the functions below and operates on small, in-memory teaching records. These replays do not verify a live dataset, external action, or scientific claim. They are not general-purpose file readers or converters.

## Establish compatibility before combining inputs

- **Raster alignment (`rasterReceipt`):** Use the [grid metadata check](grid-unit-and-coverage-checks.md#grid-compatibility) for direct overlay; see [raster selection and sampled controls](grid-unit-and-coverage-checks.md#raster-selection-and-sampled-controls) for the separate selection and sampled-value fixture.
- **Spatial adjacency (`adjacencyReceipt`):** [Spatial adjacency controls](grid-unit-and-coverage-checks.md#spatial-adjacency-controls) preserve the asymmetric axis-swap fixture.
- **Cohort denominator (`cohortReceipt`):** [Study roster intersection](study-chunk-and-export-compatibility.md#study-roster-intersection) uses a compatible study roster, not the results manifest.
- **Indexed intervals (`intervalReceipt`):** [Half-open interval primitive](indexed-track-compatibility-replay.md#half-open-interval-primitive). The compact source serialization used here is the primitive’s input pin, not the separate original-record adapter.

## Verify the features a round trip must preserve

- **Archived trees (`treeReceipt`):** See [archived tree lineage](#archived-tree-lineage).
- **Event conversion (`eventReceipt`):** See [event conversion](#event-conversion).
- **Cell conversion (`cellReceipt`):** See [cell conversion](#cell-conversion).
- **Directed graph (`graphReceipt`)**: Preserve standalone node records, the declared parallel edges (by edge ID), directed endpoints, weights, and node labels. Compare weakly connected component membership as well as the records: a reversed edge can leave components unchanged. The fixture uses a named-record graph and a tuple encoding, not a package-specific interchange format.

### Archived tree lineage

`treeReceipt` checks round-trip fidelity. Compare exact, unique tip sets before comparing nontrivial unrooted splits. Canonicalize each split so swapping children or exchanging complementary sides is harmless. A changed split is not equivalent; differing tips are incomparable. Fixture syntax is a small Newick subset for unlabeled internal nodes, without branch lengths or annotations; no biological interpretation is involved.

For archive provenance, supply the tree revision, alignment revision and tip IDs, original input revision, inference record ID, and independently recorded previous root. `auditTreeArchive` checks the tip sets and declared root and retains support labels on the original undirected edges. It does not estimate support, reroot the archive, or make directional claims. Root and support-label provenance are not established by split equality.

### Event conversion

`eventReceipt`: Report schema, clock, and round-trip findings separately. Pin the offset, tolerance, and an independent before/after clock control. Compare events by ID only after schema and clock checks pass; missing, extra, or displaced events fail the round trip. This tests a fictional room counter, not an acquisition format or system.

### Cell conversion

`cellReceipt`: Round-trip an invented unit cell between named site records and tagged site tuples. Compare fractional positions and partial occupancies, and identify any unsupported field by site. Missing data are not rounded, defaulted, or treated as preserved. No real material or file format is modeled.

## Keep evidence and decisions distinct

- **Revision admission (`revisionReceipts`):** See [revision admission](#revision-admission).
- **Observation triage (`observationReceipt`):** See [observation triage](#observation-triage).
- **Curation (`curationReceipt`):** See [curation](#curation).
- **Rule ledger (`ruleReceipt`):** See [rule ledger](#rule-ledger).

### Revision admission

`revisionReceipts`: Generate a variable codebook from declared fields, types, units and missing sentinels. Bind it and the validation receipt to the identical UTF-8 CSV digest and dictionary revision. Report unit defects separately from declared missingness. Record schema and freshness independently at a frozen evaluation time and age budget; an invalid column does not erase a stale-revision finding. Do not infer a missing timestamp. The checker only accepts the fixture's simple unquoted CSV dialect.

### Observation triage

`observationReceipt`: Keep exact normalized text repetition and day-level bursts separate, report their overlap by opaque ID, and separate declared boilerplate from copy flags. Mark missing or invalid dates unassessed. Retain an override with its rationale without deleting the observations. Neither signal establishes intent or authenticity.

### Curation

`curationReceipt`: Quarantine planted unresolved identifier tokens before grouping exact and near copies. Record duplicate families on their original split assignments before retaining one representative per family. Reconcile quarantine, retained and duplicate IDs against the input; do not echo document text. Token overlap is a teaching rule, not a semantic duplicate or privacy guarantee.

### Rule ledger

`ruleReceipt`: Use a versioned set of classroom score rules with explicit inclusive or exclusive thresholds. Report independent property and interference rule outcomes as `triggered`, `not-triggered`, or `indeterminate`; missing data are not negative evidence. The cards are invented numbers, not compound assessments or evidence for any scientific ruleset.

## Limits

Structure-specific compound notation equivalence and scaffold grouping remain open. Opaque aliases or generic split keys would not verify that identity or scaffold evidence.
