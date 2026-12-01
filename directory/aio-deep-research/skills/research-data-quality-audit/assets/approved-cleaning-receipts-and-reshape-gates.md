# Review cleaning decisions on a copy

Record the expected effect of each operation before applying it. At each step compare the candidate to the last accepted snapshot by stable row ID, then verify the output grain of any reshape. If a required check fails, keep the receipt but withhold the candidate from handoff. Do not use this synthetic example to set real count limits, approve a correction, or choose an imputation policy.

## Freeze the toy table and rules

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

## Worked receipts

**Overlapping rules and first failure.** Assume label spaces and case are formatting only; approve `a.label: " Plain " → "plain"`. Reconcile 6 rows before and after, zero deletions or additions, one changed ID (`a`). Separately approve `a.am: 12 → 10` based on the reviewed tally. In the failure case the correction changes `a.am` as intended but also deletes `d`: 6 before, 5 after, 5 retained, 1 deleted, zero additions, 1 changed ID among retained rows. Block at that step; do not apply subsequent rules or reshape. Do not add the two rules’ affected-ID counts and report that as two distinct IDs.

**Only the authorized correction.** Start again from raw and approve only `a.am: 12 → 10`. Compare all rows and fields: the successful copy differs in just that cell. In particular, keep `d` blank, `e` at zero and `f` explicitly null. A second cell correction or deletion blocks export. For a clean reshape, require one long row per declared tray and period, including blank readings: six trays × two periods = 12. A repeated `red` source key produces two rows each for `red/am` and `red/pm`, and 14 rows overall; block export even if the cleaning step itself passed. Check key multiplicities, not just totals.

**Approved missing-value treatment before a failed reshape.** In a separate run, add a physical row `g` with the same fields as `a` except for its ID; the grain still declares one row per tray and period. Approve `d.am: "" → 8` only, using its afternoon count as the proxy in this toy scenario. Keep the row ledger: `a 12→12`, `b 99→99`, `c -1→-1`, `d ""→8`, `e 0→0`, `f null→null`, `g 12→12`. The fill reconciles 7 rows to 7 with no deletions or additions. The reshape produces 14 rather than 12, with both red periods duplicated. Retain the successful fill receipt for review, but withhold the failed long table.

**Separate anomaly dispositions and compare estimates.** Report `b=99` as rare-valid and retain it; report `c=-1` as impossible and leave it unresolved until a decision is reviewed. In this case `d` is left missing because no morning reading or fill was approved. A reviewed recount of 5 authorizes `c.am: -1 → 5` on a copy only. The row count remains 6; the sole cell difference is the approved correction, and the raw snapshot is unchanged. For a descriptive sensitivity check, the mean of applicable numeric morning values is `110/3` before and `116/3` after, with `n=3` in both. The before value deliberately includes the impossible input to quantify the correction’s effect; it is not an inference-ready estimate.

## Replay scope

From the source checkout, run `node --test test/research-data-quality-audit/approved-cleaning-receipts-and-reshape-gates.test.mjs`. The replay is in memory and uses only Node built-ins. It checks the toy receipts and handoff decisions, not production data, real approvals, or a general-purpose data-cleaning engine.
