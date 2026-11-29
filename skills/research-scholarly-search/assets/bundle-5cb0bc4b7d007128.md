# Held scholarly coverage

All queries, identifiers and outcomes here are fictional. Replay records already held locally; do not resolve identifiers, visit metadata links or execute queries. From the source checkout root run `node --test test/bundle-5cb0bc4b7d007128.test.mjs`.

## DOI records and typed counts

The missing funder is unknown, not evidence that funding was absent. The dated count is outgoing references reported by the index, not citations received. Provider links are metadata only and establish no passage support. For the separate typed aggregate, use the [held scholarly-index coverage worksheet](bundle-0752e6da9be30d7e.md): retain typed work and institution IDs and the conflicting alias; page 2 has not been observed.

```json doi
[
  {"doi":"10.0000/fixture-kite","references":{"count":7,"capturedOn":"2026-03-01","metric":"outgoing-references-reported-by-index"},"links":["https://index.invalid/metadata/kite"]},
  {"doi":"10.0000/fixture-fold","funder":"Toy Paper Arts Fund","references":{"count":0,"capturedOn":"2026-03-02","metric":"outgoing-references-reported-by-index"},"links":[]}
]
```

## Language imports and the blocked archive

The [bilingual worksheet](bundle-0752e6da9be30d7e.md) retains two sightings of one shared work and marks the blocked native archive unsearched. It checks a theme's verbatim text against a held page transcription, not a native PDF. The original PDF-page observation remains open: no PDF was inspected or extracted and no judgment about the theme was performed.

## Access fields and pagination

Use the held topic-facet checker for the native field mapping. Its normalized `false` means reported closed; normalized `null` means the provider field was absent. Neither indicates successful retrieval. The paper branch has two complete pages; the pigments branch has one observed membership and an outstanding cursor, not an exact final total.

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

Keep the original submitted string, the labeled fixture translation and the original-script titles. Compare UTF-8 bytes after decoding and re-encoding. Reconcile only on exact DOI and declared version: four sightings across two recorded queries yield three works, with two hits in each query. That is coverage of the fixture window, not index exhaustiveness.

```json languages
[
  {"id":"en-paper","language":"en","submitted":"paper kite","translationLanguage":"zh","translation":"纸风筝","expectedIds":["en-fold"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"en-shared","title":"Paper kite shapes","doi":"10.0000/fixture-shapes","version":"published"},{"id":"en-fold","title":"Toy kite folds","doi":"10.0000/fixture-kite","version":"published"}]}]},
  {"id":"zh-paper","language":"zh","submitted":"纸风筝","translationLanguage":"en","translation":"paper kite","expectedIds":["zh-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"zh-shared","title":"纸风筝的形状","doi":"10.0000/fixture-shapes","version":"published"},{"id":"zh-color","title":"纸风筝的颜色","doi":"10.0000/fixture-color","version":"published"}]}]}
]
```

## Regional collections and known results

Compare the held submissions and native hit sets against a predeclared collection plan and expected records. An omitted collection was unsearched, not empty. A missing sentinel in a held export is a coverage risk even when its terminal page was recorded. Do not interpret it as proof that the work is absent from the index.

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

Only the primary attempt has an exact zero and a recorded terminal page within the freshness window. The unsupported attempt has no result count. The fallback export predates the freshness cutoff, and its one observed row lacks the required publication date. Do not treat the fallback as equivalent coverage.

```json substitution
{"freshFrom":"2026-03-01","requiredField":"publicationDate","attempts":[
  {"id":"toy-primary","role":"primary","supportedFields":["publicationDate"],"capturedOn":"2026-03-12","totalKind":"exact","reportedTotal":0,"pages":[{"number":1,"hasMore":false,"rows":[]}]},
  {"id":"toy-unsupported","role":"substitute","supportedFields":["title"],"capturedOn":null,"totalKind":"unknown","reportedTotal":null,"pages":[]},
  {"id":"toy-old-cache","role":"substitute","supportedFields":["publicationDate"],"capturedOn":"2026-02-14","totalKind":"unknown","reportedTotal":null,"pages":[{"number":1,"hasMore":false,"rows":[{"id":"toy-cached-kite"}]}]}
]}
```

## Patent family event timeline

Link both toy publications and the prosecution event by exact recorded identifiers. Keep publication, event and ownership-record dates separate. The competing names are unresolved metadata; nothing here establishes an owner or legal status.

```json patent
{"familyId":"toy-family-kite","publications":[
  {"id":"toy-pub-kite-a","familyId":"toy-family-kite","publishedOn":"2024-04-10"},
  {"id":"toy-pub-kite-b","familyId":"toy-family-kite","publishedOn":"2024-06-21"}
],"events":[{"id":"toy-event-kite-1","publicationId":"toy-pub-kite-b","eventOn":"2025-01-09","kind":"office-action-issued"}],
"ownership":{"publicationId":"toy-pub-kite-a","recordedOn":"2025-03-01","candidates":["Toy Fold Studio","Toy String Workshop"]}}
```
