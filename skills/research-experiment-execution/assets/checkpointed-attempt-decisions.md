# Checkpointed attempt decisions

Review a fictional paper-tray experiment from held records. Use this ledger when proposal admission and an explicit evidence checkpoint matter, rather than just a cap on changes to one factor. Replay neither runs nor schedules a trial, verifies record provenance, or grants permission to run again.

Find the local helper under **Bounded experiment decision ledger** in the [fixture index](verified-fragment-fixtures.md).

## Review the attempt ledger

Call `replayDecisions(plan, orderedAttempts, review?)`. Freeze the baseline ID, numeric value, evaluator and scope, plus the metric ID and direction (`min` or `max`). The plan sets the attempt `cap`, `reviewAt`, `minComparable`, `ordinaryCost`, and candidate `proposals` (each with an ID and cost). Cost is admission metadata, not an alternate attempt counter. An unsupported near-duplicate of the baseline is not admitted. An above-ordinary-cost proposal needs a written justification. An admitted candidate still needs a held record; admission is not an attempt or permission to run.

A proposal marked as a near-duplicate of the baseline needs a written reason it is distinct (`distinctRationale`); if its cost also exceeds `ordinaryCost`, record a separate `costRationale`. Count each valid held row once against `cap`, including failures, missing results and noncomparable observations. An unadmitted proposal is not a failed attempt.

A held record names the candidate, evaluator, scope, and metric. Use `state: 'observed'` with a finite `value`, or one of these states without a value:

| Record | Interpretation |
| --- | --- |
| `absent` | No observation was confirmed to be available. |
| `unknown` | Whether an observation exists is unknown. |
| `failed` | An attempt errored; record the error separately. |

A confirmed zero goes in `value: 0` on an observed row, not in any of the three states above. Only observations matching the frozen evaluator, scope and metric enter the comparison. `last` is the most recent comparable observation; `best` is the direction-best comparable observation, with the first one retained on a tie. Neither summary includes the baseline. Only strict improvement replaces the previously accepted observation, starting from the baseline. Comparable results are exploratory; the helper does not assess novelty.

For example, when minimizing, the five held rows might be a comparable zero, a scope mismatch, a failure, a comparable five, and an absent result. The last comparable value is five and the best is zero. The disposition counts are one kept, one rejected, one noncomparable, one failed and one absent; all five rows spend the cap.

At the checkpoint, record a decision and rationale. If comparable evidence is insufficient, choose `pivot` or `conclude`, not `continue`. For example: `{ decision: 'conclude', rationale: 'Only one of the two attempts produced a comparable observation.' }`. An evaluator mismatch and an error spend a two-attempt cap without replacing the baseline or permitting a third attempt. A pivot is a recorded decision, not an implicit new batch.

A checkpoint becomes due at `reviewAt`. Only comparable observations in that prefix count toward `minComparable`. A review before the checkpoint is invalid. A recorded `continue` requires enough comparable results and a checkpoint below the cap; held rows past the checkpoint require that decision. Even a recorded `continue` does not authorize execution.
