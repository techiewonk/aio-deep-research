# Bounded experiment decision ledger

Replay held paper-tray counts and shared-token examples before making a review decision. The [local helper](../scripts/check-bounded-experiment-decision-ledger.mjs) only interprets fictional records and computes a toy activation trace. It does not launch or schedule an experiment, verify receipt provenance, or grant permission to run another attempt.

From the repository checkout, run:

```sh
node --test test/research-experiment-execution/scripts/check-bounded-experiment-decision-ledger.test.mjs
```

## Review the attempt ledger

See [checkpointed attempt decisions](checkpointed-attempt-decisions.md#review-the-attempt-ledger).

## Replay a discrete sweep

See [seeded cost-constrained sweep](seeded-cost-constrained-sweep.md#replay-a-discrete-sweep).

## Check the neutral toy trace

See [neutral toy resource-sharing replay](neutral-token-sharing-replay.md#check-the-neutral-toy-trace).
