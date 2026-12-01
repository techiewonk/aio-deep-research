# Cross-index concept-grid replay

This is an offline worksheet. The indexes, access decisions, dates, review decisions and results are synthetic. “Executed” means a completed attempt **in the held fixture**, not a live provider call. Replay checks the saved records, not the behavior of any real index or the quality of its coverage.

## Draft and review

| Required concept | Title phrase | Alternative title word |
| --- | --- | --- |
| Transit setting | night bus | paratransit |
| Stop aid | tactile map | wayfinding |

Use OR within a concept and AND between concepts. The review checks both alternatives, phrase boundaries, title scope and Boolean grouping. The square-index draft uses postfix `[ti]` per term and double quotes for phrases. The brace-index draft applies `TITLE(...)` to each concept group and uses braces for exact phrases. These are fixture dialects; verify syntax and expansion separately before using a real interface. Review the draft before recording an attempt. Do not treat a drafted translation as a provider-returned rewrite.

```json worksheet
{"protocolRevision":"transit-grid-r1","concepts":[["night bus","paratransit"],["tactile map","wayfinding"]],"reviewedDrafts":[{"id":"square-r1","provider":"Synthetic Square Index","access":"permitted","query":"(\"night bus\"[ti] OR paratransit[ti]) AND (\"tactile map\"[ti] OR wayfinding[ti])"},{"id":"brace-r1","provider":"Synthetic Brace Index","access":"permitted","query":"TITLE({night bus} OR paratransit) AND TITLE({tactile map} OR wayfinding)"}],"sentinel":{"queryId":"square-r1","recordId":"square:sentinel"},"notRun":{"id":"archive-r1","provider":"Synthetic Archive Index","access":"inaccessible","reason":"No entitlement in the fixture."}}
```

## Held attempts

Retain the exact submitted strings, filters, date, terminal-page markers and index-specific IDs. The archive only has an unexecuted scope note in the export's required `query` field; there is no reviewed translation or submission for it. Its recorded state is `skipped` (not run), with no date or pages and an unknown count.

```json square-export
{"schemaVersion":1,"kind":"search-export","protocolRevision":"transit-grid-r1","queries":[{"id":"square-r1","provider":"Synthetic Square Index","query":"(\"night bus\"[ti] OR paratransit[ti]) AND (\"tactile map\"[ti] OR wayfinding[ti])","filters":"","executedOn":"2026-02-04","status":"complete","totalKind":"exact","reportedTotal":2,"expectedIds":["square:sentinel"],"pages":[{"number":1,"recordIds":["square:sentinel"],"hasMore":true},{"number":2,"recordIds":["square:overlap"],"hasMore":false}]}]}
```

```json brace-export
{"schemaVersion":1,"kind":"search-export","protocolRevision":"transit-grid-r1","queries":[{"id":"brace-r1","provider":"Synthetic Brace Index","query":"TITLE({night bus} OR paratransit) AND TITLE({tactile map} OR wayfinding)","filters":"","executedOn":"2026-02-04","status":"complete","totalKind":"exact","reportedTotal":2,"expectedIds":[],"pages":[{"number":1,"recordIds":["brace:overlap","brace:local"],"hasMore":false}]}]}
```

```json archive-export
{"schemaVersion":1,"kind":"search-export","protocolRevision":"transit-grid-r1","queries":[{"id":"archive-r1","provider":"Synthetic Archive Index","query":"Planned title search for both concept blocks (not submitted)","filters":"","executedOn":null,"status":"skipped","reason":"No entitlement in the fixture.","totalKind":"unknown","reportedTotal":null,"expectedIds":[],"pages":[]}]}
```

## Import and reconcile

Join the held IDs to the reviewed identity worklist. Only `square:overlap` and `brace:overlap` share an exact fixture identifier and declared version. Retain both sightings; count the work once. Neither the sentinel nor the other local hit is a duplicate.

```json identity-worklist
{"schemaVersion":1,"records":[{"id":"square:sentinel","title":"A tactile map for a night bus stop","year":2025,"version":"published"},{"id":"square:overlap","title":"Night bus wayfinding cards","year":2025,"version":"published","doi":"10.0000/toy-transit-overlap"},{"id":"brace:overlap","title":"Night bus wayfinding cards","year":2025,"version":"published","doi":"10.0000/toy-transit-overlap"},{"id":"brace:local","title":"Paratransit wayfinding signs","year":2026,"version":"published"}]}
```

| Index | Coverage | Raw rows | Unique within index | New canonical IDs in this import order |
| --- | --- | ---: | ---: | ---: |
| Square | Held attempt complete; sentinel observed | 2 | 2 | 2 |
| Brace | Held attempt complete | 2 | 2 | 1 |
| Archive | Not run; no entitlement | Unknown | Unknown | Not imported |

The permitted imports yield **4 raw rows, 1 duplicate sighting and 3 unique IDs**: `square:sentinel`, `square:overlap`, `brace:local`. This is not a count across all three indexes.

From the checkout root, run `node --test test/research-scholarly-search/cross-index-concept-grid-replay.test.mjs`. The replay uses the existing search-export and bibliography identity checkers. It checks independent SHA-256 pins on each JSON line (excluding the fence delimiters and line terminator) and the exact search receipt bytes, then checks the worksheet bindings and reconciled IDs. A stale pin, changed submission, missing sentinel or inconsistent identity must be reviewed instead of being counted. The archive's expected nonzero search-check exit means incomplete coverage, not a zero-result search.

## Held import and selection

The [local replay helpers](../scripts/check-concept-grid-discovery-and-channel-signal-replay.mjs) also take held rows directly. This receipt is separate from the transit export worksheet above.

1. Record a grid revision (`id`), its concepts, and one reviewed `translations` entry per planned index. Keep the exact query string. For a bilingual grid, record the query's `language` and `kind` (`native` or `translated`); these describe the query, not its hits. A planned query is not a submission.
2. Pass the grid, recorded attempts, and ordered selected IDs to `discoveryReceipt`. Bind each attempt to its exact index and query. Declare it `held` for a complete recorded import, `partial` for received rows with a known missing portion, `failed` for an unsuccessful attempt, or `unsearched` for an index not run. Give a reason for each noncomplete attempt. Received rows support counts for that import, not provider-wide totals. `failed` and `unsearched` have no imported rows and unknown counts, not zero.
3. Keep each native ID. Merge only on a shared reviewed identity and declared version. Keep unknown or differing versions separate, and report ambiguity when one identity spans retained rows. Multiple distinct `aliasCandidates` leave the row separate and the conflict unresolved. `newUniqueCount` credits the first import of each retained work; it depends on import order.
4. Each retained ID is the JSON string for its first `[index, nativeId]` pair. Rank by distinct contributing indexes, breaking ties in import order, not by relevance or evidence quality. Select exact retained IDs only; the selection preserves requested order, ranks, query bindings, and memberships.

The garden replay imports Square `sq-1` and `sq-2` and Brace `br-1` and `br-2`: four rows, three retained. `sq-1` and `br-1` have the same identity and version; `br-2` has no declared version and stays separate. Quartz failed and its count is unknown. The selected IDs are `["Square","sq-1"]` (rank 1) and `["Brace","br-2"]` (rank 3).

### Toy sentinel comparison

Pass two exact held query strings, their recorded IDs, and the expected sentinel to `compareSentinel`. The toy PMID example changes MeSH and free-text grouping: one held list contains the sentinel and the other misses it. The helper compares strings and list membership; it does not evaluate syntax, reproduce live PubMed behavior, or verify entitlement or coverage.

From the checkout root, run `node --test test/research-scholarly-search/concept-grid-discovery-and-channel-signal-replay.test.mjs` to replay these synthetic cases offline.
