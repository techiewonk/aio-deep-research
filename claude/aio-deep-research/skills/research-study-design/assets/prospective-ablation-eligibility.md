# Prospective ablation eligibility

This is a synthetic, pre-run study plan. The incumbent uses priority routing and a fixed batching window. The claim is that priority routing reduces late requests; the rival is that the shorter batching window explains the improvement. Removing routing while holding the batch window fixed is the first diagnostic. Widening the window while retaining routing is the second. Disabling both cannot distinguish the explanations, and retaining both is not an ablation.

The split, seed, settings, cost estimates and decision thresholds below are frozen together. Costs are fictional planning units from a mock pilot estimate, not measurements or incurred spend. The cap counts the main run and each admitted comparison or repeat. Screen out invalid arms before pricing. In rank order, reserve 10 + 12 + 8 = 30 units for three eligible entries. Preserve the 18-unit repeat as a skipped row: it would require 48 units against a cap of 40, even though a fourth attempt fits. The legacy comparator is excluded before pricing because its implementation is unavailable; a substitute requires a new review and freeze.

A pilot-only review is not approval to tune, open the holdout, run the full study, or implement a change. Record separate decisions for tuning, held-out confirmation and implementation; no decision carries over to another stage. Keep the planned comparison cell pending and withhold the mechanism claim until there is admissible held-out evidence. The decision thresholds are prospective, not results.

The bundled checker accepts exact UTF-8 bytes and a separately recorded SHA-256, screens the structured record, and returns a planning receipt. It does not read split members, verify external code availability, authenticate approvals, measure costs, execute experiments, or interpret the prose as evidence.

```json prospective-ablation-v1
{
  "baseline": {
    "revision": "dispatch-r1",
    "routing": "priority",
    "batchWindow": 2
  },
  "split": {
    "revision": "dispatch-split-r1",
    "seed": 17,
    "tuning": [
      "synthetic-01",
      "synthetic-02"
    ],
    "holdout": [
      "synthetic-03",
      "synthetic-04"
    ]
  },
  "criteria": {
    "metric": "late-request-rate",
    "signalPoints": 5,
    "quietPoints": 2
  },
  "pilotEstimate": "mock-pilot-r1",
  "cap": {
    "attempts": 4,
    "cost": 40
  },
  "permissions": {
    "scope": "pilot-only",
    "tuning": "pending",
    "confirmation": "pending",
    "implementation": "pending"
  },
  "comparator": {
    "id": "legacy-dispatch",
    "availability": "unavailable",
    "reason": "No implementation is available at the frozen revision."
  },
  "runs": [
    {
      "id": "main",
      "rank": 0,
      "role": "main",
      "routing": "priority",
      "batchWindow": 2,
      "cost": 10
    },
    {
      "id": "remove-routing",
      "rank": 1,
      "role": "ablation",
      "routing": "fifo",
      "batchWindow": 2,
      "cost": 12
    },
    {
      "id": "widen-window",
      "rank": 2,
      "role": "ablation",
      "routing": "priority",
      "batchWindow": 5,
      "cost": 8
    },
    {
      "id": "remove-routing-repeat",
      "rank": 3,
      "role": "repeat",
      "routing": "fifo",
      "batchWindow": 2,
      "cost": 18
    },
    {
      "id": "change-both",
      "rank": 4,
      "role": "ablation",
      "routing": "fifo",
      "batchWindow": 5,
      "cost": 3
    },
    {
      "id": "keep-both",
      "rank": 5,
      "role": "ablation",
      "routing": "priority",
      "batchWindow": 2,
      "cost": 1
    }
  ],
  "cell": {
    "id": "planned-figure-A1",
    "run": "remove-routing"
  }
}
```

Outcome rules: compare each eligible single change to the same frozen main arm on the same split and metric. Use absolute percentage-point units (signed differences in rates). An increase of at least 5 points on routing removal with an absolute batch-window difference of at most 2 points favors routing. The converse favors the batching rival and challenges the routing claim. Any other pattern is unresolved. Until then, the display cell has no value and neither explanation is supported by this plan.
