# Guardrail stop and restoration evidence

This fictional local run changes the worker count of an in-memory toy queue. All times are integer seconds from the start of the fixture, and all windows are half-open. Nothing reads or changes live settings. From the repository root, run `node skills/research-experiment-execution/scripts/check-guardrail-restoration-evidence.mjs` to replay the bundled record with Node.js 22+.

## What the record shows

- The baseline has two workers and a retry limit of one. The intervention changes only the worker count from two to four, effective at second 20 in the planned intervention window `[20,40)`. The intervention window is not proof the setting stayed active until second 40. The observation window `[25,35)` is separate.
- The stop threshold is **at least five overdue jobs**. A seeded sample of six at second 30 triggers the stop decision. The record says to stop the experiment; it does not issue a stop or rollback command.
- The case stays open at the stop decision and after a baseline-matching settings readback at second 45. The independent queue probe must use that exact snapshot, follow the readback, fall in `[40,55)`, and show fewer than five overdue jobs. At second 48 the seeded probe reports one. This makes the evidence ready for review; it does not close the case or prove that any rollback ran. Missing, stale, or nonmatching evidence leaves restoration pending.

## Frozen synthetic records

The checker hashes each one-line payload as exact UTF-8 bytes, excluding the fences and line ending. The pins bind the fictional protocol and observations before parsing; they do not authenticate any real run.

```guardrail-plan
{"id":"toy-queue-r1","baseline":{"workers":2,"retryLimit":1},"proposed":{"workers":4,"retryLimit":1},"interventionWindow":[20,40],"observationWindow":[25,35],"restorationWindow":[40,55],"guardrail":{"metric":"overdue-jobs","operator":">=","threshold":5},"probe":"queue-health-r1"}
```

```guardrail-record
{"planId":"toy-queue-r1","intervention":{"effectiveAt":20,"settings":{"workers":4,"retryLimit":1}},"observation":{"at":30,"metric":"overdue-jobs","value":6},"readback":{"at":45,"snapshotId":"settings-r3","settings":{"workers":2,"retryLimit":1}},"check":{"at":48,"snapshotId":"settings-r3","probe":"queue-health-r1","metric":"overdue-jobs","value":1}}
```

## Acceptance checks

- **Original:** Verify the recorded effective change against the frozen settings and intervention window. Verify the seeded measurement against the separately pinned observation window and inclusive stop threshold. Review the restoration checkpoints in order: stop, matching settings, then fresh matching probe. No rollback action is available.
- **Consolidated:** Given the seeded breach, confirm that neither matching settings alone nor a passing probe alone is enough. Only their conjunction, tied to the same snapshot and ordered in the restoration window, produces evidence ready for review. No rollback is initiated.
