# Check a dated discovery delta

Use the [local checker](../scripts/check-dated-discovery-delta.mjs) to compare two held metadata snapshots for overlapping date windows. It reports first-seen and revised native IDs, records why they ranked, and shows where the capture stopped. It does not contact providers, fetch papers, infer summaries, or edit the snapshots.

## Prepare and check the snapshots

Keep each snapshot's exact bytes and record its lowercase SHA-256 independently at review time. Pass those recorded digests rather than recalculating them from files you no longer trust. From the project root, substitute your paths and pins:

```text
node skills/research-scholarly-search/scripts/check-dated-discovery-delta.mjs baseline.json BASELINE_SHA256 current.json CURRENT_SHA256
```

Each file is UTF-8 JSON without a byte-order mark. The following synthetic snapshot shows all fields. A second snapshot must have a later `capturedOn`, overlap the first window, and advance its end without moving the start backward. Window endpoints are inclusive calendar dates; use the recorded revision date, not the capture date, to place a hit in the window.

```json
{
  "capturedOn": "2026-05-08",
  "window": { "from": "2026-05-02", "through": "2026-05-08" },
  "feeds": [
    {
      "id": "shapes",
      "source": "toy-index",
      "query": "section:shapes",
      "pages": [
        {
          "number": 1,
          "hasMore": false,
          "rows": [
            { "nativeId": "shape-a", "version": 1, "date": "2026-05-08", "title": "Example shapes", "reason": "title-match" }
          ]
        }
      ],
      "failure": null
    }
  ],
  "enrichment": []
}
```

- Keep the same `source` and `query` for a feed present in both captures. Number held pages consecutively from 1. `hasMore: true` on the last held page means the terminal page is missing. If the feed failed, keep any pages received and record a `failure` object with `code` (`timeout`, `error`, or `denied`) and a recorded `detail`. A failed feed can have no pages; a terminal page cannot coexist with a failure.
- Supply a stable provider-native **work** ID in `nativeId`, without a version suffix, and a positive integer `version` separately. Identity is `(source, nativeId)`; the checker does not merge IDs across sources or infer versions. Use `title-match` or `category-match` only when that reason was recorded. The checker verifies the input shape, not the relevance judgment.
- Keep enrichment records in `enrichment`, linked to a revision observed in that snapshot by `source`, `nativeId`, and `version`. Each record has a `state` (`not-attempted`, `incomplete`, `failed`, or `denied`) and recorded `detail`. Omit an entry if there is no held enrichment record. Neither an absent entry nor a denied attempt implies successful access; this format does not accept summaries.

## Interpret the JSON report

- `new` means the ID was absent from the held baseline; it is not a claim that this work was newly published. `revised` means an eligible current revision is higher than every version held for that ID in the baseline. The checker selects at most one in-window candidate per work: its highest eligible revision. The two buckets share one rank order: title match before category match, then source and native ID.
- An already observed revision with the same date and title is not counted as another revision. `history` keeps all distinct observed versions and their snapshot, feed, page and reason, even when a hit is not ranked. `repeated` records in-window repeats in the current snapshot; `historical` records newly observed lower versions; `outOfWindow` records excluded observations with dates and capture provenance. Conflicting date or title for the same native revision fails validation rather than silently replacing metadata.
- `partialCoverage` covers nonterminal or failed feeds and baseline feeds missing from the current capture. Feed errors stay attached to the affected feed, and `enrichment` is separate. A complete feed only means the held capture reached a terminal page. Absence from a partial capture does not establish that a work disappeared.

The checker reads at most 256 KiB per file, 8 feeds per snapshot, 16 pages per feed, and 1,000 metadata rows per snapshot (at most 100 per page). A valid comparison exits 0 even with recorded partial coverage or enrichment failures. A bad pin, unreadable input, duplicate JSON key, or invalid record exits 1 without emitting a report. Use trusted local files: the pins bind bytes, not origin, author identity, or the truth of the metadata.
