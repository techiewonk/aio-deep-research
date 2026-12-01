# Skill evaluation register

Use this optional procedure when the aggregate comparison cannot explain what regressed or which cases were used to tune a revision. Keep the existing versioned evaluation record and the paired aggregate comparison. Attach the local case evidence to that record; do not substitute it for the record or its promotion recommendation.

## Compare and track revisions

1. Freeze baseline and candidate revisions, runtime, rubric and fixture list. Keep case IDs, expected triggers and strata fixed. Run the existing aggregate comparator from the checkout with `node scripts/compare-evaluations.mjs SCORED-TRIALS` on an operator-recorded trial file. Use `compareSnapshots` on declared per-case scores to report intended activation, false activation and extraction deltas separately. If the pins or fixture mix change, mark the comparison inconclusive. A rise in false activations in any fixed stratum calls for recalibration even if the aggregate is flat.
2. Use `ruleHistory` for the same rule's ordered trigger observations after a fix. Record the absence of an eligible trigger as unobserved, not a pass. If the next eligible fixture fails, record recurrence and reopen the rule. Passing one fixture is not a retirement decision.
3. Freeze the edit cap and use `iterationRegister` to record each attempt's fixture ID, rubric item and verdict. Treat over-cap entries as rejected. Exclude cases already used to revise from promotion; a case not flagged by this check is still not assessed for promotion.

## Record case evidence and review catches

- With `compareTriggers`, compare observations for old and new trigger revisions on the same frozen positive and near-miss cases. Enter a Boolean only for a recorded activation observation. If host telemetry is absent, omit it or enter `null`; the result must remain unknown, not inactive.
- With `caseLedger`, retain each exact fixture and output artifact, their SHA-256 digests, and each assertion's rubric ID, verdict, quoted evidence and separate grader votes. Attach reviewer corrections to their assertion and reviewer ID. A correct trigger and a failed assertion can coexist; a correction does not erase a disagreement. Record all cases reused for revision and require a fresh held-out evaluation. An exact fixture reused under a new ID is still ineligible. A different ID and digest establish only that exact reuse was not found in the supplied record, not that the case is independent or has passed.
- With `countCatches`, assign a stable ID to each distinct finding. A producer-found defect contributes one self-detected finding even if it is reported again; a new defect found only by an independent reviewer contributes one independent-review catch. These counts depend on declared attribution. No transcript collection is needed.

## Verify in the checkout

```sh
node --test test/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.test.mjs
```

The helper accepts local, synthetic records and does not run agents, Stata, models or host checks. The fixtures do not establish actual activation, recurrence in a live workflow, reviewer independence, delivery, monitoring, or release approval.
