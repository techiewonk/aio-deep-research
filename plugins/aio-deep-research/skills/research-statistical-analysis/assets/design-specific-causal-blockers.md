# Design-specific causal blockers

Two synthetic examples show why a numerical contrast can survive after its causal interpretation fails. Run the bundled toy replay from the skill directory with `node scripts/check-design-specific-causal-blockers.mjs < assets/design-specific-causal-blockers.md` (shell with stdin redirection). It accepts only the pinned fixture block below. It does not analyze new data, estimate uncertainty, or validate identification assumptions.

## Staggered adoption: workshop scheduling

Early and late workshop cohorts adopt a new schedule in periods 2 and 4. The outcome is a workshop score in points. The planned target is the early cohort's mean effect at period 4. The replay contrasts its change from period 1 with the mean change of comparison cohorts that are still untreated by the period being checked. The naive contrast always uses the late cohort, including after that cohort adopts. The pre-period diagnostic compares the period 0 to 1 changes for the early cohort and its eligible comparisons at the target period.

| Fixture | Timing-aware contrasts at periods 2, 3, 4, 5 | Naive contrasts at periods 2, 3, 4, 5 | Evidence at period 4 |
| --- | --- | --- | --- |
| Clean reference | 6, 6, 6, 6 | 6, 6, −6, −6 | Pre-period change gap is 0; no planted blocker detected, not proof of parallel trends. |
| Pre-period divergence | 6, 6, 6, 6 | 6, 6, −6, −6 | Pre-period change gap is +4 points. Describe the observed gaps, not a schedule effect, even though the post-period series looks stable. |
| Already-treated comparison | 6, 6, unavailable, unavailable | 6, 6, −6, −6 | The only candidate has adopted by period 4; the causal target is not identified. Report the early cohort's +12-point observed change from period 1 to 4. |
| No comparison cohort | unavailable at all four periods | unavailable at all four periods | No untreated change is available. Report the same +12-point observed change, not an estimate of the effect. |

## Score cutoff: workshop badge

A synthetic badge is assigned at score zero. Compare the observed outcome means within four score units of the cutoff and, separately, the fitted intercepts from two side-specific lines over the same window. The fixture plants sorting by moving two observations from below the cutoff to score +1; outcome points are generated as `10 + score` below zero and `16 + score` above it. A count imbalance in the symmetric window is the toy check for this engineered failure, not a formal density test or a rule for real data.

| Fixture | Below / above counts | Right-minus-left window mean gap | Right-minus-left fitted intercept gap | Interpretation |
| --- | --- | --- | --- | --- |
| Balanced reference | 4 / 4 | 11 | 6 | No planted blocker detected; equal counts do not establish continuity or rule out sorting. |
| Planted sorting | 2 / 6 | 11.5 | 6 | Cutoff check fails independently of the calculation. Both numbers are descriptive; neither is a badge effect. |

The staggered replay checks timing, comparator eligibility and pre-period divergence. The cutoff replay checks near-threshold counts. Neither a stable series of contrasts nor an unchanged fitted jump can override its design's blocker. Passing a toy check never licenses causal wording.

```design-specific-causal-blockers-v1
{
  "panel": [
    {"id":"early","adoption":2,"points":[10,12,20,22,24,26]},
    {"id":"late","adoption":4,"points":[20,22,24,26,40,42]},
    {"id":"never","adoption":null,"points":[30,32,34,36,38,40]}
  ],
  "divergentEarlyPeriod0": 6,
  "cutoffScores": [-4,-3,-2,-1,1,2,3,4],
  "sortedCutoffScores": [-4,-3,1,1,1,2,3,4]
}
```
