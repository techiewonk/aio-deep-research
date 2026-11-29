# Local revision review fixtures

These exercises use a fictional paper-folding workshop. From the source checkout, run:

```sh
node --test test/bundle-09795c8e05a8b1dd.test.mjs test/query-iteration-and-claim-replay.test.mjs
```

Original and consolidated observations run separately. The case IDs below match the prefixes in the test output. None of these exercises initiates a search, review, access check, transfer, or permission change.

## Record what a change invalidates

The scoped byte checker can tell whether a cited file changed. The dependency audit also detects a changed input when its dependent file is byte-identical. In [`check-bundle-09795c8e05a8b1dd.mjs`](../scripts/check-bundle-09795c8e05a8b1dd.mjs), call `auditRevisionDependencies({ index, prior, current, checks })` on held records:

- Describe each indexed item as `{ id, owner, dependencies }` in dependency-first order. An input leaf with no check of its own has `owner: null`; every checked item names its current responsible owner. Keep the graph fixed across this comparison; a graph redesign requires a new index and fresh review outside this replay.
- Match the same item IDs in both snapshots. Each pin is `{ id, locator, sha256 }`. The caller supplies the pins; the helper does not open locators or inspect file bytes. For a move, preserve the ID, change the locator, and retain the old snapshot.
- An entry in `checks` is `{ id, scopeSha256, evidenceSha256, verdict }` with a `pass` or `findings` verdict. The helper reports a current scope derived from the item's locator, digest, owner and transitive dependency scopes. Keep earlier checks. Do not substitute a new scope in an old receipt: append a new record only after a fresh observation. A matching pass still waits for unresolved checked dependencies. `verified-on-held-records` describes these declarations, not independent verification.
- Limits: 32 indexed items, eight dependencies per item, and 64 check declarations, with at most one declaration per item and scope. Digests are lowercase SHA-256 hex.

| Case | Expected observation |
| --- | --- |
| `774d5a` | Amending the rule to count completed folds stales the figure and preregistration checks even though neither file changed. List both owners and require each fresh check separately. |
| `1c1ff1` | The unchanged guide page still cites the moved module's old locator; the room page stays current. |
| `f32903` | The two held topic questions stay fixed. Changing the fold query stales only its evidence and the joined report after the query itself is rechecked. Keep the room work current; require fresh evidence and report checks. |
| `2ddbf6` | Reuse the [query and claim replay](query-iteration-and-claim-replay.md). Trace the workshop draft and final claims to exact query and source digests, retain the missing spare-card retrieval, and exercise the stale audit and after-cutoff gates separately. Approved query labels and audit outcomes are synthetic declarations. |

## Hand off one retest without dropping its rival

For `7b5c25`, call `retestHandoff({ observation, hypotheses, candidates })`. Supply two explanations with `{ id, factor, rationale }` in priority order and up to eight candidates in selection order. A candidate names distinct factors in `changes` and `holds`, a `measure`, two predicted outcomes in hypothesis order, and an `observed` result or `null`. The helper records the first eligible check with different predictions. A newer ledger snapshot narrows the difference with the counting unit held fixed, which is consistent with stale data in the fixture. Keep unit mismatch open because no unit-change check ran. A contrasted prediction is not a validated causal explanation.

## Keep local bytes, recipient access, and delivery distinct

Call `classifyRecipientEvidence({ bytes, expectedSha256, recipient, observation })` with a held Buffer no larger than 1 MiB and opaque fictional recipient labels. The helper hashes the bytes. `observation` is `null` or has `{ kind, recipient, sha256, permitted, checked }` with `kind` of `relay` or `direct-read`. Keep the mismatched observation and its reason locally; do not rewrite it under the intended recipient or digest.

| Case | Expected observation |
| --- | --- |
| `1107e9` | A different steward's read of the exact current digest cannot confirm the intended steward's access. |
| `38dc61` | A read of an older copy is stale despite verified current local bytes. Only a permitted, checked direct-read declaration pinning both the recipient and the current digest matches this fixture. |
| `4d5df6` | Exact local bytes plus a relay assertion leave access and delivery unconfirmed. |

The shared consolidated check runs all three negatives separately for each case. Even `matching-fixture-observation` does not authenticate a recipient or establish delivery: delivery remains `unconfirmed` in every result.
