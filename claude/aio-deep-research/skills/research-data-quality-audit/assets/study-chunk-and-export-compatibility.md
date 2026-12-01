# Audit compatibility before combining records

From the checkout root, replay the fictional worklists:

```sh
node --test test/research-data-quality-audit/chunked-array-and-declared-compatibility.test.mjs
```

Use [`scripts/check-toy-chunked-array.mjs`](../scripts/check-toy-chunked-array.mjs) for chunked arrays and [`scripts/check-declared-compatibility-and-lineage.mjs`](../scripts/check-declared-compatibility-and-lineage.mjs) for compatibility, curation and crosswalk checks. The helpers take normalized local JavaScript records; they do not load external datasets or services. Continue to use the standard quality probe for shape and missingness and the join-grain check for cardinality. Neither establishes the compatibility decisions below.

## Bind batches and results to a comparison plan

`compatibilityReceipt(plan, manifests, rows)` compares fictional workshop-seat summaries to a plan. Before collecting results, pin the reference build, interval convention, expected batch IDs, definition, scope, and a `Map` from each adjustment family to its declared endpoint IDs. A manifest gives its batch ID, build, interval convention, and sample IDs. A row gives its build, interval convention, definition, scope, family, endpoint, units, status and (when reported) value.

Report shared sample IDs and missing, repeated, unexpected or incompatible batches separately. Do not combine incompatible reference builds or interval conventions. Keep result metadata on excluded rows; a suppressed or low-coverage count stays null, distinct from reported zero. The family receipt accounts for each declared endpoint even when its only row is excluded. This checks membership, not statistical adjustment. A compatible manifest does not establish a complete read or round trip; this helper never emits pooled counts or effects. Conflicting fictional definitions and scopes remain distinguishable. Domain-specific tissue alias resolution and ancestry harmonization remain open; the workshop fixture does not supply that evidence.

### Declared study label adapters

Use the comparison plan above without selecting an alias or collapsing distinct definitions. One original fixture preserves conflicting definitions and scopes and blocks pooling without a verified match. The other excludes ambiguous two-target aliases and wrong builds while retaining units. The separate shared fixture reports wrong builds, reused item IDs and missing batches, preserving units, adjustment family and suppression status. Neither original result is replaced by the shared check.

### Study roster intersection

`cohortReceipt`: Match study keys before comparing opaque sample IDs. Drop incompatible lists even when IDs collide; recompute the distinct intersection of compatible lists with the profile's eligible roster. If no list is compatible, the denominator is unassessed, not an observed zero.

## Verify only the chunks a slice requires

`writeToyArray(layout, values)` materializes a three-dimensional array of classroom scheduling times as JSON-encoded chunks in a `Map`, with a separate layout snapshot and per-chunk digests. The layout records full shape, chunk shape, ordered named axes and their coordinate vectors, units, codec and fill value. The digest manifest must be held independently of the data under review; regenerating it from suspect chunks defeats the check.

`readToySlice(manifest, observedLayout, read, start, stop)` compares declared layout before reading, then fetches only chunks intersecting the half-open slice. It returns row-major values with the corresponding named coordinates and value units. A missing or digest-mismatched required chunk stops the read; a same-shape axis swap is not permitted. `auditToyInventory(manifest, observedLayout, read)` is a separate full inventory operation: a stored, digest-verified chunk containing only fill is not a missing chunk. These tests use a local toy encoding, not a native compressed array store or any performance measurement.

## Reconcile reviewed IDs with an export

`auditCuration(acquired, reviewed, exported, maxDrift)` checks fictional classroom simulator records keyed by original unit ID with a channel label. Review rows have an explicit keep or exclude decision plus a precomputed drift measure. The drift threshold flags review attention; export acceptance concerns lineage, not signal quality. Compare kept IDs and channels, not just totals: a replacement ID at the same count, a swapped channel or an excluded ID that reappears invalidates the lineage receipt. This fixture checks records and synthetic numeric signals only; it does not acquire or sort recordings or validate a domain method.

### Disposition-aware export reload

`auditRecordingExport(recording, reloaded, maxDrift)`

**Supply:** A classroom simulator’s untouched sorter record (`id`, `sortRevision`, and `units` with `id`, `channel`, `drift`, `disposition`). Reload an export with `recordingId`, `sortRevision`, accepted `units` (`id`, `channel`), and the complete `dispositions` ledger (`id`, `disposition`).

**Read the receipt:** Keep the raw units separate from review. Move a would-be kept unit over the absolute drift threshold to `uncertain`; preserve existing holds and exclusions. Apply the reviewed-ID and channel gate above to the accepted set, and reconcile the complete disposition ledger separately by ID. This checks a toy export, not native recording or sorting behavior.

Binding the untouched sorter revision to the reload does not establish signal quality.

## Keep crosswalk labels and locators traceable

`auditCrosswalk(labelToId, featureToId, rows)` uses two explicit maps and retains each original fictional dialect label, feature and corpus locator alongside its mapped IDs. Leave an unmatched mapping unresolved rather than guessing. Distinct stable dialect IDs or unmatched features block unqualified pooling. A positive local alignment flag is a prerequisite only, not a statistical justification for pooling.
