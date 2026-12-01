# Held output relationship handoff

This offline example uses first-party synthetic economics metadata. The series, records, captures and `.invalid` locators are invented; none is an upstream citation, permission claim, or fetch target. The fallback models an authorized public series metadata listing. No full text or data files were acquired, and the handoff does not authorize access to them.

The primary index attempt failed without a usable response. Its coverage remains unknown. Two captured fallback pages cover the exact four records reported by that listing, not the primary index or the wider literature.

## Recorded search

The fallback page numbers and ordered IDs below are the basis for local paging verification.

```json
{
  "schemaVersion": 1,
  "kind": "search-export",
  "protocolRevision": "synthetic-series-v1",
  "queries": [
    {
      "id": "primary",
      "provider": "Synthetic Economics Index",
      "query": "series:fixture:econ:regional-markets",
      "filters": "metadata and linked outputs",
      "status": "failed",
      "executedOn": "2025-02-03",
      "reason": "Index unavailable; no usable response captured.",
      "totalKind": "unknown",
      "reportedTotal": null,
      "expectedIds": [],
      "pages": []
    },
    {
      "id": "fallback",
      "provider": "Synthetic Regional Markets Series Listing",
      "query": "series:fixture:econ:regional-markets",
      "filters": "metadata and linked outputs",
      "status": "complete",
      "executedOn": "2025-02-03",
      "totalKind": "exact",
      "reportedTotal": 4,
      "expectedIds": [
        "market-wp-r1",
        "market-wp-r2",
        "market-article",
        "market-data-v1"
      ],
      "pages": [
        {
          "number": 1,
          "hasMore": true,
          "recordIds": [
            "market-wp-r1"
          ]
        },
        {
          "number": 2,
          "hasMore": false,
          "recordIds": [
            "market-wp-r2",
            "market-article",
            "market-data-v1"
          ]
        }
      ]
    }
  ]
}
```

## Held handoff

Keep all four identities distinct. Read `revision-of` from the newer to the older working paper, `published-as` from the revised working paper to the article, and `has-associated-dataset` from the article to the dataset. These are metadata relationships, not deduplication rules or claims that the records support a research finding.

```json
{
  "schemaVersion": 1,
  "kind": "held-output-relationship-handoff",
  "seriesHandle": "fixture:econ:regional-markets",
  "status": "held",
  "fallback": {
    "queryId": "fallback",
    "scope": "authorized-public-metadata-only",
    "captures": [
      {
        "id": "series-capture-p1",
        "page": 1,
        "locator": "https://regional-markets.invalid/series?page=1",
        "capturedOn": "2025-02-03",
        "origin": "first-party-synthetic"
      },
      {
        "id": "series-capture-p2",
        "page": 2,
        "locator": "https://regional-markets.invalid/series?page=2",
        "capturedOn": "2025-02-03",
        "origin": "first-party-synthetic"
      }
    ]
  },
  "primaryCoverageGap": {
    "queryId": "primary",
    "status": "unavailable",
    "reason": "Index unavailable; no usable response captured.",
    "coverage": "unknown",
    "confirmedEmpty": false
  },
  "records": [
    {
      "id": "market-wp-r1",
      "kind": "working-paper",
      "version": "r1",
      "captureId": "series-capture-p1"
    },
    {
      "id": "market-wp-r2",
      "kind": "working-paper",
      "version": "r2",
      "captureId": "series-capture-p2"
    },
    {
      "id": "market-article",
      "kind": "journal-article",
      "version": "version-of-record",
      "captureId": "series-capture-p2"
    },
    {
      "id": "market-data-v1",
      "kind": "dataset",
      "version": "v1",
      "captureId": "series-capture-p2"
    }
  ],
  "edges": [
    {
      "from": "market-wp-r2",
      "type": "revision-of",
      "to": "market-wp-r1",
      "captureId": "series-capture-p2"
    },
    {
      "from": "market-wp-r2",
      "type": "published-as",
      "to": "market-article",
      "captureId": "series-capture-p2"
    },
    {
      "from": "market-article",
      "type": "has-associated-dataset",
      "to": "market-data-v1",
      "captureId": "series-capture-p2"
    }
  ]
}
```
