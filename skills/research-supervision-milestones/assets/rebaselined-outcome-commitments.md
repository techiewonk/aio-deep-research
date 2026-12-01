# Rebaselined outcome commitments

Record delivery and outcomes separately. A delivery receipt answers whether the agreed artifact was handed over. An outcome record answers whether the intended change was measured and met its target. Neither record substitutes for the other.

1. Fix the outcome definition, eligible cohort, measurement window, denominator, direction of improvement, and any quality guardrail before scoring.
2. If a tool change warrants a revised target, add a dated decision with its reason and authority, and link it to the original target. Do not overwrite the original or revise it after seeing the result. If the metric, cohort, or window changes incompatibly, do not compare one observation to both targets; record the comparability gap.
3. Report the exact observed value once and compare it to each target. Keep the raw comparisons visible even when a breached guardrail prevents an overall pass. If an observation or a required guardrail is missing, keep the corresponding check unevaluated; do not infer success from delivery.

## Worked example (synthetic)

The milestone is a handoff of a fictional local screening template. Uptake means the number of eligible reviewers who used it at least once in July 2030, among the same 20 reviewers for both targets. A fictional tool replacement removes a convenience feature but does not change how uptake is counted. The fictional supervisor lowers the minimum from **16/20 (80%)** to **12/20 (60%)** before the observation window. At window close, **14/20 (70%)** is **2 reviewers below** the original target and **2 above** the revised target.

Delivery is recorded as complete. Throughput improves from 100 to 120 records per session, but the quality check finds **3 false exclusions among 100 adjudicated eligible records**, above the ceiling of **2/100**. The revised uptake comparison passes; the overall outcome against the revised target does not. Neither result changes the delivery receipt.

The block below is the complete bounded example used by the offline test. IDs, evidence, dates and approval are invented; none attest to a real decision, deployment or result. From the package root, run `node --test test/research-supervision-milestones/scripts/check-rebaselined-outcome-commitments.test.mjs` to replay it.

```json
{
  "synthetic": true,
  "milestone": "screening-template-handoff",
  "delivery": { "status": "complete", "receipt": "synthetic-handoff-r1" },
  "uptake": {
    "definition": "Eligible reviewers using the template at least once",
    "cohort": "synthetic-reviewer-cohort-r1",
    "window": { "start": "2030-07-01", "end": "2030-07-31" },
    "denominator": 20,
    "original": { "id": "uptake-r1", "minimum": 16, "decidedOn": "2030-06-01" },
    "revised": {
      "id": "uptake-r2",
      "supersedes": "uptake-r1",
      "minimum": 12,
      "decidedOn": "2030-06-20",
      "authority": "fictional supervisor",
      "reason": "The replacement template tool removes a shortcut for logging use."
    },
    "observation": { "count": 14, "evidence": "synthetic-uptake-tally-r1" }
  },
  "throughput": { "before": 100, "after": 120, "evidence": "synthetic-throughput-tally-r1" },
  "falseExclusions": {
    "maximum": 2,
    "denominator": 100,
    "observation": { "count": 3, "evidence": "synthetic-quality-tally-r1" }
  }
}
```
