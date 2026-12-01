# Replay a bounded dataset review

Use this read-only check to count blanks and flag numeric readings outside a review interval declared before inspecting the table. This is a detection step: a flagged reading may be valid, and no record is removed or changed. The output cannot establish a cause or determine whether the data are suitable for analysis.

## Replay the synthetic example

From the source checkout, run `node --test test/research-data-quality-audit/scripts/check-dataset-review-bounds.test.mjs`. The test supplies the original synthetic table, its predeclared bound, and two separately retained exact-byte SHA-256 pins. The expected output for that replay is:

```json
{"schemaVersion":1,"counts":{"rows":8,"blank":2,"null":1,"absent":1,"numeric":4,"outsideReviewBound":1},"reviewRequired":true}
```

The two blanks are empty or whitespace-only strings. One explicit null and one absent field are counted separately. All four numeric readings count toward `numeric`, including the one flagged reading. The report does not show which row was flagged, any reading, or either endpoint.

## Run on a permitted local table

Before inspecting the readings, record the unit, reason for the review interval, inclusive endpoints, and maximum row count. Keep the bound file's SHA-256 in a trusted record separate from the input file. Obtain the table's SHA-256 from a separately retained receipt for the approved snapshot. Do not regenerate either expected digest from the files about to be replayed. The script checks exact bytes, including whitespace and line endings; it cannot attest to who retained the pins or when the bound was set.

```text
node skills/research-data-quality-audit/scripts/check-dataset-review-bounds.mjs BOUND_FILE TABLE_FILE BOUND_SHA256 TABLE_SHA256
```

- The bound file is a JSON object with exactly four keys: `schemaVersion` (must be `1`), `maxRows` (integer from 1 to 128), `lowerInclusive`, and `upperInclusive`. Both endpoints must be finite JSON numbers and the lower endpoint must be strictly less than the upper one.
- The table is a JSON array of row objects with one optional key, `reading`. A present reading must be a finite JSON number, an empty or whitespace-only string, or `null`. A numeric string is invalid. Comparisons use JavaScript's double-precision numbers; use a different check if rounding near an endpoint could change a decision.
- Use stable local regular files. Both inputs must be UTF-8 JSON without a byte-order mark. The bound file is capped at 1 KiB and the table at 16 KiB. Reads request no more than the cap plus one byte per file, and JSON nesting may not exceed eight levels. Duplicate keys, including keys that match after decoding escapes, are rejected. A failed check exits nonzero and emits no partial profile.

## Review what the flag means

Check units, coding rules, and source lineage with the data owner before deciding whether a flagged reading is plausible or needs correction. Review blanks, nulls, and absent fields against the collection protocol and planned analysis denominators. `reviewRequired: false` only means no numeric reading crossed the declared endpoints; it does not validate units, missingness, lineage, or study design. Check disclosure rules before sharing even aggregate counts from small or sensitive datasets.
