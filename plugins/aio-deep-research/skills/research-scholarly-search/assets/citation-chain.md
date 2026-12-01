# Synthetic citation-chain handoff

Freeze seed `S@final` and plan one round in each direction with two permitted indexes. Keep attempt state separate from the edge list. These IDs do not refer to real works.

| Traversal | Provider | Result | Recorded edge |
|---|---|---|---|
| Backward from `S@final` | Index A | Complete, one recorded edge | `S@final → B@v1` |
| Forward from `S@final` | Index A | Complete, one recorded edge | `F@final → S@final` |
| Forward from `S@final` | Index B | Partial, one edge retained | `F@final → S@final` |
| Backward from `S@final` | Index B | Unavailable | None verified |

After exact identity reconciliation, send `B@v1` and `F@final` to screening and retain both provider receipts for the edge from `F@final`. Keep the two Index B coverage limitations visible. Stop at the declared one-round bound; do not infer exhaustive coverage or that `F@final` affirms the seed's conclusions. A provider returning only `F@preprint` leaves that version relationship unresolved until checked.

This is a desk-check example, not a provider integration or a graph execution fixture.
