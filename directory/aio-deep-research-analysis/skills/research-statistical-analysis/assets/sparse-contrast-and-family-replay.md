# Sparse contrast and comparison family

Run this synthetic replay from the installed `research-statistical-analysis` skill directory:

```sh
node scripts/check-sparse-contrast-and-family-replay.mjs independent assets/sparse-contrast-and-family-replay.md
node scripts/check-sparse-contrast-and-family-replay.mjs paired assets/sparse-contrast-and-family-replay.md
```

The first command returns an independent-results ledger and its projected table. The second checks the key sets and returns the matched input and method for the paired randomization workflow, not a p-value. Both commands accept only the bounded fixture format below. Neither checks an actual study or its power.

## Plan frozen before replay

- **Sparse contrast:** one binary observation per independent synthetic unit; effect is the A-minus-B event-rate difference in percentage points (pp). Use the Pearson chi-square approximation only when all four null expected counts are at least 5. If the gate fails, use a two-sided Fisher exact test, summing probabilities no larger than the observed table's (ties included). Report a standalone, conservative 95% risk-difference interval using the difference of two 97.5% Clopper–Pearson intervals (Bonferroni across arms). This replay implements only the planned sparse branch and its boundary event counts; it refuses unsupported cases.
- **Separate family:** `equal`, `moderate`, and `strong` are the full set of predeclared comparisons, in report order. They have disjoint synthetic units and use Fisher exact by plan, with Holm adjustment across all three at familywise alpha 0.05. There is no adjustment across this family and the separate sparse demonstration. The family illustrates multiplicity, not simultaneous effect intervals.
- **Paired control:** candidate minus baseline, one difference per key, in fixture units. Join by key, not row position. The paired method is a two-sided absolute-sum randomization test under hypothetical independent fair assignment within pairs. A missing, duplicate, or unmatched key must stop this branch before any statistic is produced. The independent unit design does not consult pairing keys.

## Synthetic input

The integer seed controls the order of binary labels within each arm via a 32-bit linear congruential generator and Fisher–Yates shuffle. Margins are chosen by construction; the shuffle does not model sampling, assignment, or power. Each independent row is `[id, nA, eventsA, nB, eventsB]`. Each paired visit row is `[key, value]`; the two lists are intentionally in different orders.

```json
{"schemaVersion":1,"seed":17029,"sparse":["sparse",2,2,6,0],"family":[["equal",5,2,5,2],["moderate",5,0,5,4],["strong",6,6,6,0]],"paired":{"baseline":[["p1",4],["p2",7],["p3",9]],"candidate":[["p3",12],["p1",5],["p2",9]]}}
```

## Reference values and lineage

For the sparse contrast the expected counts in arm/event order (A events, A non-events, B events, B non-events) are `1/2, 3/2, 3/2, 9/2`. The Fisher tail contains one of 28 equally likely placements of the two events. With 2/2 against 0/6, the effect is exactly +100 pp. Each arm uses 0.0125 (`1/80`) in each tail of its 97.5% interval. The conservative difference interval in pp is exactly `[100*((1/80)^(1/2)+(1/80)^(1/6)-1), 100]`. This interval is not an inversion of the Fisher test.

| Contrast | A events / units | B events / units | A − B (pp) | Raw tail / placements | Holm adjusted |
| --- | ---: | ---: | ---: | ---: | ---: |
| sparse | 2/2 | 0/6 | +100 | 1/28 | Not in family |
| equal | 2/5 | 2/5 | 0 | 210/210 | 1/1 |
| moderate | 0/5 | 4/5 | −80 | 10/210 | 2/21 |
| strong | 6/6 | 0/6 | +100 | 2/924 | 1/154 |

In the equal row the observed placement is most probable, so every placement is in the two-sided tail. The moderate row has five placements at each equally extreme end. The strong row has one at each end. Holm ranks the raw p-values as strong, moderate, equal, multiplies by 3, 2, 1, and takes the monotone cumulative maximum capped at 1 before returning to report order. The null row stays in the table; its result is not evidence of equivalence.

The paired key join gives differences `1, 2, 3` in baseline order. The two extreme assignments out of eight give a reference p-value of `2/8`; changing candidate key `p2` to `p4` leaves the independent contrasts unchanged but makes the paired key check fail. The paired workflow does not use the independent rates, arm denominators, or Holm family.

The ledger pins the independent fixture fields (`schemaVersion`, `seed`, `sparse`, `family`) and the generated `[unitId, value]` rows in replay order. Each digest hashes UTF-8 `JSON.stringify` bytes without a line ending. The paired command pins its own visit input separately. For each table row, use `resultId` to locate the ledger record and `ledgerSha256` to verify the exact UTF-8 ledger bytes (`JSON.stringify(ledger)` followed by LF). The table preserves counts, effect units, interval, raw and adjusted probabilities, and method as a direct projection, without recomputing or rounding them. Probability pairs are `[numerator, denominator]`; the raw denominator counts conditional placements, not observed units.
