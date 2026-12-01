# Held scholarly-index coverage

These records use fictional transit research, invented numeric identifiers, and simulated index exports. Do not resolve the identifiers or run the queries. The saved translation is an input receipt, not a live rewrite. The page excerpt is a supplied fixture transcription with a page locator; this worksheet does not extract or authenticate PDFs.

## Cross-index coverage worksheet

Keep the submitted and captured query strings separate. A resume can append only the next page; hold a terminal attempt that fails its sentinel check without replacing earlier pages. Keep requests and individual summary outcomes in the batch ledger. A missing summary is not a provider-confirmed absence. When alias mappings disagree, retain all candidates and do not choose one.

```json pubmed
{
  "search": {
    "submitted": "\"Transportation\"[MeSH Terms] OR \"night bus\"[Title/Abstract]",
    "translation": "\"transportation\"[MeSH Terms] OR \"night bus\"[Title/Abstract]",
    "expectedIds": ["910000001", "910000002"],
    "pages": [{"number":1,"hasMore":true,"rows":[{"id":"910000001","terms":["Transportation"]}]}]
  },
  "resume": [
    {"number":2,"hasMore":false,"rows":[{"id":"910000003","terms":["Transportation"]}]},
    {"number":2,"hasMore":false,"rows":[{"id":"910000002","terms":[]}]}
  ],
  "aliases": [
    {"alias":"report-a","id":"910000001"}, {"alias":"report-b","id":"910000002"},
    {"alias":"shared-label","id":"910000001"}, {"alias":"shared-label","id":"910000002"}
  ],
  "batches": [
    {"id":"batch-1","requested":["910000001","910000002","shared-label"],"summaries":[{"id":"910000001","title":"Night bus signage"}]},
    {"id":"batch-2","requested":["910000002","910000004"],"summaries":[{"id":"910000002","title":"Stop maps"}]}
  ]
}
```

For each language export keep its source query and its translated query. Count a work once only on an exact shared identifier and version. A blocked native index is unsearched, with no result count. A theme citation must name the held export row, PDF label, one-based page and verbatim supplied excerpt.

```json bilingual
{
  "exports": [
    {"index":"en-toy","language":"en","native":"night bus AND sign","translated":"bus nocturno AND señal","rows":[{"id":"en-shared","exactId":"toy:shared","version":"published"},{"id":"en-only","exactId":"toy:en-only","version":"published"}]},
    {"index":"es-toy","language":"es","native":"bus nocturno AND señal","translated":"night bus AND sign","rows":[{"id":"es-shared","exactId":"toy:shared","version":"published"},{"id":"es-only","exactId":"toy:es-only","version":"published"}]}
  ],
  "blocked":{"index":"es-native-archive","language":"es","native":"mapa de parada","reason":"No fixture access entitlement"},
  "pdfPages":[{"index":"es-toy","id":"es-shared","pdf":"stop-signs-fixture.pdf","page":3,"text":"Señales de parada\nEl mapa marca la parada nocturna con un círculo.\nFin de la sección."}],
  "excerpts":[{"theme":"Stop markers","index":"es-toy","id":"es-shared","pdf":"stop-signs-fixture.pdf","page":3,"text":"El mapa marca la parada nocturna con un círculo."}]
}
```

The first held page is incomplete; the rejected terminal attempt does not add `910000003`. Only the repaired second page recovers both sentinels. The bilingual exports contain four sightings of three unique works. The blocked archive contributes no sightings, not a zero-result search. The two sightings of the shared work are retained. Compare the theme’s verbatim text with the held transcription only: the native PDF observation remains open, with neither extraction nor a judgment about the theme.

## Scholarly index coverage receipt

The work and institution deliberately share a numeric suffix. Keep the type prefix. Normalize publication and dated affiliation rows separately and do not treat a shared author label as a person ID. Page 1 advertises continuation; page 2 is not held. The aggregate can report one observed work, but must withhold an exact total for the window.

```json openalex
{
  "pages":[{"number":1,"hasMore":true,"rows":[
    {"id":"https://openalex.org/W910000001","title":"  Night bus signage  ","publication_year":2024,"affiliations":[
      {"institution_id":"https://openalex.org/I910000001","date":"2024-03-15","authorAlias":"A. Marker"}
    ]}
  ]}],
  "authorIds":["https://openalex.org/A910000001","https://openalex.org/A910000002"],
  "aliases":[{"alias":"A. Marker","id":"https://openalex.org/A910000001"},{"alias":"A. Marker","id":"https://openalex.org/A910000002"}]
}
```

## Translation and controlled-term export

Map each concept's MeSH and title/abstract alternatives to the second fixture dialect. The second dialect has no proximity operator: its AND replacement is broader and is not an equivalent translation. Check both sentinels against the rows actually held in each dialect. In the separate paginated import, page 2 still advertises continuation, so `910000001` can be counted once without claiming completeness. Two rows with matching titles but no exact PMID remain unlinked.

Use `mapConcepts` for the exact dialect forms. In `withoutControlledVocabulary`, a dialect that lacks a thesaurus also drops the mapped controlled heading; this is not equivalent coverage. Apply [route attempt semantics](held-route-coverage.md#route-roles-and-attempt-outcomes) without borrowing totals or sentinels across providers.

```json concepts
{
  "blocks":[
    {"id":"setting","mesh":"Transportation","freeText":["night bus"]},
    {"id":"aid","mesh":"Signs and Symbols","freeText":["stop map"],"proximity":{"terms":["tactile","map"],"distance":3}},
    {"id":"use","mesh":"Orientation","freeText":["wayfinding"]}
  ],
  "sourceExport":{
    "submitted":"(\"Transportation\"[MeSH Terms] OR \"night bus\"[Title/Abstract]) AND (\"Signs and Symbols\"[MeSH Terms] OR \"stop map\"[Title/Abstract] OR \"tactile map\"[Title/Abstract:~3]) AND (\"Orientation\"[MeSH Terms] OR \"wayfinding\"[Title/Abstract])",
    "ids":["910000001","910000002"]
  },
  "targetExport":{
    "submitted":"(CONTROLLED(\"Transportation\") OR TIAB(\"night bus\")) AND (CONTROLLED(\"Signs and Symbols\") OR TIAB(\"stop map\") OR (TIAB(\"tactile\") AND TIAB(\"map\"))) AND (CONTROLLED(\"Orientation\") OR TIAB(\"wayfinding\"))",
    "ids":["910000001","910000002","910000005"]
  }
}
```

```json controlled
{
  "expectedIds":[],
  "pages":[
    {"number":1,"hasMore":true,"rows":[{"id":"row-a","pmid":"910000001","title":"Night bus signage","terms":["Transportation"]},{"id":"row-b","title":"Stop map notes","terms":["Signs and Symbols"]}]},
    {"number":2,"hasMore":true,"rows":[{"id":"row-c","pmid":"910000001","title":"Night bus signage","terms":["Transportation"]},{"id":"row-d","title":"Stop map notes","terms":["Signs and Symbols"]}]}
  ]
}
```

From the checkout root run `node --test test/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.test.mjs`. The replay only checks held inputs. It does not attest to actual index coverage, live syntax support, identifier ownership, access entitlement or native PDF extraction.

## Held title blocks and screening receipts

In the held `kite-vocab-02` release, `Kite Labels` is a child of `Kite Storage`. The `Kite Storage` heading branch returns `parent` without explosion and `parent`, `child` with it. The independent abstract phrase branch (`Paper kites`) returns `unindexed`. Use `vocabularyBranches` for the three distinct branches. The two toy dialects encode title-only concept blocks; use `assessTranslation` to compare the exact forms. Removing the brace phrase delimiters changes the submitted constraint; the held draft also lacks `brace:eligible`. Either defect blocks handoff. `screeningExports` binds the corrected attempts’ exact submitted strings and held IDs, including sentinel sightings. Keep any supplied capture dates with their source attempt; this toy pair does not supply dates. The existing study-screening checker reconciles the two corrected records as declared links to one fixture report; the test checks the receipt's input digest, which binds the corrected export digests, IDs and links.

| Corrected terminal export | Exact submitted string | Held sentinel |
| --- | --- | --- |
| `square-final` | `("paper kites"[ti] OR pinwheels[ti]) AND ("blue labels"[ti] OR shelves[ti])` | `square:eligible` |
| `brace-final` | `TITLE({paper kites} OR pinwheels) AND TITLE({blue labels} OR shelves)` | `brace:eligible` |

The `brace-draft` variant removes the braces around `paper kites`. Both final export rows link to `kite-report` in the synthetic handoff.

The synthetic input digest binds a fixture handoff only. It does not record a screening decision, eligibility, authorization, or approval. Do not run or assume live support for these dialects.

## Language and regional coverage

Keep the original submitted string, the labeled fixture translation and the original-script titles. Compare UTF-8 bytes after decoding and re-encoding. Reconcile only on exact DOI and declared version: four sightings across two recorded queries yield three works, with two hits in each query. That is coverage of the fixture window, not index exhaustiveness.

Compare the held submissions and native hit sets against a predeclared collection plan and expected records. An omitted collection was unsearched, not empty. A missing sentinel in a held export is a coverage risk even when its terminal page was recorded. Do not interpret it as proof that the work is absent from the index.

In the regional variants `toy-pt-coast` finds `pt-kite`, while `toy-es-harbor` misses `es-kite` and `toy-es-river` was omitted. In the separate Chinese/English sentinel fixture, the city’s Chinese query misses `zh-color` while the English query finds `en-color`; `toy-zh-hills` was unsearched.

See [the original-script language inputs](held-scholarly-coverage.md#english-and-chinese-coverage) and [the regional and sentinel inputs](held-scholarly-coverage.md#regional-collections-and-known-results).

## Bounded held query revision

`reviseHeldQuery` compares two held attempts for the same plan query. It permits at most one new allowlisted synonym, reports exact old and new strings and reasons for rejected terms, and pins both held attempts. The sentinel can be reported restored only if absent before and present after. This is a held coverage comparison, not proof that the synonym caused the change or that search coverage is complete.
