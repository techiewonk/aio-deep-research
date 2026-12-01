# Check a held note round trip

Use `check-held-note-round-trip.mjs` to compare a pinned original note worklist against a pinned, already-returned worklist. It checks whether the return kept each note's text, exact page locator, and link to the same revision. A DOI is metadata, not a revision key: two revisions with the same DOI must remain separate.

## Prepare the worklists

Capture the original before interchange and the returned worklist independently from the held result. Keep the same stable local `revisionId` and `noteId` where the evidence establishes continuity. Do not derive revision IDs from DOIs, infer a locator from the publication's page range, or fill missing returned fields from the original. If a return cannot be mapped to a stable ID, this checker cannot establish continuity for that record. The worklists are local JSON records, not a native provider export format.

For example, this synthetic original has two notes on distinct revisions of a work with one DOI:

```json
{
  "schemaVersion": 1,
  "revisions": [
    {"revisionId": "kestrel-draft", "doi": "10.0000/synthetic-kestrel", "bibliographicPages": "40–52"},
    {"revisionId": "kestrel-revised", "doi": "10.0000/synthetic-kestrel", "bibliographicPages": "40–54"}
  ],
  "notes": [
    {"noteId": "margin-a", "revisionId": "kestrel-draft", "body": "Check the sample ledger.", "pageLocator": "p. 47"},
    {"noteId": "margin-b", "revisionId": "kestrel-revised", "body": "Check the revised heading.", "pageLocator": "pp. 49–50"}
  ]
}
```

The return uses the same shape and may reorder rows. `bibliographicPages` describes the revision as a whole and may be `null`; `pageLocator` points to the page or pages for a particular note. The original must contain at least one note, and every original note must have a locator. Record a lost returned locator by omitting `pageLocator` or setting it to `null`; neither passes. Values are compared as decoded JSON strings without trimming, DOI normalization, or page-range conversion. Notes must reference revisions in their own worklist.

## Run the check

From the repository root, pass independently recorded lowercase SHA-256 pins. Each pin covers the exact file bytes, including whitespace and line endings.

```sh
node skills/research-bibliography-management/scripts/check-held-note-round-trip.mjs original.json ORIGINAL_SHA256 returned.json RETURNED_SHA256
```

Use regular files on trusted local storage, not network-backed volumes or paths containing symlinks or junctions. Each UTF-8 JSON input is limited to 256 KiB, 256 revisions, 256 notes, and eight nested JSON containers. IDs are case-sensitive ASCII tokens of up to 64 characters (letters or digits first, then also `.`, `_`, `-`). DOI strings must be bare `10.` identifiers of at most 256 characters; each page field is limited to 128 characters and note text to 4,096, measured in UTF-16 code units. Unknown fields, duplicate JSON members (including equivalent escaped spellings), and duplicate revision or note IDs are invalid.

## Read the result

- Exit `0` (`passed`): all revision and note rows match by ID, regardless of row order.
- Exit `1` (`blocked`): a JSON report lists discrepancies by ID. `missing-page-locator` means the return lost the note-level locator, even if bibliographic pages are unchanged; `changed-page-locator` means it substituted different text. If a revision disappears and a surviving note now points to another retained revision with the same DOI, the report flags `missing-revision` and `merged-revision`. A missing revision without that evidence is still blocked, but not labeled a merge.
- Exit `2`: an input could not be read or failed pin or format validation; no JSON report is emitted.

The checker only reads the held files. It does not run an adapter, contact a provider, sync records, or assess whether note text supports a claim. A pass describes fidelity of the recorded worklists, not completeness of the export or correctness of its citations.
