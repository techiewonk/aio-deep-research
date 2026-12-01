# Report held collection retrieval

Use `check-held-collection-retrieval.mjs` to see which requested items appear in a held retrieval attempt and which still need attention. It replays the [held collection key check](held-collection-keys.md) on the same two local version 1 snapshots. It does not retrieve anything, contact a provider, write either snapshot, or establish collection or library coverage.

## Replay a three-item example

Save this synthetic selection as `selected.json`. `Local01` belongs to two collections but counts as one requested item.

```json
{
  "schemaVersion": 1,
  "collections": [
    {"collectionKey": "Review", "items": [
      {"itemKey": "Local01", "citationKey": "Reed:2031"},
      {"itemKey": "Local02", "citationKey": "Loom:2032"},
      {"itemKey": "Local03", "citationKey": "Flint:2033"}
    ]},
    {"collectionKey": "Followup", "items": [
      {"itemKey": "Local01", "citationKey": "Reed:2031"}
    ]}
  ]
}
```

Save the recorded outcomes as `export.json`. An item belongs in `failures` only if there is an explicit failure in the held evidence. If neither outcome list mentions an item, leave it out of both.

```json
{
  "schemaVersion": 1,
  "entries": [
    {"itemKey": "Local01", "citationKey": "Reed:2031"},
    {"itemKey": "Local02", "citationKey": "Loom:2032"}
  ],
  "failures": [{"itemKey": "Local03"}]
}
```

From the repository root, replace each pin placeholder with the independently recorded lowercase SHA-256 digest of that file's exact bytes:

```sh
node skills/research-bibliography-management/scripts/check-held-collection-retrieval.mjs selected.json SELECTED_SHA256 export.json EXPORT_SHA256
```

Use regular files on trusted local storage. The key checker enforces the same input limits and rejects duplicate or ambiguous keys. The reporter also bounds the replay to 15 seconds and 4 MiB per output stream.

## Read the report

The example emits `status: "partial"` with `counts: {"requested":3,"retrieved":2,"failed":1,"omitted":0}` and `pending: [{"itemKey":"Local03","reason":"failed"}]`. Removing the failure row instead puts `Local03` in `pending` with reason `omitted`. The pending list is only a report: no retry or state change happens.

Counts are for distinct exact item keys in the request. A stale citation key still counts as a retrieved item, but remains a crosswalk finding and is not in `matched`. Unrequested entries and failures remain findings but do not affect counts or generate pending requests. The report retains both exact-byte pins, the selected works and membership links, the exact matches, and the key checker's findings.

- Exit `0`, `recorded`: no findings in these snapshots. This is not a coverage verdict, even if all requested items were recorded as retrieved.
- Exit `1`, `partial`: at least one requested item was retrieved and at least one is still pending. `blocked`: findings exist but that mix is absent.
- Exit `2`: invalid inputs or pins, or the local replay could not complete. No JSON report is emitted.
