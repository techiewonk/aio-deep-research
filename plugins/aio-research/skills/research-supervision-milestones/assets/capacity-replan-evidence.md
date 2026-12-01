# Capacity-aware replan evidence

These synthetic records show planning decisions only. A commitment reserves capacity in the toy plan; it does not approve, dispatch, or complete work.

Process packages in the supplied priority order. Commit a whole package only if it fits in the remaining capacity. Keep any package that does not fit, with its owner, reason, current blocker, and the event that calls for reconsideration. Reconsideration calls for rerunning the plan against confirmed capacity, not automatic dispatch.

## Original: three ordered packages, two slots

Review the toy question, then the toy rubric, then the toy appendix. Each takes one slot. After committing the first two, keep the appendix in the record rather than dropping it.

```original-input.json
{
  "capacity": 2,
  "window": "toy review window",
  "packages": [
    {"id": "question-review", "owner": "reviewer-a", "units": 1},
    {"id": "rubric-review", "owner": "reviewer-b", "units": 1},
    {"id": "appendix-review", "owner": "reviewer-c", "units": 1}
  ]
}
```

```original-output.json
{
  "committed": ["question-review", "rubric-review"],
  "used": 2,
  "remaining": 0,
  "deferred": [
    {
      "id": "appendix-review",
      "owner": "reviewer-c",
      "reason": "Does not fit after higher-priority commitments.",
      "blocker": "Needs 1 unit; 0 remain in the toy review window.",
      "reconsiderationTrigger": "Confirm at least 1 free unit in the next review window."
    }
  ]
}
```

## Consolidated: two four-hour checks, six reviewer hours

This is a separate comparison. Commit `methods-check` (4 hours). The 2 remaining hours cannot cover `results-check` (4 hours). Keep `results-check` deferred under `reviewer-b`; reconsider when the next review window has at least 4 confirmed free reviewer hours. Passing this comparison does not establish that the original three-package record was preserved.

From the repository root, run `node --test test/research-supervision-milestones/assets/capacity-replan-evidence.test.mjs`. The test checks the two original fixture bodies as exact UTF-8 bytes, then compares the computed original result and checks the consolidated case independently. It does not read upstream code or test production scheduling, milestone changes, or closure.
