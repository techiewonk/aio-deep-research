# Held-only search coverage

Keep the active search scope separate from already-staged metadata. An exact duplicate can contribute a provenance entry without contributing another study or extending coverage. This example uses only synthetic records and does not run a search.

## Frozen held scope

Declare scenario and layer pairs before checking coverage. A scenario without a matching in-scope study is **uncovered in this replay**, not a completed search with zero hits.

```json held-scope
{"schemaVersion":1,"scope":"held-only","scenarios":[{"id":"steady-link","layer":"physical"},{"id":"shared-channel","layer":"link"},{"id":"failover","layer":"link"}],"studies":[{"id":"toy-a","revision":"v1","title":"Toy signal study","scenario":"steady-link","layer":"physical","origin":"held-notes"},{"id":"toy-b","revision":"v1","title":"Toy scheduling study","scenario":"shared-channel","layer":"link","origin":"held-export"}]}
```

## Staged metadata (not in scope)

```json staged-metadata
{"schemaVersion":1,"source":"staged-index","studies":[{"id":"toy-a","revision":"v1","title":"Toy signal study","scenario":"steady-link","layer":"physical","origin":"staged-index"},{"id":"toy-c","revision":"v1","title":"Toy failover study","scenario":"failover","layer":"link","origin":"staged-index"}]}
```

Compare the exact study ID and revision, then check that the title, scenario and layer agree before merging origins. A conflicting record is not an exact duplicate; a different revision cannot lend its origin to the held revision.

| Scenario | Layer | In-scope study | Origins on the exact revision |
| --- | --- | --- | --- |
| `steady-link` | `physical` | `toy-a` `v1` | `held-notes`, `staged-index` |
| `shared-channel` | `link` | `toy-b` `v1` | `held-export` |
| `failover` | `link` | Uncovered | `toy-c` remains staged |

## Separate scope change

Record an explicit approval for the exact transition from `held-only` to `held-plus-staged`, naming the authorized source and binding the exact held and staged records by their SHA-256 pins. Verify that separate approval against its own independently supplied pin. Missing approval leaves the replay held-only; an invalid or mismatched approval is rejected. An approval from another snapshot or for a different source is not reusable.

With matching approval, the already-staged `toy-c` can contribute to coverage in a new replay. That replay does not fetch metadata, query an index, or authorize either action. Keep the original held-only result unchanged.
