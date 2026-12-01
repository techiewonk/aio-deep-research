# Forecast and observation lineage

Track what a saved extract says separately from what the retrieval covered. A report can have every page and still contain forecasts or unavailable cells. A partial or denied retrieval does not turn a missing value into zero or replace an earlier saved value.

## Check a saved worklist

The [local checker](../scripts/check-forecast-and-observation-lineage.mjs) takes a retained SHA-256 and reads UTF-8 JSON on stdin. Use an explicitly selected, trusted preinstalled Node.js 22 or newer. It does not contact a source, start a browser, execute input, or write to disk. Run it on synthetic or otherwise approved data; the receipt includes supplied values. Exit 0 means the receipt is valid, **not** that all attempts had complete coverage. Exit 1 means the checker rejected the worklist.

This synthetic example uses POSIX shell syntax. Set `NODE` to the absolute path of your trusted executable and run from the repository root. The pin covers the example including its final LF.

```sh
"$NODE" skills/research-dataset-collection/scripts/check-forecast-and-observation-lineage.mjs 0930e414a71fce9ead75471723f243cd15bf526dff558cf421460cefabca3c62 <<'JSON'
{"kind":"observation-lineage-worklist","version":1,"periods":[{"id":"snapshot","from":"2024-01-22","through":"2024-01-22"}],"attempts":[{"revision":"archive","attemptedOn":"2024-02-06","status":"complete","requested":["snapshot"],"total":1,"pages":[{"page":1,"hasMore":false,"records":[{"id":"probe","parentId":null,"fields":[{"id":"cycles","periodId":"snapshot","evidenceClass":"measured","value":0}]}],"recordsSha256":"8422d369bcef15c96eb0041e6bfdb718d5f9bffbf934994f33b2744d2dfab128"}]}]}
JSON
```

The receipt reports a measured `0` on January 22, retrieved February 6. This is one captured row, not an empty extract. In your own worklist, retain the input digest at capture and use that same digest at review. Each `recordsSha256` hashes the UTF-8 bytes of `JSON.stringify(records)` with the parsed member order preserved. It pins the normalized page records, not the original source page; retain original evidence separately if required.

## What to record

- **Dates and versions.** Each period has a stable `id` and inclusive `from` and `through` dates (`YYYY-MM-DD`); a snapshot uses the same date for both. Each attempt has a distinct `revision`, `attemptedOn`, `status`, and list of requested period IDs. Use chronological order with a distinct date for each attempt. A captured field carries the period and its page's retrieval date; a failed attempt only supplies its attempt date. Keep record, field and period IDs stable across captures to preserve a history.
- **Classes.** Each field has an `id`, `periodId`, `evidenceClass`, and `value`. A `measured` field needs a number and a period ending on or before retrieval. A `forecast` or `assumed` field needs a number and a nonempty `basis`. An `unknown` field needs `value: null`, a `reason`, and `expectedClass` (e.g. `"estimate"`, or `null` when unspecified). Only a numeric zero recorded as `measured` sets `explicitZero: true`.
- **Pages and access.** `complete` and `partial` attempts include a declared `total` of rows and contiguous `pages`, numbered from 1. A complete capture matches that total and ends at a page with `hasMore: false`. A partial capture must fall short, end at `hasMore: true`, and supply a `nextAttempt` with `nextPage`, `attemptedOn`, and `status` (`timeout`, `denied`, or `failed`). An entirely `denied` or `failed` attempt carries a `reason` instead of pages or a total.
- **Parent/component rows.** Each record has an `id`, `parentId`, and `fields`. A component names a captured top-level parent; top-level records have `parentId: null`. When a parent and its components carry the same field for the same period, the receipt records `withheld-overlap` rather than adding them together. It does not compute a replacement total.

`unrepresentedPeriods` identifies requested periods with no captured field on that attempt, not periods with confirmed zero values. `histories` lists only captured field versions; `latestCapturedRevision` is the last recorded version, not a claim that a later failed retrieval verified it. Review coverage and entries together. The checker verifies the supplied structure and pins, not the truth of reported data or the availability of a source.

Bounds: 64 KiB per worklist, 12 periods, eight attempts, eight pages per capture, 32 records per page, and eight fields per record. This format handles ordered captures with an exact declared total and one level of parent/component relationships; it is not a general pagination or aggregation engine.
