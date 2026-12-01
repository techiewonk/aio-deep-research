# Check held collection keys

Use `check-held-collection-keys.mjs` to compare a held collection selection with a held Better BibTeX item-to-citation-key snapshot. The checker retains one work per exact item key, plus a separate link for each selected collection membership. It does not contact a provider, execute evidence, sync collections, or write either input.

## Prepare two local snapshots

Use one library and the same selected cohort in both snapshots. Save the selected item keys, expected citation keys, and collection memberships independently of the export. In a separate file, record the literal item-to-citation-key pairs from the held export, plus any explicit per-item failures from that export attempt. Do not infer pairs from titles, copy expected keys into missing export rows, or record an item as failed without an explicit failure record.

The checker accepts the following version 1 JSON shapes. The export shape is a local key-map record, **not** a native Better BibTeX JSON or `.bib` parser. If the held material does not establish an item-to-key pair, the checker cannot verify it.

Selected-item snapshot (synthetic):

```json
{
  "schemaVersion": 1,
  "collections": [
    {"collectionKey": "Draft", "items": [{"itemKey": "ItemA", "citationKey": "Atlas:2025"}]},
    {"collectionKey": "Reading", "items": [{"itemKey": "ItemA", "citationKey": "Atlas:2025"}]}
  ]
}
```

Export snapshot (synthetic):

```json
{
  "schemaVersion": 1,
  "entries": [{"itemKey": "ItemA", "citationKey": "Atlas:2025"}],
  "failures": []
}
```

From the repository root, pass the independently recorded lowercase SHA-256 digest for each file, replacing the two pin placeholders:

```sh
node skills/research-bibliography-management/scripts/check-held-collection-keys.mjs selected.json SELECTED_SHA256 export.json EXPORT_SHA256
```

Pins apply to exact file bytes, including whitespace and newline style. Use regular files on trusted local storage. Each input may be at most 1 MiB of UTF-8 JSON. The checker accepts at most 128 collections, 512 distinct selected items, 4,096 memberships, and 512 export outcomes. IDs are case-sensitive ASCII tokens up to 96 characters: item and collection keys start with a letter or digit and can also contain `.`, `_`, and `-`; citation keys start with a letter and can also contain digits, `:`, `_`, and `-`. Duplicate JSON members, repeated memberships, conflicting item mappings, and duplicate or case-colliding citation keys within a snapshot are rejected.

## Read the result

- Exit `0` (`passed`): exact item/key pairs match. The example has one `works` row, two `memberships` rows, and one `matched` row.
- Exit `1` (`blocked`): the checker writes a report with findings. `stale-export-key` means the same exact item key has a different citation key, including a case-only change. `failed-item` requires an explicit `failures` entry. `omitted-item` means the selected item appears in neither export list. An unselected entry or failure is reported separately; a matching citation key on a different item never matches.
- Exit `2`: inputs or pins are invalid; no JSON report is emitted.

A pass checks only the recorded selection and export crosswalk. It does not establish library completeness, validate a native export, or prove that a provider operation succeeded.
