# Replay held software prior art

Use local fictional receipts only. The helper does not fetch from or authenticate a repository host.

## Ranked repository query receipts

`softwarePriorArt({ queries, aliases })`: Supply query logs with `id`, `submitted` query, and `attempts`. Each attempt has a `channel`, `status`, `reason`, `hits`, `page`, and `total`. A complete attempt has a terminal page 1 (`number: 1`, `hasMore: false`, ordered `ids` matching the hits), an exact response total (`{ kind: "exact", value: … }`), and a `null` reason. A failed attempt has a reason, no hits, and `null` page and total. Each hit retains the channel-qualified `repository` ID, a `canonical` flag, a lowercase 40-hex `revision`, its 1-based `rank`, and a `rationale`. Use explicit `{ alias, id }` mappings to held canonical candidates. The ledger reuses the held coverage and alias checks; it merges only matching identities and revision pins, retains each original ranked sighting, and separates a held exact zero from a failed attempt. A recorded pin is not proof that the revision exists on a host.

See [what the emitted fingerprints cover](held-publication-trends.md#comparable-indexed-year-pairs).
