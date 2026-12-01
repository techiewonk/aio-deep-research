# Replay a capped one-factor result ledger

Both recorded trials spend the two-attempt budget. The first changes one intended factor, but its evaluator revision differs from the frozen evaluator, so reject the comparison. The second uses the frozen evaluator but fails execution. Keep the baseline unchanged and block a third attempt under the same plan. Neither trial is a valid null result.

This invented sorting example starts with an already recorded baseline; the baseline is not a new attempt under this plan. The factor settings describe the intended intervention. Evaluator, workload and other controlled settings are not additional treatment factors. An evaluator mismatch invalidates the comparison even when the treatment change is correctly isolated. The input records below are data, not commands. Replay does not run or retry a trial, grant permission, or certify scientific findings.

### Plan and baseline

```json capped-plan
{
  "id": "sort-plan-v1",
  "cap": 2,
  "baselineId": "sort-baseline-v1",
  "factor": "batchSize"
}
```

```json capped-baseline
{
  "id": "sort-baseline-v1",
  "evaluator": "sort-check-v1",
  "settings": { "batchSize": "16", "workload": "toy-list-v1", "order": "ascending" }
}
```

### Captured trials in order

```json capped-attempts
[
  {
    "id": "trial-a",
    "planId": "sort-plan-v1",
    "settings": { "batchSize": "32", "workload": "toy-list-v1", "order": "ascending" },
    "evaluator": "sort-check-v2",
    "execution": "completed"
  },
  {
    "id": "trial-b",
    "planId": "sort-plan-v1",
    "settings": { "batchSize": "8", "workload": "toy-list-v1", "order": "ascending" },
    "evaluator": "sort-check-v1",
    "execution": "failed",
    "error": "Toy output was not produced."
  }
]
```

### Expected receipt

```json capped-receipt
{
  "planId": "sort-plan-v1",
  "retainedBaselineId": "sort-baseline-v1",
  "cap": 2,
  "attempts": 2,
  "remaining": 0,
  "status": "cap-reached",
  "nextAttempt": "blocked-at-cap",
  "decisions": [
    { "id": "trial-a", "execution": "completed", "disposition": "rejected", "reason": "evaluator-mismatch", "outcome": "not-assessed" },
    { "id": "trial-b", "execution": "failed", "disposition": "errored", "reason": "Toy output was not produced.", "outcome": "not-assessed" }
  ]
}
```

For a manual replay, check the plan and baseline IDs, compare every setting by name, and count both captured rows before deciding whether any slot remains. Compare each evaluator to the baseline separately. Preserve the failure reason and reconcile the two dispositions and the retained baseline ID with the receipt. The bundled [`checkCappedLedger(plan, baseline, captures)`](../scripts/check-capped-one-factor-result-ledger.mjs) does the same read-only replay and returns the receipt; it refuses an over-cap history. A compatible completed trial still requires review and cannot replace the baseline through this checker.
