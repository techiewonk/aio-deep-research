# Audit what an exact revision invalidates

A change can stale dependent evidence without changing the dependent file. Use the [local fixture checker](../scripts/check-dependency-and-recipient-retests.mjs) with held revision records.

## Transitive scope and locator rechecks

The scoped byte checker can tell whether a cited file changed. The dependency audit also detects a changed input when its dependent file is byte-identical. Call `auditRevisionDependencies({ index, prior, current, checks })` on held records:

- Describe each indexed item as `{ id, owner, dependencies }` in dependency-first order. An input leaf with no check of its own has `owner: null`; every checked item names its current responsible owner. Keep the graph fixed across this comparison; a graph redesign requires a new index and fresh review outside this replay.
- Match the same item IDs in both snapshots. Each pin is `{ id, locator, sha256 }`. The caller supplies the pins; the helper does not open locators or inspect file bytes. For a move, preserve the ID, change the locator, and retain the old snapshot.
- An entry in `checks` is `{ id, scopeSha256, evidenceSha256, verdict }` with a `pass` or `findings` verdict. The helper reports a current scope derived from the item's locator, digest, owner and transitive dependency scopes. Keep earlier checks. Do not substitute a new scope in an old receipt: append a new record only after a fresh observation. A matching pass still waits for unresolved checked dependencies. `verified-on-held-records` describes these declarations, not independent verification.
- Limits: 32 indexed items, eight dependencies per item, and 64 check declarations, with at most one declaration per item and scope. Digests are lowercase SHA-256 hex.

| Case | Expected observation |
| --- | --- |
| `774d5a` | Amending the rule to count completed folds stales the figure and preregistration checks even though neither file changed. List both owners and require each fresh check separately. |
| `1c1ff1` | The unchanged guide page still cites the moved module's old locator; the room page stays current. |
| `f32903` | The two held topic questions stay fixed. Changing the fold query stales only its evidence and the joined report after the query itself is rechecked. Keep the room work current; require fresh evidence and report checks. |

## Affected pack scope case

Apply the [same scope audit](#transitive-scope-and-locator-rechecks) to the kite packet’s shared skill change. The shared input changes, staling both dependent packs, A and B; pack C has no dependency and does not change scope. A receipt for pack A only verifies A on held records. Each affected pack needs its own matching pass; even after A and B pass, unrelated and untested pack C stays `missing-check`, without a passing verdict.
