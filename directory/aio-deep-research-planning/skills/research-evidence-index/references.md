# research-evidence-index references

Worked examples and method guides for the research-evidence-index skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="snapshot-replay"></a>

## Replay a held evidence index

From the source checkout in PowerShell, run the bundled fictional example:

```powershell
$work = (Resolve-Path skills/research-evidence-index/assets).Path
$pin = (Get-FileHash (Join-Path $work 'example-snapshot.json') -Algorithm SHA256).Hash.ToLowerInvariant()
node skills/research-evidence-index/scripts/query-evidence-index.mjs query $work example-snapshot.json $pin example-query.json
```

The command reads the [example snapshot](assets/example-snapshot.json) and [query](assets/example-query.json). It resolves the reviewed alias, returns both opposing located links, and reports the orphaned proof link without treating it as evidence. The toy record digest strings describe supplied records; the checker does not read their underlying artifacts. The example computes a fresh pin only for demonstration; for actual replay use an independently retained snapshot digest.

### Small versioned records

| Collection | Required fields and meaning |
|---|---|
| `projects` | `id`, `from`, `through`: inclusive as-of coverage. |
| `records` | `project`, `id`, `revision`, `kind`, `sha256`, `effectiveOn`, `assertedOn`; optional `supersedes` names an earlier revision of this same ID. |
| `aliases` | `project`, `alias`, exact `target` (`id`, `revision`), `reviewed`, `effectiveOn`; optional `expiresOn` is exclusive. A reviewed alias requires `reviewSha256`. |
| `links` | `project`, `id`, exact `from` and `to` references, `relation`, `effectiveOn`, `assertedOn`; optional `source` has `id`, `revision`, `locator`; optional `supersedes` names an earlier link in this project. |

Dates are calendar dates in `YYYY-MM-DD` format. Use stable lowercase IDs and exact revision tokens. Subject kinds are claim, construct, and conjecture. Evidence kinds distinguish source, code, dataset, run, table, proof, falsifier, and derivative. Link labels include empirical support, contradiction, claimed proof, derivation, run provenance, falsifier, code and association; use the exact hyphenated spellings from the [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-index/scripts/query-evidence-index.mjs). A locator is a supplied location within a versioned record, not a path for the checker to open. Evidence wording and authorization stay with the owning workflow.

For `query`, the request names `project` and `asOf`, and either `claim` (an exact `id` and `revision`) or `alias`. The view contains direct links only. An orphan endpoint, missing source record or missing provenance is reported as a finding, never included as support. A valid same-project successor marks the prior link superseded; an invalid successor does not retire valid evidence. Query requires both the asserted date and the effective date to be no later than the cutoff, and retains them separately in the result. It does not infer that an unlinked or absent record disproves a claim.

For `preview-add WORKSPACE SNAPSHOT SHA256 UPDATE UPDATE_SHA256`, supply a version 1 `research-evidence-update` containing `project`, `records`, `aliases`, and `links`. The update must belong to one known project. The result reports a candidate and backlinks without writing either input. Candidate and result digests cover compact key-ordered JSON without a trailing newline; input pins cover the exact supplied bytes. To adopt a candidate, the owner retains its bytes independently. The checker does not authorize that decision.

Both commands need a real absolute local directory and simple filenames with no path separators. The checker refuses symlinks or junction aliases, oversized snapshots or updates (256 KiB), oversized queries (4 KiB), duplicate JSON keys, invalid or branched histories, and ambiguous reviewed aliases. An unreadable or invalid request exits with status 2 and no result. A structured result is evidence of a local check, not a finding of scientific support or a permission grant.
