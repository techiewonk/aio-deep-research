# Causal wording and methods alignment

Use this crosswalk during an internal manuscript review, after the body and supporting records are available. Work from an exact revision. Record a locator for each side of a discrepancy and a check for the next revision; a proposed rewrite is not verification. If a required record is missing, leave the corresponding check open.

| Review pass | Read together | What to retain or withhold |
| --- | --- | --- |
| Identification | Design memo, Methods, estimator comparison rows | Align target population, comparison eligibility, outcome definition, time window and assumptions. If the fitted comparison violates eligibility, name the likely bias and withhold causal interpretation pending a rerun or a justified new design. |
| Results and robustness | Methods, Results, baseline and sensitivity rows | Spell out the estimand; keep point estimate, unit and interval together. A restricted sample is a separate comparison, not a same-target robustness conclusion. |
| Magnitude and replication | Estimate, uncertainty, practical benchmark and replication note | A narrow interval excluding zero does not make an effect large. Match outcome and measurement before calling a result a replication. |
| Introduction and abstract | Completed body, nearest supplied study and supplied venue policy | Do not promise a wider target than the body estimates or claim a shared method as novel. Count the abstract under the supplied policy's convention; do not infer policy currency. |
| Methods-paper coverage | Theorem target, assumptions and simulation metric | Match the estimand, conditioning and nominal level before reporting simulation performance as evidence for the theorem. A match alone does not validate a performance claim. |

## Fixed fictional review

From this skill directory, run `node scripts/check-causal-wording-and-methods-alignment.mjs` to replay the located findings below. The checker uses only the embedded records, not manuscript prose or external data. It does not fit an estimator, verify assumptions, test a mechanism, validate a theorem, or establish actual venue rules or review outcomes.

```review-fixture.json
{
  "revision": "hold-desk-review-r1",
  "draft.Abstract": "We estimate the population effect of desk timers on pickup and introduce a new matched comparison method for branch studies.",
  "draft.Introduction": {"estimand": "ATE", "population": "all branches", "novelMethod": "matched branch difference-in-differences"},
  "draft.Body": {"status": "complete", "estimand": "ATT", "population": "matched adopting branches", "method": "matched branch difference-in-differences", "setting": "hold-desk pickup"},
  "design.Memo": {"estimand": "ATT", "population": "matched adopting branches", "outcome": "share of holds picked up within seven days", "unit": "percentage points", "window": "first month after adoption", "eligibleComparators": ["not-yet-adopting", "never-adopting"], "assumptions": ["parallel untreated trends", "no anticipation", "no spillovers", "stable measurement"]},
  "draft.Methods": {"estimand": "ATT", "population": "matched adopting branches", "outcome": "share of holds picked up within seven days", "unit": "percentage points", "assumptions": ["parallel untreated trends", "no anticipation", "no spillovers", "stable measurement"]},
  "analysis.Estimator": {"comparator": "already-adopting", "window": "first month after adoption"},
  "draft.Results": {"estimand": "ATE", "mechanismClaim": "Reminders explain the change.", "robustnessClaim": "The restricted run confirms the same estimand."},
  "analysis.Table1.main": {"sample": "all matched adopters", "n": 40, "estimate": 0.8, "unit": "percentage points", "level": 95, "interval": [-0.4, 2]},
  "analysis.Table1.restricted": {"sample": "matched weekday-only adopters", "n": 18, "estimate": 0.7, "unit": "percentage points", "level": 95, "interval": [-0.6, 2]},
  "analysis.Table2.secondary": {"outcome": "share of holds picked up within seven days", "estimate": 0.2, "unit": "percentage points", "level": 95, "interval": [0.1, 0.3]},
  "draft.SecondaryResults": {"magnitudeClaim": "large"},
  "design.PracticalBenchmark": {"minimum": 2, "unit": "percentage points"},
  "analysis.ReplicationNote": {"outcome": "share of holds renewed within seven days", "claim": "direct replication"},
  "analysis.MechanismChecks": {"performed": []},
  "nearestStudy.Methods": {"method": "matched branch difference-in-differences", "setting": "returns desk"},
  "suppliedPolicy.AbstractRule": {"maxWords": 18, "countRule": "whitespace-separated tokens"},
  "methodsAppendix.Theorem1": {"target": "population effect", "conditioning": "none", "nominalCoverage": 95, "assumptions": "independent draws from the target population"},
  "methodsAppendix.SimulationMetric": {"target": "conditional effect", "conditioning": "fixed branch-size stratum", "nominalCoverage": 95}
}
```
