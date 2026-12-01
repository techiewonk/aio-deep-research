# Study choices under constraints

Use this synthetic R03 replay to check whether a shared budget, a prerequisite, or a scenario minimum changes which studies are worth proposing. It supplements the [feasibility handoff](../SKILL.md); it does not replace the owner's ranking, validate access or resource estimates, or advance R04. Screen those constraints separately before using scores to compare real options.

From the checkout root, with Node.js 22 or later:

```sh
node --test test/research-topic-feasibility/scripts/check-owner-fit-portfolio-frontier.test.mjs
```

The source-checkout fixture contains the exact fictional inputs. The [comparison module](../scripts/check-owner-fit-portfolio-frontier.mjs) accepts bounded, in-memory declarations and returns a receipt; it does not start subprocesses, read sources, or access the network. Both functions require unique lowercase IDs and complete nonnegative integer score vectors, with larger scores better. Each score and cost is at most 1,000,000; use consistent units within each declaration.

## Four studies, two scenarios

Call `compareStudyPortfolios({ studies, budget, prerequisite, pessimisticMinimum })`. Provide four `{ id, cost, scores }` rows with `[optimistic, pessimistic]` scores, a shared budget, and one `{ study, requires }` edge. The comparison assumes costs and scenario scores add across studies. It enumerates all 16 subsets, gives feasible subsets an order that respects the prerequisite, and reports budget and sequencing blockers separately. The empty subset is listed as feasible but is not a study recommendation. Among nonempty feasible subsets, the frontier minimizes total cost and maximizes both scenario totals, using the same dominance rule as the [held alternative frontier](held-alternative-frontier.md).

The fixture sets budget **7** and requires **a** before **c**. The nonempty frontier is **a**, **b**, **a+b**, **a+c**, and **a+d**. The pair **b+c** scores **23** in the optimistic scenario and fits the budget exactly, but cannot proceed without **a**. The pair **b+d** is instead blocked on budget.

Select the feasible nonempty subset with the highest optimistic total after applying the inclusive pessimistic floor. Break ties by lower cost, then higher pessimistic score, then ascending subset IDs. At floor **6**, select **a+c** (optimistic **20**, pessimistic **6**). At **7**, select **a+d** (optimistic **14**, pessimistic **11**). If nothing satisfies the floor, return no selection rather than relaxing it.

## Three options, three futures

Call `compareStudyRobustness({ options, futures, minimum })`. Provide three `{ id, scores }` rows with scores in the declared order of three future IDs. An option is acceptable only if it meets the inclusive floor in **every** future. Compute regret as the best declared score in that future minus the option's score. The benchmark includes all declared options and does not change as the floor changes. Among acceptable options, minimize the largest regret, breaking ties by ascending ID. The receipt lists all acceptable options and, separately, the nondominated set across their scenario scores.

| Fictional option | Expansion | Stable | Contraction | Worst score | Maximum regret |
| --- | ---: | ---: | ---: | ---: | ---: |
| surge | 15 | 15 | 1 | 1 | 9 |
| steady | 9 | 9 | 6 | 6 | 6 |
| reserve | 7 | 7 | 10 | 7 | 8 |

At floor **6**, **surge** has the highest mean (31/3) but fails in contraction. **Steady** and **reserve** are acceptable and nondominated; minimax regret selects **steady**. At **7**, only **reserve** is acceptable, so the recommendation changes. At **8**, no option passes.

Both receipts report the highest whole-number floor that preserves the current selection and the first higher floor that changes it. A changed floor can lead to no selection. These pivots vary only the floor, not the declared budget, costs, scores, sequencing, or regret benchmarks.
