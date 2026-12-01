# Synthetic data integrity replays

From the repository root in a development checkout, run:

```sh
node --test test/research-data-quality-audit/scripts/check-pinned-membership-windows.test.mjs
```

The tests exercise the original and consolidated checks separately for frozen bundle `B-108b482e884eb20a`, fragments `F-2f60ded3c270b62f` and `F-a0a63f61d9bdd086`. The local helper takes bounded, fictional metadata records in memory. It does not call services, read scientific formats, inspect pixels, or establish operating permissions. A SHA-256 match binds the exact UTF-8 JSON fixture to the supplied pin; it does not establish who approved the pin or whether a declaration is true outside the fixture.

## Archival record conversion

`auditArchive(rows, destination, tree)` projects accepted records to the declared destination types and fields. It preserves text IDs, including leading zeros. Duplicate candidates and malformed rows go to the issue list, not into the conversion. For otherwise valid rows, the loss list names each dropped field by ID, including every field of a type that cannot be represented. The optional nested tree lists tip IDs; compare its missing, unexpected, and duplicate tips to the converted ID set. An omitted tree is unknown, not verified.

The [fictional JSONL archival conversion](workbook-image-and-jsonl-integrity.md#fictional-archival-conversion) is a separate adapter: it reconciles surviving ordered IDs after a reload, not the optional tree or typed-field projection above.

## Recording metadata

`auditRecordings(recordings, sidecars, events, derivatives)` resolves the toy task, subject-task, and subject-task-run keys from least to most specific. Each field retains its source key. The synthetic event window is `0 <= onset` and `onset + duration <= recording duration`, with nonnegative duration; the derivative label must equal the declared parent recording ID. Defects carry the parent recording ID and row ID. An absent metadata field is not a zero default. This is not a full BIDS validator.

## Region and frame lineage

`auditTiles(pinnedGrid, tiles)` checks rectangles against a rectangular metadata grid, scales accepted rectangles to level zero, and retains magnification and the grid fixture digest. It flags an out-of-bounds rectangle without clipping. A background-only flag comes from the declared block labels; blur is a separate declared flag and is unknown when omitted. Neither is a diagnosis or a measured pixel property.

`auditSpots(pinnedTransform, spots, frame)` checks a positive integer scale and translation against three noncollinear pinned control locations. A reflected fixture fails the control check before any matches are released. After the check, spot IDs are joined exactly; missing IDs are reported separately from coordinate mismatches. This does not estimate a transform or establish registration outside the toy frame.

### Shape mask measurements

Pin the SHA-256 of the exact UTF-8 annotation raster (including line separators). `auditMaskMeasurements` checks one letter per expected shape against supplied mask pixels at zero-based `[x,y]` positions. Withhold measurements with no mask, a merged or incomplete region, competing mask ownership, or inconsistent area. Each retained area carries the image digest and its exact overlay pixels. Object boundaries come from the fictional annotation, not automated segmentation.

## Snapshot reconciliation

`auditSnapshots(pinnedExpected, pinnedObserved, pinnedScope)` joins exact IDs and reports on-time, timing (observed after cutoff), closed-no-match (explicit toy disposition), unresolved (expected but absent), and unexpected. The fixture cutoff is inclusive. Aggregate only when each expected ID is assigned to exactly one cohort, every cohort is finalized in the fixture, and every disposition is resolved. Add numerators and denominators, not percentages: `1/2 + 9/10` gives `10/12` with residual `2`. Overlap fails the check; an unfinished window or unresolved absence prevents verification. Both suppress the total (`null`), which differs from a verified residual of `0` after complete accounting.
