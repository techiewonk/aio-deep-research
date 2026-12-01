# Synthetic benchmark checks

From the repository checkout, run `node --test test/research-algorithm-benchmarking/scripts/check-ablation-planning-and-attempt-budget.test.mjs`. The checker operates on bounded, invented fixtures. It does not execute any upstream implementation, run a model or benchmark suite, measure benchmark runtime, or verify the provenance or authority of a declared record.

## F-b51fa7be63eaf641

### d873cde3 — continuity and memory

Seed 17 produces filler tokens in `0..3`. Only the first token differs between the two inputs (4 or 5); both end with a query token. The full and split paths use the same state update. The split path either carries the state from the first half or resets it. Each row below covers both first-token variants.

| Sequence length | Mode | Early-token recall | Work (token steps per input) | Toy workspace required (bytes) |
| --- | --- | --- | ---: | ---: |
| 4,096 | Full | 2/2 | 4,096 | 4,097 |
| 4,096 | Carried | 2/2; outputs match full | 4,096 | 2,049 |
| 4,096 | Reset | 0/2; no output | 4,096 | 2,049 |
| 8,192 | Full | Not evaluated: workspace OOM | 0 | 8,193 |
| 8,192 | Carried | 2/2 against seeded answers | 8,192 | 4,097 |
| 8,192 | Reset | 0/2 against seeded answers | 8,192 | 4,097 |

A 4,097-byte toy workspace cap counts one byte per staged token plus one state byte. The long full pass is rejected before staging and its failure remains in the receipt, not scored as a recall miss. No full-pass comparison is possible at that length under this cap. This is a toy allocation refusal, not a host OOM; measured time remains open. Token steps are work counts, not elapsed time. The calculated workspace excludes the immutable input, runtime overhead, and process memory.

### 52adae95 — component and interaction under three attempts

`AB=11` is the frozen reference; three additional cells are needed to plan the interaction contrast `score(11) - score(10) - score(01) + score(00)`. `01` still tests A with B enabled. `10` is eligible, but `00` is not: it uses a different evaluator. Even with one attempt unspent, the interaction is untestable and gets no estimate. Restoring the evaluator makes all three cells eligible in the control variant. The separate four-candidate, cap-two plan below exercises the consolidated criterion for this unit.

### a66a8ca8 — four removals under two attempts

Rank direct single-component diagnostics ahead of the joint removal, which cannot isolate either component. The four candidates, in rank order, are remove A, its renamed duplicate, remove B, and remove both. The plan selects `11 → 01` and `11 → 10`; the renamed candidate does not consume a slot. The selected claims are falsifiable if the corresponding score drop is less than two points. The joint claim (at least four points of drop) remains deferred due to the cap. Every row retains split `toy-holdout-1`, evaluator `toy-score-1`, and seed `17`. These are planned contrasts, not effect estimates.

### ab7413a6 — dependency makes one arm invalid

When B requires A, reject `11 → 01` before spending the attempt. Keep `11 → 10` (the A-only arm, which tests B with A held on). The invalid arm supplies no effect estimate for A; neither arm is executed.

## F-b75a012f2be54b69

### eb091ef2 — three prioritized contrasts and four-candidate control

Of the three distinct contrasts, rank remove A first (the direct A check), remove B next (the direct B check), and joint removal last (cannot isolate either component). Under a cap of two, the first two are selected and the joint claim is retained as deferred. Both use the unchanged split, evaluator and seed listed above. Adding the renamed fourth row gives the duplicate disposition without changing the two selected contrasts or their two-point falsifiers.

### 3e0c4d16 — validity before aggregation

The frozen split is `locked`; the answer oracle checks `square, circle` in order. The receipt includes `valid-1` and `valid-2` (8 and 12 work units); `wrong-split` passes the answer oracle but is excluded; `wrong-answer` matches the split but fails the oracle. Only the two valid rows contribute to the mean of 10 work units.

### 9a1ca6ec — metric artifact versus protocol drift

The toy task checks the first token only. Appending `decoration` leaves correctness unchanged, but rule `v1` awards it a bonus (score 1 → 2). That delta is a scoring artifact, not an improvement in the construct. Changing to `v2` raises the unmodified input's raw score to 2 by changing the scale; record the revision separately and leave the matched delta unset.

### e0fb1064 — adaptive selection still spends budget

Rounds 1 and 2 were selected without inspecting holdout scores. After inspection, round 3 uses the same holdout and is nonconfirmatory. Its score is retained separately. All three attempts are charged; with cap three there is no budget left. The tighter cap of two still records all three attempts and the one-attempt overrun.

