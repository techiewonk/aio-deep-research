# Held search yield and citation provenance

These offline checks use fictional records about library signage. They do not query indexes, establish evidence sufficiency, or verify technical support. From the source checkout root, run:

```sh
node --test test/research-scholarly-search/scripts/check-held-search-yield-and-citation-provenance.test.mjs
```

## Search yield ledger

See [Held search yield](held-search-yield.md#search-yield-ledger) for the bounded replay, its evidence gaps and its stop conditions.

## Syllabus interpretation

See [Held syllabus assignment evidence](held-syllabus-assignment-evidence.md#syllabus-interpretation) for raw counts, field denominators and co-assignment.

## Patent-family projection

See [Held patent-family projection](held-patent-family-projection.md#patent-family-projection) for the projection method. The frozen snapshot remains here.

```json patent-snapshot
{
  "schemaVersion": 1,
  "publications": [
    {"id":"sign-a","family":"sign-family"},
    {"id":"clip","family":"clip-family"},
    {"id":"tab","family":"tab-family"},
    {"id":"sign-b","family":"sign-family"},
    {"id":"stand","family":"stand-family"},
    {"id":"tray","family":"tray-family"}
  ],
  "citations": [
    {"citing":"clip","cited":"sign-a"},
    {"citing":"tab","cited":"clip"},
    {"citing":"sign-b","cited":"tab"},
    {"citing":"stand","cited":"tab"},
    {"citing":"tray","cited":"stand"}
  ]
}
```
