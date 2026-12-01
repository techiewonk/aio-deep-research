# Replay a held citation worklist

Use the [local replay module](../scripts/check-held-citation-worklist.mjs) with recorded, version-qualified work IDs. Keep the source records with the receipt: row numbers are one-based positions in the supplied arrays, and the snapshot SHA-256 identifies the serialized inputs, not an authenticated source. The helper does not fetch references, verify scientific support, or establish that an index was searched.

## Inputs and decisions

- `rankLeadRoutes(routes)` takes `{lead, seed, via, reason}` rows. It emits one row per exact lead ID, retains all route records, and orders leads by descending distinct seed count, then ascending ID. Repeated routes from one seed do not increase rank.
- `deriveWorklist({asOfYear, works, sourceCoverage, references, similarity})` takes 2–64 `{id, year, field}` works and up to 256 reference rows. Use `null` for missing year, field, or citation role. Source reference rows are `{citing, cited, role}` and always point from citing to cited, even if encountered in a forward search. Similarity is an optional array of unordered ID pairs; it cannot double as a citation. The existing projection helper also bounds its input to 16 KiB per payload.
- List every in-scope branch as `{source, work, direction, status, reason}`. Use `forward` or `backward`, and `complete`, `unavailable`, `partial`, or `unqueried`. A complete branch has `reason: null`; give each other branch a reason code. An omitted branch is not evidence of zero results. Citation degrees are raw counts of accepted edges, not provider totals. The replay excludes unresolved endpoints and same-work loops, retaining duplicate rows as separate evidence for a single oriented edge. It does not identify same-author citations across different works.
- Shared references and co-citations are separate projections. Order each by descending number of distinct witnesses, then by the ascending pair of work IDs. A recorded citation role stays with its source row; neither frequency nor topology assigns a role. Publication age is the snapshot year minus the held publication year. Without a field-and-age benchmark, normalized metrics stay `null` and missing labels remain missing.
- `compareWorklistDegrees(before, after)` compares two derived receipts. Report raw degree deltas only for identical node sets and identical complete branch declarations. With changed or incomplete declared coverage, show the raw snapshot counts separately and leave trends `null`. Matching declarations establish comparability only within that recorded scope, not across unrecorded provider changes.
- `reconcileNetworkMap(input, {seed, held, clusterMethod})` checks provider declarations `{citing, cited, provider}` against the separate source reference rows. An exact match takes precedence; if only the reverse matches, reject the declaration and show the oriented source edge and reference rows. A declaration matched in neither direction remains `provider-only`, outside the citation graph. Record `{name, revision}` for the clustering method without claiming it ran.
- For the whole worklist, serialize the derived receipt as JSON. For only the directed citation layer, `exportCitationGraph(graph)` returns node-link JSON with `id` nodes, `source`/`target` edges, and coverage and exclusions in graph attributes. Similarity, rank projections and provider-only declarations stay in the full receipt or map, not in the citation layer.

## Source-checkout verification

From the checkout root, run:

```sh
node --test test/research-scholarly-search/scripts/check-held-citation-worklist.test.mjs
```

The first fragment separately replays route ranking, age and field gaps, and two neighborhood fixtures. The second separately replays changed-coverage comparisons, typed mapping, direction reconciliation, and node-link export. All observations use fictional library-design records. No live search, clustering run, PDF extraction, native rendering, or human assessment is implied.

## Claim-linked review worklists

`citationWorklist` joins exact claim IDs to held candidate keys and the exact query IDs that found them. It rejects out-of-scope candidates and ranks the rest by distinct title/claim word overlap, then key. A metadata-only hit remains a lead regardless of rank. A support proposal requires a supplied passage review tied to the claim, work revision and locator; the helper does not judge the passage. The annotated copy retains unsupported rows and is separate from the original. Subsection plans count existing keys once and propose only reviewed, scope-matching, unused keys for that subsection. An unmet minimum stays visible.

## Declared context seeds

`selectSeeds` chooses reports that add a declared context, preferring more new contexts, then supplied priority, then exact report ID. It selects at most one report per declared cohort and keeps the other reports' lineage in the worklist. This is a bounded rule, not an appraisal or independent confirmation of cohort identity.

## Collaboration counts

`collaborationCounts` adds full and fractional counts for distinct papers. The fractional method divides one unit per collaborative paper over its unordered author pairs. An exact duplicate contributes nothing and a conflicting author list fails reconciliation.

For directed citation topology, witnesses and comparable raw degrees, reuse [the worklist inputs and decisions](#inputs-and-decisions).
