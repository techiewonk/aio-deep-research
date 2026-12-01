# Toy offset and track compatibility receipt

From the checkout root:

```sh
node --test test/research-data-quality-audit/scripts/check-indexed-track-compatibility.test.mjs
```

This replay uses compact JSON held in memory as a toy file, a separate toy offset index, fictional assembly/axis labels, and already-assigned numbers. It does not read external data. The script reuses the owner's `auditIndexedSpans` check for reference, digest and interval validation.


- **Track compatibility:** Refuse a direct comparison when reference, axis, length, or normalization labels differ. Matching labels permit this toy comparison; they do not authenticate the metadata. Coverage reports `observed` with the actual value (including `0`), `absent` with `null`, or `held` with `null` when overlapping rows were excluded.
- **Descriptive plot:** Hold both rows in each overlap pair. For the overlap fixture, only `gamma` is accepted: `....###.` marks its occupied offsets `[4,7)` on an eight-slot axis (`#` occupied, `.` outside the row); its supplied value is `2`. The plot contains no marks or values from held rows.

The suite separates five original assertions from two consolidated cases, one of which is shared by the four units with identical consolidated criteria. It establishes only toy metadata behavior. Native-format indexing and tool/provider compatibility, authoritative reference identity, and domain interpretation or workflows remain unverified and are not inferred from this replay.

## Original record pin and indexed spans

`auditIndexedSpans` checks the index reference and exact original compact JSON (`JSON.stringify`, UTF-8) before normalizing using the [half-open interval primitive](#half-open-interval-primitive). Check the declared axis bound; an end at the bound is valid. A changed span invalidates the saved index even if its reference label is unchanged. Reconcile the saved offset entries, and compare hit IDs and counts from a matching index against a direct scan. Retain original row and query coordinates. The temporary canonical digest only serves the in-memory call; it is not independent evidence. Report unordered overlapping hit pairs after clipping separately from union coverage.

## Declared offset and index adapter

For the declaration fixture, `compareToyTracks` compares the two declared offset pairs and preserves both original conventions and pairs. Refuse a missing coordinate declaration rather than inferring one. Convert a declared one-based closed pair `[start, end]` to zero-based `[start - 1, end)` before comparing. Converted equal intervals agree; touching endpoints do not overlap. Hold comparison on incompatible assembly, reference, or manifest/index declarations even when pairs agree. This comparison is separate from the digest-bound union-coverage primitive below and does not verify any serialized or native index. Keep the release-pinned figure and strand-specific feature-order and coordinate checks open.

## Half-open interval primitive

`intervalReceipt` checks the index, query and row reference labels and the digest of the supplied source serialization (`JSON.stringify`, UTF-8) before checking endpoints. Zero-based `[start,end)` excludes its end. Convert one-based inclusive `[first,last]` to `[first-1,last)` before comparison. Clip to the query, then compute union coverage so overlapping offsets count once. Touching endpoints do not overlap; a span beginning at the query end contributes nothing. This is a toy binding, not a test of an external index format.
