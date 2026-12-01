# Keep typed edge evidence separate

From the checkout root, run the offline fixture with the checkout's Node.js runtime:

```text
node --test test/research-evidence-synthesis/scripts/check-owner-fit-typed-edges.test.mjs
```

## Base held snapshot

Curate inert synthetic records only. Fix the release and the number of distinct directed candidate pairs, not the number of references. For each pair preserve its endpoint IDs, coverage, unmapped endpoints and evidence IDs. Each unique evidence ID belongs to exactly one pair; retain type, locator, release, support/opposition and provisional/corroborated status even when it does not count. Supply the independently held lowercase SHA-256 of the UTF-8 `JSON.stringify([release, pairs, evidence])`, preserving array and field order. The receipt binds supplied records, not source bytes or review authority.

In the [base replay](theme-worksheet-and-interaction-snapshot.md#reference-backed-interaction-snapshot), there are six pairs and seven references. One pair has current corroborated support; keep provisional-only, opposed, stale, unmapped and unavailable cases distinct. Preserve both opposed records, quarantine the unmapped row and leave unavailable coverage unknown. Generic held support is not the typed count below, and none of these outputs demonstrates biological presence or absence.

## Typed example

The fixture supplies an invented plant-network snapshot with opaque labels and two distinct source records. The expected ledger is:

| Directed pair | Reviewed evidence type | Fictional locator | Counts as verified physical in the ledger? |
| --- | --- | --- | --- |
| Plant label A → Plant label B | Curated physical | Curated sheet, row 1 | Yes |
| Plant label A → Plant label C | Literature cooccurrence | Mention index, row 1 | No |

The expected physical count is **1 of 2 candidate pairs**, even though both pairs have corroborated support within their own evidence category. The same-pair case also keeps both types visible without letting cooccurrence make stale or provisional physical evidence count.

[`typedEdgeLedger`](../scripts/check-owner-fit-typed-edges.mjs) reuses the [held interaction snapshot check](theme-worksheet-and-interaction-snapshot.md#reference-backed-interaction-snapshot) for snapshot binding, pair coverage, evidence links and review status. The typed ledger adds `sourceSha256` to each evidence record and admits only `curated-physical` and `literature-cooccurrence`. A revision digest and locator identify the source anchor; the same anchor cannot stand for both types. `verifiedPhysicalCount` counts pairs once, only when a supported pair has mapped endpoints, available coverage, and current, corroborated, supporting curated physical evidence. Generic `supported` status is not a physical-interaction verdict.

This is a synthetic checkout replay, not a public database snapshot. The check does not retrieve a release, authenticate cited source bytes or review labels, establish a real physical interaction, or infer biological absence. A real public-snapshot demonstration would need a permitted held export and separately reviewed source records.
