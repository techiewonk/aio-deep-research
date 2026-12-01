# Held metadata audit 4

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

## Methods for the fixture rows

- Offset grid: [Declared bin grid comparison](grid-unit-and-coverage-checks.md#declared-bin-grid-comparison).
- Both study-label rows: [Declared study label adapters](study-chunk-and-export-compatibility.md#declared-study-label-adapters).
- Matrix: [Frozen matrix diagnostic adapter](capture-catalog-and-matrix-audits.md#frozen-matrix-diagnostic-adapter).
- Score: [Versioned score alignment](denominator-schema-and-score-audit.md#versioned-score-alignment).
