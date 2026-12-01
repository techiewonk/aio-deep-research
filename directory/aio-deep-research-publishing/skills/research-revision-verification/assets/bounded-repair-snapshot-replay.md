# Replay bounded repairs from held snapshots

The checker reviews supplied snapshot and check records; it does not apply a repair or execute a check.

## Held snapshots and repair cap

For `repairReplay`, supply the baseline, exact-key allowlist, required check IDs and cap, then append attempts with complete held snapshots, prior-snapshot pins and candidate-bound checks. Retain the checks and findings even on a scope-rejected attempt.

In the kite fixture, only `kite.md` may change and both `title` and `count` are required. Attempt one passes `title` and fails `count`, leaving the replay pending. Attempt two adds `other.md` and claims a passing `count`; the added key rejects that snapshot. At the two-attempt cap the result is `budget-exhausted`: the first candidate is retained, `count` stays open and both attempts’ check records remain in history. No rejected candidate is adopted.
