# Cleaning decision replays

Use these two independent synthetic recipes to check that a reviewed change affects only the intended data on a copy. Their rules, fixtures, and replay commands are separate: the tray example checks tray-period grain after a reshape; the MAD example checks only the membership and multiplicity of observed candidate IDs.

## Tray counts and reshape grain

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

## Frozen MAD and reviewed dispositions

From the repository checkout root, run `node --test test/research-data-quality-audit/scripts/check-frozen-mad-cleaning-and-extract-contract.test.mjs`. The tests call the import-only helper `scripts/check-frozen-mad-cleaning-and-extract-contract.mjs` in this skill. It works on in-memory fictional records only. It does not access a pipeline, export files, validate genuine approvals, or certify a dataset for inference. The cleaning checks are part of frozen packet `B-84b670ff4f6f8795` (fragments `F-435fdf5291acf332` and `F-70c47206e707dd39`), with separate tests for original and consolidated criteria.

### Review before changing a row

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

The same bundle includes a separate [aggregate-only toy extract contract](toy-extract-contract.md#check-a-toy-extract-without-printing-rows). A passing cleaning replay does not verify that contract.

### Cleaning decision and final report

Reuse [the Frozen MAD replay](#review-before-changing-a-row) for the input profile, correction check, and projection membership. `reportReviewedCorrection(raw, options)` takes one proposed `correction`, its exact `review`, an independent `approvedDigest`, the observed `projectedIds`, and a separate `disputed` record for the audit. The report pin is SHA-256 of the tuple `["reviewed-correction/v1", inputSha256, outputSha256, ruleId, decisions]` prepared independently from the reviewed transformation, not from the candidate or the disputed list. Hash the UTF-8 `JSON.stringify` representation, preserving its declared member and array order; this is neither a raw-file checksum nor a signature. Keep disputes visible and unapplied. Preserve the applicable blank and the inapplicable zero. Withhold the report on an unmatched review, a digest mismatch, a missing observed projection, or missing, extra, or repeated projection IDs; membership alone does not validate reshaped values. A toy accepted review is not actual authorization.
