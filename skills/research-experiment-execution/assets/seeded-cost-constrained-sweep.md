# Seeded cost-constrained sweep

Reconstruct a bounded sweep from fictional, already recorded score and cost pairs. The seed fixes sequence, not outcomes. Replay does not run or schedule an arm, verify record provenance, or approve another trial.

Find the local helper under **Bounded experiment decision ledger** in the [fixture index](verified-fragment-fixtures.md).

## Replay a discrete sweep

Call `replaySweep({ seed, arms, cap, maxCost, direction }, observations, checkpoint?)`. The seed generates a fixed order over unique arm IDs. Supply held `{ id, score, cost }` rows in that order. Save the returned `checkpoint` with the original plan; after two records, use it with the new rows starting at trial three. The plan digest guards against plan drift, not against fabricated observations. The next arm is just a record of the ordering. Infeasible observations stay in `points` and spend the cap. The frontier excludes infeasible points and feasible points dominated on cost and score. `best` is the direction-best feasible observation, breaking score ties by lower cost, then by observation order.

Use the declared direction for both frontier and best-row comparisons. The cap limits the number of held trials; `maxCost` is a per-row feasibility threshold, not a second trial budget. Resume with the same arm list in the same order and only fresh observations for the next positions.

The example maximizes score with `maxCost: 6`. The first two rows make the saved prefix; the last two are the held additions.

| Trial | Arm | Score | Cost | Feasible at cost ≤ 6 |
| --- | --- | ---: | ---: | --- |
| 1 | amber | 4 | 2 | Yes |
| 2 | cream | 99 | 7 | No |
| 3 | dusk | 9 | 6 | Yes |
| 4 | elm | 3 | 4 | Yes |

With seed `1`, arms `['amber', 'blue', 'cream', 'dusk', 'elm']`, and a four-trial cap, the third row adds `dusk` to the frontier next to `amber`. After trial four, `dusk` remains best among the observed feasible arms, the budget is exhausted, and `blue` is unobserved. This is not a claim about the optimum over unobserved arms.
