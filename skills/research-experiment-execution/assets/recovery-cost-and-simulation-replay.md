# Offline experiment records

This guide now points to four focused replays for fictional records. These checks do not release artifacts, authenticate reviewers, verify provider billing, or run a native simulator. The guides give expected fixture results, not receipts from a real run.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay the shared fixture.

## Disruption and recovery

Use the [digest-pinned timeline](export-recovery-evidence.md#digest-pinned-timeline) to distinguish suspected impact, export verification, checked consumer rebuilds, and preventive closure.

## Run cost

Use the [equal-split statement](run-cost-allocation.md#equal-split-statement) to reconcile integer charges before reporting allocated cost per usable output.

## Simulation precision and queue checks

- Use [feasibility and calibration](simulation-slot-precision.md#feasibility-and-calibration) to keep calibration separate from test and count only valid binary repeats for precision.
- Use [queue events and replications](capacity-one-queue-replay.md#events-and-replications) to replay a fixed event schedule, see what a cap stops, and estimate precision from per-run means.
