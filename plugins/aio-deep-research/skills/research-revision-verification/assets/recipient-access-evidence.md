# Separate local bytes, recipient access and delivery

These are two distinct fictional access dialects. Neither contacts recipients, changes permissions, or proves delivery. See [review context and delivery](review-context-and-delivery.md) for the separate request, attempt and handback records.

## Dated grant and denial records

Use caller-supplied bytes of at most 1 MiB and retain the original records separately from the derived result.

Call `reviewRecipientDelivery(artifact, request, approval, observation)` with current artifact bytes and a request carrying `recipient` and lowercase SHA-256 `sha256`. Supply the prior approval record or `null`; the checker preserves it as evidence of what was recorded, not as authority for a new revision. The optional observation carries `recipient`, `sha256`, `origin`, `date` (`YYYY-MM-DD`), and `state` (`denied` or `granted`).

A relay is `relay-only`, even when it names the current recipient and digest. A direct record for a different recipient or digest remains `wrong-recipient` or `wrong-revision`. A dated denial bound to the matching artifact and intended recipient produces `failed-access` and no completed delivery. Even a bound access grant is only `access-recorded`, not verified receipt or completed delivery.

## Checked direct read versus relay

Call `classifyRecipientEvidence({ bytes, expectedSha256, recipient, observation })` with a held Buffer no larger than 1 MiB and opaque fictional recipient labels. The helper hashes the bytes. `observation` is `null` or has `{ kind, recipient, sha256, permitted, checked }` with `kind` of `relay` or `direct-read`. Keep the mismatched observation and its reason locally; do not rewrite it under the intended recipient or digest.

| Case | Expected observation |
| --- | --- |
| `1107e9` | A different steward's read of the exact current digest cannot confirm the intended steward's access. |
| `38dc61` | A read of an older copy is stale despite verified current local bytes. Only a permitted, checked direct-read declaration pinning both the recipient and the current digest matches this fixture. |
| `4d5df6` | Exact local bytes plus a relay assertion leave access and delivery unconfirmed. |

The shared consolidated check runs all three negatives separately for each case. Even `matching-fixture-observation` does not authenticate a recipient or establish delivery: delivery remains `unconfirmed` in every result.

A missing observation, unchecked or unpermitted direct read, or mismatched local bytes also leaves access unverified.
