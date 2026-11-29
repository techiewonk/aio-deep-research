# Transition telemetry coverage

A missing telemetry event is not evidence that someone abandoned a process. In this toy ledger, four unique visits yield three recorded starts. Of those three starts, one has a recorded completion, one has no recorded completion despite coverage, and one has unknown completion because its telemetry was dropped.

## Synthetic input

The unit is one synthetic journey over a single, ended observation window. A recorded predecessor makes that journey eligible for the next stage. Replays of the same journey/stage event count once. Coverage comes from a separate fixture declaration: logging works throughout the window except for journey `b` at `complete`. Do not infer coverage from the absence of an event. Rows are unordered; this fixture checks stage membership, not event timing or repeated attempts.

```transition-ledger-v1
{
  "events": [
    ["a", "visit"], ["a", "start"], ["a", "start"], ["a", "complete"],
    ["b", "visit"], ["b", "start"],
    ["c", "visit"], ["c", "start"],
    ["d", "visit"]
  ],
  "droppedTelemetry": ["b", "complete"]
}
```

| Transition | Eligible unique | Recorded next stage | Not recorded with coverage | Unknown due to telemetry |
| --- | --- | --- | --- | --- |
| Visit to start | 4 (`a`, `b`, `c`, `d`) | 3 (`a`, `b`, `c`) | 1 (`d`) | 0 |
| Start to complete | 3 (`a`, `b`, `c`) | 1 (`a`) | 1 (`c`) | 1 (`b`) |

The duplicate start for `a` increases neither the start count nor the completion denominator. Keep `b` in the latter denominator; `1/3` is the recorded completion share, not a completion probability or evidence that two journeys abandoned. The one covered visit without a start is an observed drop (`1/4`), not an explanation of why the journey did not advance.

## Acceptance checks

- **Original acceptance:** Replay the exact synthetic input and reconcile both stages. Separate the single dropped telemetry stage from the fully covered visit-to-start drop. Use only the covered drop to motivate the planned comparison below; the toy data estimate no effect.
- **Consolidated acceptance:** Verify duplicate removal and both eligible unique denominators, retaining the dropped transition as unknown rather than abandonment. The controlled hypothesis is not required for this narrower check.

```transition-hypothesis-v1
{
  "trigger": "visit->start",
  "hypothesis": "Clearer start instructions increase starts per eligible visit.",
  "assignment": "Randomize eligible journeys to unchanged or clearer instructions.",
  "holdFixed": ["rest of flow", "observation window", "logging"],
  "comparison": "Starts per assigned eligible journey by arm.",
  "gate": "Verify equivalent logging before interpreting the contrast.",
  "status": "planned-only",
  "effectEstimate": null
}
```

From the repository root, run `node --test test/transition-telemetry-coverage.test.mjs`. The tests verify the fixture's exact bytes before replay. They do not validate a live telemetry pipeline.
