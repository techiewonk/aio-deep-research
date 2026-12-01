# Eligible comparison and uncertainty

These invented library-branch panels rehearse a design decision. They contain no real observations and support no real-world causal claim.

## Design before estimation

- **Question and estimand.** Among adopting branches represented by the matched pairs, what is the equally weighted average effect on minutes to reshelve a fixed cart in the first relabeling week (week 0), versus not relabeling by that week? The branch is the adoption and observation unit; a matched pair is the unit for uncertainty.
- **Eligible comparison.** Within each prespecified pair, compare a branch first relabeling at week 0 to a branch still untreated at week 0. A branch relabeling in week 1 is eligible only under no anticipation. A branch relabeling in week 0 or earlier is not eligible, even if all its measurements are present. If there is no eligible comparison, keep the observed adopter changes descriptive. Do not fit an effect, attach a causal interval, or restore eligibility by using already-treated branches.
- **Estimator and assumptions.** Use paired difference-in-differences (DiD): for each pair subtract the comparator's week −1 to 0 change from the adopter's change, then average pair contrasts. This requires parallel untreated trends within the matched comparison in expectation, no anticipation or spillover, and a stable outcome definition and branch composition without differential concurrent changes. The toy cases stipulate these design conditions except where a diagnostic challenges them; in a real study, logs and measurement checks could challenge but not establish them. The untreated post-adoption trend for adopters cannot be observed.
- **Diagnostics and stop rules.** Check that branch IDs are unique, each pair has the same three measurement weeks (−2, −1, 0) on the same scale, and comparator timing is eligible. Use week −2 to −1 as a placebo window. A mean placebo DiD outside the prespecified ±1-minute tolerance blocks causal wording even when all pairs have eligible comparators. Passing does not prove parallel trends, rule out a later shock, or establish equivalence.
- **Compatible uncertainty.** For the clean toy branch, report a two-sided 95% paired t interval on the mean of four independent, identically distributed pair contrasts, assuming normal contrasts for the interval. With three degrees of freedom, use `mean ± 3.182446305284263 × SD(pair contrasts) / sqrt(4)`. Do not count branch-weeks as independent replicates. The interval quantifies sampling variation under the toy model, not possible design bias. A real study would need to justify the pair independence and distribution assumptions or choose different inference before handoff.

## Original case: eligibility is time-specific

The fixture rows are `[pair, adopter, comparator, held comparator first week, clean comparator first week, adopter minutes, comparator minutes]`. Outcome arrays follow weeks −2, −1, 0. `null` means never relabeled. Every adopter first relabels at week 0. The held and clean alternatives are separately invented designs using the same outcome values to isolate the timing rule.

```original-panel.json
{
  "revision": "library-timing-r1",
  "plan": {
    "estimand": "Week-0 average effect among represented adopting branches, versus no adoption by week 0, in reshelving minutes",
    "estimator": "Paired difference-in-differences on weeks -1 and 0",
    "assumptions": ["parallel untreated trends", "no anticipation", "no spillover", "stable measurement and composition", "no differential concurrent changes"],
    "diagnostics": ["unique branches and complete windows", "eligible comparator at week 0", "mean pre-period placebo DiD within tolerance"],
    "uncertainty": "95% paired t interval with independent, identically distributed normal pair contrasts"
  },
  "weeks": [-2, -1, 0],
  "placeboToleranceMinutes": 1,
  "pairs": [
    ["P1","A1","C1",0,null,[12,11,12],[10,9,8]],
    ["P2","A2","C2",-2,1,[13,12,11],[11,10,9]],
    ["P3","A3","C3",-1,null,[14,13,16],[12,11,10]],
    ["P4","A4","C4",0,1,[15,14,15],[13,12,11]]
  ]
}
```

In the held design, the eligible count is zero; the observed adopter mean change is +1 minute, not an effect. A new eligible comparison or a revised design is needed before reconsideration. In the clean design, two never-treated and two not-yet-treated branches qualify, the mean placebo DiD is 0, and the toy DiD is +2 minutes (95% paired t interval: −0.60 to +4.60 minutes).

## Consolidated case: a placebo can fail after eligibility passes

An independent panel adds a final array to each row: `[adopter minutes in the failed-placebo alternative]`. The failed-placebo alternative keeps the clean eligibility timing and the same target-week changes, but changes the prior trajectory.

```consolidated-panel.json
{
  "revision": "library-placebo-r2",
  "plan": {
    "estimand": "Week-0 average effect among represented adopting branches, versus no adoption by week 0, in reshelving minutes",
    "estimator": "Paired difference-in-differences on weeks -1 and 0",
    "assumptions": ["parallel untreated trends", "no anticipation", "no spillover", "stable measurement and composition", "no differential concurrent changes"],
    "diagnostics": ["unique branches and complete windows", "eligible comparator at week 0", "mean pre-period placebo DiD within tolerance"],
    "uncertainty": "95% paired t interval with independent, identically distributed normal pair contrasts"
  },
  "weeks": [-2, -1, 0],
  "placeboToleranceMinutes": 1,
  "pairs": [
    ["Q1","B1","D1",-2,1,[16,15,15],[12,11,10],[13,15,15]],
    ["Q2","B2","D2",0,null,[17,16,18],[13,12,11],[14,16,18]],
    ["Q3","B3","D3",0,1,[18,17,19],[14,13,12],[15,17,19]],
    ["Q4","B4","D4",-1,null,[19,18,22],[15,14,13],[16,18,22]]
  ]
}
```

- **Missing comparison:** zero eligible pairs; no placebo contrast, effect estimate, or interval.
- **Failed placebo:** all four pairs are eligible, but the mean placebo DiD is +3 minutes. Withhold the effect estimate and interval and keep causal wording blocked. Reassess differential pre-trends or redesign; do not drop the placebo window to clear the gate.
- **Clean toy branch:** all four pairs are eligible, the placebo is 0, and the toy paired DiD is +3 minutes (95% paired t interval: +0.40 to +5.60 minutes). The clean decision does not authorize causal wording about actual branches.
