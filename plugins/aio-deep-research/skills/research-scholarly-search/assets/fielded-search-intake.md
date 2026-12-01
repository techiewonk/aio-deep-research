# Replay a held fielded search

Use this offline check to build a held worklist from **reviewed local CSV and JSON pages**. It keeps each exact query, preserves native versioned IDs, and reports a shortfall after exclusions and deduplication. Selecting an ID marks it for follow-up; the checker never acquires or verifies a PDF.

## Prepare the pages and plan

These are version 1 intake formats, not direct provider exports. Save the exact query string, including whitespace, in each page and in the plan. Record `field` as `author`, `keyword`, `category`, or `date`. The checker compares query strings but does not interpret provider syntax or rerun searches.

For CSV, use an envelope header and one envelope record, followed by the hit header and zero or more hit records. For example, save this as `page1.csv`:

```csv
queryId,field,query,number,hasMore
archive,category,"cat:math.LO  OR cat:cs.FL",1,true
id,title,category,date,abstract
math.LO/9708011v1,"Toy gates, first draft",math.LO,1997-08-14,Synthetic abstract.
```

Use LF or CRLF between records. Quote fields containing commas, quotes or line breaks, and double quotes inside quoted fields. An empty abstract cell means metadata only. A JSON page has the same envelope and hit fields; use `null` if the abstract is not held. Save this terminal example as `page2.json`:

```json
{
  "schemaVersion": 1,
  "queryId": "archive",
  "field": "category",
  "query": "cat:math.LO  OR cat:cs.FL",
  "number": 2,
  "hasMore": false,
  "hits": [
    { "id": "math.LO/9708011v2", "title": "Toy gates, second draft", "category": "math.LO", "date": "1997-08-15", "abstract": null }
  ]
}
```

In `plan.json`, declare the expected pages in order and give the exact raw total per query, **before** exclusions and deduplication. Use a reviewed total and terminal expectation rather than deriving them from whatever files happen to be present. Replace the placeholder digests with lowercase SHA-256 hashes of the reviewed **exact bytes** of the respective page files:

```json
{
  "schemaVersion": 1,
  "scope": { "categories": ["math.LO", "cs.FL"], "from": "1997-08-01", "through": "1997-08-31" },
  "minimum": 3,
  "followUp": ["math.LO/9708011v2"],
  "queries": [
    {
      "id": "archive",
      "field": "category",
      "query": "cat:math.LO  OR cat:cs.FL",
      "total": 2,
      "pages": [
        { "format": "csv", "sha256": "PAGE_1_SHA256" },
        { "format": "json", "sha256": "PAGE_2_SHA256" }
      ]
    }
  ]
}
```

Review and pin the exact bytes of `plan.json` independently, including its scope, minimum and `followUp` list (use `[]` for none). Keep the reviewed plan digest separate from the plan and page files. With Node.js 22 or later, run from the project root:

```text
node skills/research-scholarly-search/scripts/check-fielded-search-intake.mjs plan.json PLAN_SHA256 page1.csv page2.json
```

Pass paths in plan order across all queries. Do not shift later files into an earlier missing slot. The check expects 1–32 pages per plan and up to 128 hits per page. Stage inputs as regular files on a local disk, at most 256 KiB each, in UTF-8 without a BOM. JSON with duplicate member names or extra fields is rejected. Dates must be calendar dates (`YYYY-MM-DD`). The bounded ID form accepts bare, explicitly versioned arXiv-style modern IDs (four- or five-digit serials) and legacy archive IDs; it does not accept URLs, unversioned IDs, or revisions with more than six digits.

## Read the receipt

The checker validates the recorded chain separately from screening: each page's query ID, field and query must match the plan, numbering starts at 1, only the last page has `hasMore: false`, and raw counts must match the declared total. Scope uses the recorded category and the inclusive date window. Out-of-scope hits are logged before deduplication. For an exact native ID, identical in-scope hit metadata is merged with all provenance retained; conflicting metadata blocks the worklist. Different versions of a work remain separate. Hit references use 1-based row numbers within the page's hit records.

- **Exit 0, `complete`:** All recorded page checks passed, follow-up IDs resolved, and the worklist meets the minimum.
- **Exit 1, `minimum-shortfall`:** The worklist contains fewer unique in-scope versions than requested. This example yields two versions and a shortfall of one, with only `v2` selected. No candidates are added to reach the minimum.
- **Exit 1, `incomplete-pages` or `conflicting-hit-metadata`:** No worklist or shortfall is reported; inspect query issues or conflicting sightings. **`unresolved-follow-up`:** The worklist and shortfall are reported, but no IDs are selected until all requested IDs resolve to in-scope versions.
- **Exit 2:** An input cannot be opened, exceeds a bound, has a mismatched pin, or fails parsing or schema validation. The checker prints a diagnostic instead of a receipt.

`abstract-only` means an abstract is present in the held page, and `metadata-only` means it is absent. Neither is PDF verification. The receipt always reports `acquisition: not-attempted`. Page completeness is relative to the independently reviewed plan; it is not evidence that the original search was exhaustive, that a provider supplied authentic records, or that any paper supports a claim.
