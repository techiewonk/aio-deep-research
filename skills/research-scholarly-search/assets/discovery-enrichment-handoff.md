# Hand off a dated discovery digest

Use a dated discovery digest to report what changed in two held search snapshots and what could actually be read. Keep discovery and excerpt review separate: a ranking reason describes why a metadata hit was surfaced, not why a statement is supported. A denied hit belongs in the digest, without a summary.

## Assemble the digest offline

1. Compare two overlapping, advancing snapshots with the [dated discovery checker](dated-discovery-delta.md). Retain the capture windows, ranks and recorded reasons, and the feed and page for each hit. Keep `new` and `revised` separate. For a revised work, retain the earlier and later version in the history. If the last held page has `hasMore: true`, mark the feed incomplete; the digest describes the held pages, not the complete result set.
2. For an approved, already-held copy, check the exact `(source, nativeId, version)` before using the text. Keep the independently recorded SHA-256 of the held source and use the `excerpt.mjs` helper from `research-evidence-extraction` to replay the approved span of UTF-8 text. Retain the source ID, digest, locator, zero-based Unicode code-point offsets (end exclusive), and exact excerpt receipt. Do not substitute another revision, even if the title is identical.
3. Keep the supplied enrichment line in a separate local review record. Bind the review to both snapshot pins, the exact work revision and the pinned excerpt receipt. A reviewer checks that the line is supported by the selected span and that its use is within the recorded access scope. Copy that line as reviewed; do not infer a summary from metadata or automatically assess claim support. A byte match does not establish source identity, permission, or entailment.
4. For a denied metadata-only hit, retain the recorded access state and reason. Leave the enrichment field absent: do not attach a line, excerpt, or summary. Keep denial separate from missing search coverage, and do not treat the digest as authorization to retrieve or share anything.

## Read the synthetic example

The held windows are May 3–9 and May 8–13, 2026. The baseline reached its terminal page. The current `tiles` feed stopped after page 1 with `hasMore: true`; partial coverage is still reported even though one enrichment line was reviewed.

| Bucket | Exact revision | Rank and reason | Access and enrichment |
| --- | --- | --- | --- |
| First seen | `toy-catalog/tile-approved/v1` | 1 · `title-match` | Approved held excerpt, line 2. Supplied line: “The synthetic tray example records two blue tiles.” |
| First seen | `toy-catalog/tile-denied/v1` | 2 · `category-match` | Denied: the held record grants metadata access only. No enrichment. |
| Revised | `toy-catalog/tile-revision/v2` | 3 · `category-match` | No access decision recorded for this version. History retains baseline v1 (May 7) and current v2 (May 10). |

With Node.js 22+, run the synthetic regression **from a repository checkout**:

```text
node --test test/research-scholarly-search/discovery-enrichment-handoff.test.mjs
```

The regression uses fixed pins for the two snapshots, held text, excerpt receipt, and review record. It composes the existing discovery and excerpt tools in a bounded fixture. It is not a bundled digest generator or a general-purpose review validator. It does not test live discovery, retrieval, permission verification, or semantic entailment.

## Dated shortlist and note reconciliation

`datedTriage` accounts for exact work-revision duplicates, out-of-window items, inaccessible items and the dated shortlist. A held note must match the revision and backlink. If a required note is missing or mismatched, the handoff remains open; no note is fabricated or probed on disk.

This is a shortlist-note receipt, not the approved excerpt review in [the discovery digest](#assemble-the-digest-offline).
