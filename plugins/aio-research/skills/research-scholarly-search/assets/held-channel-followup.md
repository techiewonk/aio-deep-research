# Reconcile held channel follow-ups

A follow-up receipt records reconciliation, not a harvest cursor or an approved follow-up.

## Ordered parent and row reconciliation

`replayChannelFollowup({ originals, followup })` takes exactly two held receipts, each with its `channel` and `rows`. First omit `followup` to get `parentSha256` for those receipts in their given order. A held follow-up declares that parent, an original `channel`, and its own `rows`. Each row declares `nativeId`, `namespace`, `identity`, and `version`. Only equal namespace, identity, and version link; titles are not a key. Both original receipts remain visible. The follow-up records `linked` and `appended` decisions with page-independent row locators; stale parents are rejected.

Use the [held byte and capture-pin contract](held-harvest-tombstone-replay.md#windowed-harvest) for these inputs.
