# Review changes to skill obligations

Track obligations, declared fixture checks and formatting separately. These records do not authenticate a reviewer, demonstrate policy compliance, or establish release readiness.

## Marker obligations and reference relocation

The skill replay uses explicit `STOP`, `OUTPUT`, and `REF` markers with stable IDs. A moved reference needs identical old and new content bytes and a relocation record binding its ID, paths, content digest, and both skill digests. Formatting checks the local marker syntax only. Keep the per-entry ledger even when its overall result is blocked. A synthetic relocation record is not human approval or proof of release readiness.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Skill change ledger | A shorter skill moves a pinned reference but removes a mandatory stop. The move is accepted, the stop is blocked, and formatting stays green. | Restoring the stop changes the obligation disposition, not formatting. Stale relocation observations or changed reference bytes keep the move unverified. |

## Competing proposals and exact check subjects

`skillLedger` keeps the candidate and preimage pins and competing proposals by target. Selecting both `narrow` and `broad` for the trigger causes a collision. Selecting only `narrow` retains its preimage, the unselected alternative and the named `kite-narrow` fixture. A check must uniquely match both the candidate-bound change subject and that fixture. Without it, the selected proposal is `missing-check`; with it, the selected proposal is `verified-on-fixture`, while the other stays `unselected`.

In a separate case, the trigger edit has a matching check but the changed output has none. In both cases, reuse the [marker obligations](#marker-obligations-and-reference-relocation): the byte-identical reference move is accepted, the removed stop is blocked, and formatting still passes. A correct declaration does not run a check.
