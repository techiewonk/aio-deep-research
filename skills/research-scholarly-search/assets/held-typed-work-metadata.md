# Preserve held work metadata types

These fictional metadata records do not attest to indexing, retrieval or passage support. Do not resolve their identifiers or visit metadata links.

## Publication, indexing and attributed access

`profileHeldMetadata(held)` accepts a provider, an optional stated indexing year (`indexingStartYear`, or `null`), `searches`, and `harvest`. Each search holds `id`, `language` (`tr` or `en`), exact `query`, and metadata `rows` with `nativeId`, `nativeTitle`, `publishedOn`, and `access: { state, locator }`. A repeated thesis ID within the same provider yields one metadata record, preserving the original title and both query sightings. Attach a held access-note locator for `accessible` or `inaccessible`; use a null locator for `not-checked`. These are recorded access states, not checks of the referenced text.

Each harvest observation names an existing `nativeId` and includes `harvestedOn` and its own locator. Keep that date separate from `publishedOn`. A publication before the stated indexing year is labeled `before-stated-indexing-year`; a later or undated index boundary does not prove indexing either. A hosted record alone is not an index entry.

A publication before the stated indexing year can still be a metadata match. Coincident display labels do not merge native IDs.

For the [native field mapping](held-native-work-facets.md#pinned-topic-facet-pages), normalized `false` means reported closed; normalized `null` means the provider field was absent. Neither indicates successful retrieval.

Use the [held byte and capture-pin contract](held-harvest-tombstone-replay.md#windowed-harvest) for these inputs.

## DOI missingness and reference counts

The missing funder is unknown, not evidence that funding was absent. The dated count is outgoing references reported by the index, not citations received. Provider links are metadata only and establish no passage support. For the separate typed aggregate, use the [held scholarly-index coverage worksheet](held-index-coverage-and-query-translation.md#scholarly-index-coverage-receipt): retain typed work and institution IDs and the conflicting alias; page 2 has not been observed.

See [the DOI fixture records](held-scholarly-coverage.md#doi-records-and-typed-counts).
