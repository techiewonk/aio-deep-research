# Evaluate held route coverage

These fictional attempts do not establish equivalent coverage or run a provider query.

## Route roles and attempt outcomes

Pass local `{ id, role, status, reason }` index cards to `planCoverage(cards, route)`. For an `intervention`, the fixture plans a clinical index and trial registry. An unsearched registry leaves registered but unpublished intervention work unchecked. For `education-mapping`, the fixture plans an education index and education archive; the trial registry is not part of that route. The card selection is a fixture rule, not evidence that the sources are sufficient for any real review.

`recordCoverageAttempts(held)` takes a held array of attempts with `provider`, exact `query`, `status`, `fallbackFor` (an earlier provider or `null`), `expectedIds`, `page`, `total`, and `leads`. Use the [held byte and capture-pin contract](held-harvest-tombstone-replay.md#windowed-harvest) for these inputs. The route cards are in-memory inputs and do not use that byte contract. In this bounded one-page replay:

- A `complete` attempt needs terminal `page: { number: 1, hasMore: false, ids: [...] }` and `total: { kind: "exact", value: ... }` matching the number of distinct held IDs. Sentinel recall is `found / expected`, or `null` when no sentinels were designated. An exact zero with missed sentinels is not a confirmed empty search.
- A `failed` attempt has `page: null`, `total: null`, `leads: []`, and a reason. Its count and recall are unknown. A complete empty fallback does not change that, and is not equivalent coverage.
- A `discovery-only` attempt also has no page or total. Give a reason and the held `leads` as native fixture IDs; they retain their actual provider and unverified identity status. The astronomy fixture keeps the ADS failure, the empty arXiv astro-ph fallback, and the Giiisp lead separate.

For proximity loss, use the [translation and controlled-term export](held-index-coverage-and-query-translation.md#translation-and-controlled-term-export). Compare the query strings and held sentinel sightings without interpreting a failed source as an empty export.

## Provider substitution

Only the primary attempt has an exact zero and a recorded terminal page within the freshness window. The unsupported attempt has no result count. The fallback export predates the freshness cutoff, and its one observed row lacks the required publication date. Do not treat the fallback as equivalent coverage.

See [the held substitution inputs](held-scholarly-coverage.md#provider-substitution).

## Proceedings venue-year coverage

`proceedingsProfile` retains individual sightings with independent track and version fields, even for two versions of the same work. An inaccessible venue-year is unsearched and has no observed count.

See [attempt semantics](#route-roles-and-attempt-outcomes) and [metadata replay](held-typed-work-metadata.md#publication-indexing-and-attributed-access).
