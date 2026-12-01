# Held scholarly coverage

All queries, identifiers and outcomes here are fictional. Replay records already held locally; do not resolve identifiers, visit metadata links or execute queries.

## DOI records and typed counts

See [DOI missingness and reference counts](held-typed-work-metadata.md#doi-missingness-and-reference-counts).

```json doi
[
  {"doi":"10.0000/fixture-kite","references":{"count":7,"capturedOn":"2026-03-01","metric":"outgoing-references-reported-by-index"},"links":["https://index.invalid/metadata/kite"]},
  {"doi":"10.0000/fixture-fold","funder":"Toy Paper Arts Fund","references":{"count":0,"capturedOn":"2026-03-02","metric":"outgoing-references-reported-by-index"},"links":[]}
]
```

## Language imports and the blocked archive

See [the bilingual worksheet](held-index-coverage-and-query-translation.md#cross-index-coverage-worksheet).

## Access fields and pagination

See [attributed access](held-typed-work-metadata.md#publication-indexing-and-attributed-access) and [pinned topic facet pages](held-native-work-facets.md#pinned-topic-facet-pages).

```json access
{"branches":[
  {"id":"paper","pages":[
    {"number":1,"cursor":null,"nextCursor":"paper-2","rows":[{"id":"work-11","title":"Toy kite folds","doi":"10.0000/fixture-kite","open_access":false,"authors":[{"id":"author-11","display_name":"A. Fold"}],"topics":["Folds"]}]},
    {"number":2,"cursor":"paper-2","nextCursor":null,"rows":[{"id":"work-12","title":"Toy ink swatches","doi":"10.0000/fixture-ink","authors":[{"id":"author-12","display_name":"A. Fold"}],"topics":["Pigments"]}]}
  ]},
  {"id":"pigments","pages":[{"number":1,"cursor":null,"nextCursor":"pigments-2","rows":[{"id":"work-12","title":"Toy ink swatches","doi":"10.0000/fixture-ink","authors":[{"id":"author-12","display_name":"A. Fold"}],"topics":["Pigments"]}]}]}
]}
```

## English and Chinese coverage

See [language and regional coverage](held-index-coverage-and-query-translation.md#language-and-regional-coverage).

```json languages
[
  {"id":"en-paper","language":"en","submitted":"paper kite","translationLanguage":"zh","translation":"纸风筝","expectedIds":["en-fold"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"en-shared","title":"Paper kite shapes","doi":"10.0000/fixture-shapes","version":"published"},{"id":"en-fold","title":"Toy kite folds","doi":"10.0000/fixture-kite","version":"published"}]}]},
  {"id":"zh-paper","language":"zh","submitted":"纸风筝","translationLanguage":"en","translation":"paper kite","expectedIds":["zh-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"zh-shared","title":"纸风筝的形状","doi":"10.0000/fixture-shapes","version":"published"},{"id":"zh-color","title":"纸风筝的颜色","doi":"10.0000/fixture-color","version":"published"}]}]}
]
```

## Regional collections and known results

See [regional coverage and sentinel interpretation](held-index-coverage-and-query-translation.md#language-and-regional-coverage).

```json regional
{"plannedCollections":["toy-pt-coast","toy-es-harbor","toy-es-river"],"queries":[
  {"collection":"toy-pt-coast","language":"pt","submitted":"pipas de papel","expectedIds":["pt-kite"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"pt-kite"},{"id":"pt-fold"}]}]},
  {"collection":"toy-es-harbor","language":"es","submitted":"cometas de papel","expectedIds":["es-kite"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"es-fold"},{"id":"es-color"}]}]}
]}
```

```json sentinels
{"plannedCollections":["toy-zh-city","toy-en-city","toy-zh-hills"],"queries":[
  {"collection":"toy-zh-city","language":"zh","submitted":"纸风筝的颜色","expectedIds":["zh-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"zh-shape"}]}]},
  {"collection":"toy-en-city","language":"en","submitted":"paper kite colors","expectedIds":["en-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"en-color"}]}]}
]}
```

## Provider substitution

See [provider substitution](held-route-coverage.md#provider-substitution).

```json substitution
{"freshFrom":"2026-03-01","requiredField":"publicationDate","attempts":[
  {"id":"toy-primary","role":"primary","supportedFields":["publicationDate"],"capturedOn":"2026-03-12","totalKind":"exact","reportedTotal":0,"pages":[{"number":1,"hasMore":false,"rows":[]}]},
  {"id":"toy-unsupported","role":"substitute","supportedFields":["title"],"capturedOn":null,"totalKind":"unknown","reportedTotal":null,"pages":[]},
  {"id":"toy-old-cache","role":"substitute","supportedFields":["publicationDate"],"capturedOn":"2026-02-14","totalKind":"unknown","reportedTotal":null,"pages":[{"number":1,"hasMore":false,"rows":[{"id":"toy-cached-kite"}]}]}
]}
```

## Patent family event timeline

See [recorded family events and ownership](held-patent-family-events.md#recorded-family-events-and-ownership).

```json patent
{"familyId":"toy-family-kite","publications":[
  {"id":"toy-pub-kite-a","familyId":"toy-family-kite","publishedOn":"2024-04-10"},
  {"id":"toy-pub-kite-b","familyId":"toy-family-kite","publishedOn":"2024-06-21"}
],"events":[{"id":"toy-event-kite-1","publicationId":"toy-pub-kite-b","eventOn":"2025-01-09","kind":"office-action-issued"}],
"ownership":{"publicationId":"toy-pub-kite-a","recordedOn":"2025-03-01","candidates":["Toy Fold Studio","Toy String Workshop"]}}
```
