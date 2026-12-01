# Offline metadata integrity replay

From the checkout root, run:

```sh
node --test test/research-data-preparation/scripts/check-metadata-round-trip-and-revision-lineage.test.mjs
```

The tests exercise original and consolidated checks separately. All labels, arrays, offsets, and accession-like identifiers are fictional. The checker works only on fixture objects and in-memory JSON. Nothing is looked up, inferred about real records, or written back to a source.

| Case | What to check |
| --- | --- |
| `S-f357fb09daabcbb4` | [Translation and occupancy](toy-periodic-grid-fidelity.md#translation-and-occupancy). This is not a native materials-format or general symmetry check. |
| `S-6bc0004774f376d6` | [Half-open interval round trip](metadata-round-trip-and-revision-lineage.md#half-open-interval-round-trip). Native interval storage and round trips are not verified. |
| `S-2fe80c6e01ec63db` | [Ordered annotation IDs](sample-matrix-lineage.md#ordered-annotation-ids). No native matrix workflow or independent inference is verified. |
| `S-2896c76f7c20d30e` | [Ordered JSON tree round trip](metadata-round-trip-and-revision-lineage.md#ordered-json-tree-round-trip). Native tree formats are not verified. |
| `S-8ca434d384237150` | [Revision conflicts](evidence-revision-feature-and-cohort-ledger.md#revision-conflicts). No provider lookup, release authority, or actual assembly resolution is verified. |

## Half-open interval round trip

The recorded convention is zero-based, half-open (`start <= offset < end`). Compare the reread export with the source offsets and tags. The last inside record matches; the first outside record does not. Report a missing tag without copying it into the export. Native interval storage and round trips are not verified.

This convention is separate from the one-based inclusive alias fixture.

## Ordered JSON tree round trip

Bind the ordered JSON tree check to both revision labels and exact SHA-256 digests. Reject a duplicate leaf label; report a dropped branch length without treating it as zero. Native tree formats are not verified.
