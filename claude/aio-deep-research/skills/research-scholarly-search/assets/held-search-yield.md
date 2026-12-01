# Held search yield

Use this offline ledger to distinguish what a bounded replay retrieved from what remains unknown. The library-sign examples are fictional. This is not a live search or a test of whether the evidence is sufficient.

## Search yield ledger

- **Plan.** Give `replaySearch` a `roundCap` of one to three, the required evidence `cells`, and the held `attempts` in round order. For every branch, record its ID, source, round, exact query, kind, parent and status. Supply `reason` as the branch's stop reason. A root search has no parent. A captured root can declare a known paper's exact ID as a `sentinel`; not finding that paper is not the same as retrieving zero records.
- **Target a gap.** A follow-up names an already captured parent and a required `gap` that is still empty. Run it in a later round than its parent and change the exact query. Record forward and backward citation expansion as separate branch kinds, each with its own captured parent and stop reason. An expansion is not a substitute for the targeted follow-up.
- **Record the outcome.** Mark a disabled source `status: "blocked"` with a reason and no `records`. A captured batch has `records`, which may be empty. Each record supplies an exact `id`, a declared `lineage` or null, and an assigned evidence `cell` or null. The replay does not infer lineage or cell assignments from the text. Reconcile conflicting lineage declarations for the same exact ID before replay.
- **Count the results.** Tally new exact IDs separately from new declared lineages. A new revision may add an exact ID without adding a lineage. A completed empty capture can yield a measured zero; a round with no capture has no measured yield. A round cap ends the replay, not the evidence gap.

In the two-round example, the first branch misses the known paper. One changed query targets the comparator, and the held citation expansion logs its own parent and stop reason. A disabled source stays blocked, and the comparator is still open at the cap. In the three-round example, new exact IDs decline from 3 to 1 to 0 while the comparator remains empty. In a separate replay, three forward reports on the seed cohort add no declared lineage, and a backward lead with unknown lineage does not establish independent evidence. Neither low yield, an empty evidence cell, nor a blocked source justifies a sufficiency or complete-coverage claim.

The [two-round query lineage replay](two-round-query-lineage-replay.md#original-plan-and-captures) is a separate example: it tracks planned, probed and skipped query variants under per-round attempt limits. Its per-query counts do not replace this ledger's exact-ID yield, evidence gaps or declared lineage counts.

## Two complete zero waves

`acquisitionStopLedger({ protocol, batches })`: Before replay, declare the `scope`, `consecutiveCompleteZero: 2`, and a `rationale`. Supply ordered batches with an `id`, matching `scope`, and the full planned `branches`. Record each branch's `id`, `parentStudy` (nullable for a seed), `state` (`complete`, `partial`, or `inaccessible`), `reason` (`null` for complete), and `leads` with a canonical `study` ID and `eligibility` (`eligible`, `ineligible`, or `unresolved`). An inaccessible branch has no held leads. Count eligible IDs only on first observation. An incomplete batch resets the streak and reports `eligibleNew: null`, even when no new leads were observed. Keep unresolved coverage alongside the threshold result: a stop threshold is not proof of exhaustive discovery.

A wave with any unresolved eligibility is also incomplete, even if every branch reports complete. A positive eligible count resets the streak. First-seen eligible IDs remain recorded even in an incomplete wave, but its exact new count remains unknown. This is separate from a round cap and does not establish evidence sufficiency.

See [what the emitted fingerprints cover](held-publication-trends.md#comparable-indexed-year-pairs).
