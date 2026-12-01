# Run an iterative experiment loop with budgets, stopping rules, and a promotion gate

Fast experiment loops (change, run, compare, repeat) find improvements quickly, and they also overfit to the evaluation set, chase noise, and run until the budget is gone. Set the loop's rules before the first iteration and record each iteration so the loop can be audited.

## Two loops

| Loop | Runs | Decides |
|---|---|---|
| Inner loop | One change at a time against a fixed development evaluation | Keep or discard the change |
| Outer loop | After a batch of inner iterations, or when the inner loop stalls | Whether the direction is working, what to try next, and whether to stop |

The outer loop is where a person (or a reviewing role) reads the iteration log, looks for patterns, and redirects. Do not let the inner loop change its own target, data split, or metric.

## Set before the first iteration

| Rule | Example |
|---|---|
| Target metric and direction | Validation macro-F1, higher is better |
| Development evaluation | Frozen validation split at a recorded revision; the test split is not used in the loop |
| Noise floor | Spread of the metric across 5 seeds of the unchanged baseline, for example ±0.6 points |
| Keep rule | Keep a change only if it improves the mean by more than the noise floor across the same seeds |
| Budget | At most 40 inner iterations or 30 GPU-hours, whichever comes first |
| Stall rule | Stop the inner loop after 8 consecutive discarded changes and run the outer loop |
| Stop rule | Stop when the target is met, the budget is spent, or two outer reviews find no promising direction |
| Promotion gate | See below |

## Record every iteration

For each iteration: an ID, the parent iteration, the single change made, the code and configuration revision, seeds, the metric values, the decision (keep or discard), and the reason. Use `research-run-comparison` to compare runs at the same step, and `research-checkpoint-resume` to restart from the last kept iteration. Discarded iterations stay in the log; they are part of the evidence.

## Promotion gate

A result leaves the loop and becomes a reported result only when all of these hold:

1. It clears the keep rule against the original baseline, not only against its parent.
2. It is rerun from a clean checkout at its recorded revision and reproduces within the noise floor (`research-result-reproduction`).
3. It is evaluated once on the held-out test split, which the loop never used. If the test result falls short of the development result by more than the noise floor, record the gap and treat the development gains as partly overfit.
4. The number of iterations tried is reported with the result, so readers can judge how much search produced it.
5. Any change to the target, split, or metric during the loop is recorded as a protocol deviation.

## Handoff

Return the loop rules, the full iteration log, the promoted result with its gate evidence, and the reason the loop stopped. Results that did not pass the gate remain exploratory.
