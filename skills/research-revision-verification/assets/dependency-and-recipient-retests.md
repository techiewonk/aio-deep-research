# Local revision review fixtures

These exercises use a fictional paper-folding workshop. From the source checkout, run:

```sh
node --test test/research-revision-verification/dependency-and-recipient-retests.test.mjs test/research-revision-verification/scripts/check-query-iteration-and-claim-replay.test.mjs
```

Original and consolidated observations run separately. The case IDs below match the prefixes in the test output. None of these exercises initiates a search, review, access check, transfer, or permission change.

## Record what a change invalidates

| Case | Replay |
| --- | --- |
| `774d5a` | [Transitive scope and locator rechecks](revision-dependency-invalidation.md#transitive-scope-and-locator-rechecks) |
| `1c1ff1` | [Transitive scope and locator rechecks](revision-dependency-invalidation.md#transitive-scope-and-locator-rechecks) |
| `f32903` | [Transitive scope and locator rechecks](revision-dependency-invalidation.md#transitive-scope-and-locator-rechecks) |
| `2ddbf6` | [Workshop spare card replay](query-iteration-and-claim-replay.md#workshop-spare-card-replay) |

## Hand off one retest without dropping its rival

[Single-factor retest and open rival](rival-preserving-retest-handoff.md#single-factor-retest-and-open-rival)

## Keep local bytes, recipient access, and delivery distinct

[Checked direct read versus relay](recipient-access-evidence.md#checked-direct-read-versus-relay)
