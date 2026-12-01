# Check uncertainty in saved extracts

Use this offline check when a saved worklist contains an ambiguous record, a gap in a monthly series, or a truncated ranking. It reports what the saved rows support without filling a gap, choosing a duplicate, or declaring a rank loss. It does not collect, repair, or authenticate data.

## Run the synthetic checks

From the checkout root, with Node.js 22 or newer:

```sh
node --test test/research-dataset-collection/scripts/check-archived-extract-uncertainty.test.mjs test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs
```

The three uncertainty worklists are independent synthetic fixtures. Each test uses a fixed SHA-256 pin for the exact UTF-8 bytes, including the BOM and CRLFs. The existing coverage gate separately checks a denied attempt, a revised observation with unchanged observation dates, and a declared parent/component overlap. Denial has no recorded field or count, and conflicting inputs are withheld rather than summed.

## Inspect a saved worklist

From the checkout root, pipe the **unchanged bytes** of a permitted `dataset-extract-worklist` v1 into the checker. Replace `SHA256` with the lowercase digest retained independently of those bytes. These examples use POSIX shell redirection; do not pass the worklist through a text pipeline that changes encoding, line endings, or the BOM.

```sh
node skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs SHA256 duplicate RECORD FIELD EXTRACT < saved.json
node skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs SHA256 monthly RECORD FIELD YYYY-MM FIRST SECOND THIRD < saved.json
node skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs SHA256 top-k RECORD RANK_FIELD PRIOR CURRENT K < saved.json
```

- **Duplicate.** A repeated record ID produces `completeness-rejected` (exit 1 with a receipt). Each matching row retains its page, one-based row number, recorded capture digest, and exact field locator when available. No field is selected. Even if the captured row count equals the declared total, a missing terminal page stays unverified.
- **Monthly.** Supply three distinct extracts in consecutive calendar-month order, starting at `YYYY-MM`. A stored zero, an unavailable observation, and an estimate have distinct states. A blank cell may retain its exact `locator` on an `unknown` field with `value: null` and a `reason`; a wholly absent row has no locator. A requested month is not evidence of observation. Captured numeric fields must cover the requested month exactly. The receipt keeps retrieval dates separate, retains estimates' method labels, and does not print numeric counts. Incomplete coverage remains visible and does not make a month eligible for aggregation.
- **Top K.** Use the same field ID for the declared ranking scope in both extracts (for example, the same marketplace, keyword, and ordering). `K` is 1–100. The prior extract must reconcile and contain an observed positive integer rank for the record. The current extract must be partial and nonterminal, and contain exactly the ordered positions 1 through K in one later observation window, without the record. The receipt keeps the prior rank and locator; the current rank and locator are `null`, with reason `not-in-captured-prefix`. This is not a loss event or proof of removal. A terminal list, a different period ordering, or a record present in the prefix does not meet this check.

Monthly and top-K receipts exit 0 when the diagnostic runs, not when the collection is complete. Invalid requests, stale pins, malformed inputs, and failed replay exit 1 without a receipt. The checker reads at most 1 MiB, replays the existing coverage checker on the pinned bytes, and rejects duplicate JSON keys and unexpected fields. A receipt binds references to the supplied worklist; it does not verify separate page-capture bytes, semantic scope, or source accuracy. Keep the original page bytes and verify those separately.
