# research-algorithm-selection references

Worked examples and method guides for the research-algorithm-selection skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="baseline-transfer-and-constrained-selection"></a>

## Bounded algorithm selection checks

Use these receipts with the algorithm-selection handoff to record comparisons that a reviewer can replay. Keep the problem, tolerances, simple baseline, comparison conditions and rejected alternatives required by the skill. These checks add detail for five decisions; they do not replace the handoff.

From the repository checkout, run `node --test test/research-algorithm-selection/scripts/check-baseline-transfer-and-constrained-selection.test.mjs`. The shared fixture uses invented records and deterministic computations. It makes no external calls, executes no supplied expressions or methods, and offers no evidence of real transfer, authority, timing, external provenance or solver parity.

### Assign baseline roles by claim

Call `claimBaselines(claims, arms)`. Each claim declares its kind and whether an oracle bound is relevant. Each candidate arm declares its proposed roles. Both declare the frozen `split`, `evaluator` and `budget`. The checker reports mismatches by field, marks incompatible and irrelevant arms separately, and lists any required roles left unfilled. An effectiveness claim uses a simple reference, a stronger comparator and a control. A feasibility claim here uses a simple reference and a control; neither claim needs an oracle to pass role coverage. Use an oracle only as a stated bound, never as a deployable comparator with ordinary input access.

In the fixture, the tile-quality claim uses a most-common reference, a lookup table, a no-features control and an answer-key bound. The within-cap claim uses the reference and control. Neither claim includes the larger lookup table: its budget revision differs. When the compatible lookup table is removed, the quality claim is missing a strong arm rather than silently using the larger one.

### Separate reports from transfer evidence

Call `scoreTransfer(reference, target, predictions)` to rerun exact-match scoring of a supplied prediction vector against a locked synthetic target. It records the reference ID and revision, protocol, digest of the ordered target labels, and correct/total counts. Pass the directly produced receipt to `transferLedger(references, target, reruns)`. The ledger keeps the report locator and claimed rank, and promotes only when the receipt matches the candidate revision, frozen protocol and target labels. Passing the shape and match checks does not authenticate an externally supplied receipt or prove how predictions were obtained.

| Fictional record | Disposition | Reason |
| --- | --- | --- |
| Entry A, reported rank 5 | `verified` | Only matched local rerun; 2 of 3 exact matches |
| Entry B, reported rank 1 | `reported-only` | No target rerun |
| Reference C | `excluded` | Requires labels at prediction time |
| Reference D | `unknown-version` | Source method revision unresolved |

A wrong split, revision or label digest leaves the corresponding report unpromoted. Rank never changes eligibility.

### Link a method recommendation to supporting passages

Call `recommendationChain(claimId, papers, anchors, policy)`. Supply exact snapshot revisions and locators for the method and a downstream application. A mock anchor must resolve to a nonempty passage tagged for the same claim; a citation string or page alone does not substitute for a matching locator. An age limit uses a declared as-of year, and an exception applies only to a named primary method revision and locator with a reason. The result lists missing evidence roles, rejected anchors and any retained exception.

The grid-vote fixture retains fictional paper A (`a1`, p. 4, Algorithm 1, 2010) because it gives the original rule definition not specified in the application. Paper B (`b1`, p. 8, Table 2 row 3, 2023) supplies the application. Paper C (`c2`, p. 2, §2 para. 1, 2014) is a stale review under the five-year window as of 2025 and cannot fill either primary role. This test resolves supplied mock passages; real evidence requires reading and verifying the exact artifacts and judging whether their passages support the claim.

### Recompute a feasible frontier before choosing

Call `constrainedComparison(points, cap, options)` for one to five rows with nonnegative integer `cost`, `coverage` and `material`. It filters on `material <= cap` before calling the existing pairwise `dominanceLedger` in `research-topic-feasibility`. Cost is minimized and coverage maximized. A strict improvement on at least one objective with no worsening on the other dominates; equal vectors tie. Given claimed members, the receipt rejects infeasible, dominated or unknown claims separately.

At cap 4, `(cost, coverage, material)` rows `(2, 3, 2)`, `(4, 5, 4)` and `(4, 5, 3)` constitute the frontier. The last two tie. Row `(3, 2, 3)` is dominated and `(1, 8, 5)` is infeasible. A declared cost-first profile picks `(2, 3, 2)` and gives up two coverage units against the feasible maximum. A coverage-first profile picks `(4, 5, 4)` and spends two more cost units than the feasible minimum. Among exact objective ties it uses stable ID, not material as an undeclared objective. A proposal must match the recorded profile and its selected point. Supply the previous profile when reconsidering a recorded choice: the same feasible frontier does not carry over the previous preference decision after a change.

### Challenge an expression on a disjoint range

Call `rankExpressions(candidates, training, heldOut, rules)` on bounded, explicit polynomial coefficient vectors ordered by increasing power. The fixture freezes a complexity ceiling of three coefficient slots and a held-out mean absolute error ceiling of 0.5. Rank admissible candidates by training mean absolute error, breaking ties by complexity and ID. Keep that ranking visible even when its leader fails the held-out threshold. The checker chooses the first ranked survivor, or none if all fail.

On training points `(0,0)`, `(1,1)` and `(2,3)`, `(x + x²)/2` fits exactly. On held-out points `(3,3)` and `(4,4)` it has mean absolute error 4.5 and is rejected. The line `x` has training error 1/3 and held-out error 0 and is selected. A cubic is screened out before scoring. Lock candidates and rules before checking the held-out range; this is a bounded rank-and-reject check, not a search over arbitrary generated code or evidence of generalization beyond the fixture.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Bounded algorithm selection checks](#baseline-transfer-and-constrained-selection)
