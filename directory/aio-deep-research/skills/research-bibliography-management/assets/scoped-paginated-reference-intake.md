# Preview a scoped reference library intake

Replay recorded, normalized Zotero-style responses from a single group before deciding which works belong in a bibliography. This preview reads only the pinned UTF-8 JSON bytes on stdin and writes a receipt on stdout. It does not fetch pages, retry rate limits, resolve work IDs, read native Zotero exports, open attachments, or change a library.

## Example: two captured pages and a rate limit

Save this synthetic batch as `batch.json` on trusted local storage. Use Node.js 22 or later, and pass the independently recorded lowercase SHA-256 of the exact saved bytes. The command uses a shell that supports stdin redirection (e.g. Bash or `cmd.exe`).

```sh
node skills/research-bibliography-management/scripts/check-scoped-paginated-reference-intake.mjs BATCH_SHA256 < batch.json
```

```json
{
  "schemaVersion": 1,
  "groupId": "fixture-group",
  "collections": ["reading", "notes"],
  "mappings": [{"source":"reading","target":"target-r"},{"source":"notes","target":"target-n"}],
  "library": [{"itemKey":"held-01","workKey":"atlas","edition":"draft"}],
  "responses": [
    {"status":200,"cursor":null,"nextCursor":"next","items":[
      {"itemKey":"published-01","workKey":"atlas","edition":"published","collections":["reading"],"tags":["Review"],"annotations":["note-01"]}
    ]},
    {"status":200,"cursor":"next","nextCursor":"unread","items":[
      {"itemKey":"published-01","workKey":"atlas","edition":"published","collections":["reading","notes"],"tags":["Proof"],"annotations":["note-01"]}
    ]},
    {"status":429,"cursor":"unread"}
  ]
}
```

The receipt marks paging `partial` after two captured pages and retains `unread` as the pending cursor. It reports both memberships and both literal tags for `published-01`, and links `note-01` only to that item and edition. The work is an `edition-conflict` with the distinct incoming and existing item references retained. No existing work is a deletion candidate: `deletionAssessment` is always `not-performed`.

## Supply and interpret a batch

- `groupId` identifies one recorded group. Declare all source collections in `collections`; only sources in `mappings` are in scope. For a single-collection preview, pass one mapping. Unselected rows and memberships are omitted. Tags and annotations belong to the item in a selected row, not to an individual collection edge.
- Use explicit reviewed `workKey` and `edition` IDs. Source and existing-library `itemKey` values are separate namespaces. Matching is exact and case-sensitive. A repeated source item adds observed in-scope memberships, tags and annotations without duplicating identical observations. The same source item key cannot change work or edition, and an annotation ID cannot point to two source items.
- Start the `responses` sequence with a successful page at `cursor: null`. Each subsequent response must match the preceding `nextCursor`. A final 429 consumes no page and leaves its cursor pending. An unrecorded continuation also leaves the batch `partial`; `captured-complete` means only that the last recorded page declares no continuation.
- The receipt has one decision per selected work: `candidate-addition` for an observed edition not in the held library, `already-present` for an exact work/edition match, and `edition-conflict` when the work has multiple declared editions across the scoped input and held library. Conflict rows are not additions. Review the `items` array for membership and annotation lineage even when the work is already present or has a conflict. These are observations, not write instructions.
- The input limit is 64 KiB, eight recorded responses, 32 item rows per page, 16 collections and mappings, 128 existing library rows, 32 tags and 16 annotations per item. IDs, tags, and cursor tokens start with an ASCII letter or digit and may also contain `.`, `_` or `-`, with at most 96 characters. Unknown fields, ambiguous JSON, inconsistent cursor chains, and pin mismatches are rejected. Exit `0` means a preview was produced, not that the capture was complete or conflict-free; exit `2` means no preview was issued.

To run the acceptance replay from a source checkout: `node --test test/research-bibliography-management/scripts/check-scoped-paginated-reference-intake.test.mjs`.
