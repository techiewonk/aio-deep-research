# Keep evidence classes separate in saved extracts

Use this offline diagnostic for three bounded patterns: a missing continuation in an organic/paid extract, one observed count and two modeled estimates for the same item-period, or a failed continuation after a saved page. It keeps the source records usable without turning partial coverage, an omitted field, or a model output into an observed fact.

## Replay the synthetic cases

From the checkout root, with Node.js 22 or newer:

```sh
node --test test/research-dataset-collection/scripts/check-extract-evidence-class-parity.test.mjs test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs
```

The three diagnostics use separate fixed SHA-256 pins for the exact UTF-8 fixture bytes (including the BOM and CRLFs). The separate group-coverage test exercises the combined denial, revision, and parent/component case. It checks observation dates and retrieval dates separately, withholds overlapping selections, and does not count a denied attempt as an observed zero. That fixture represents denial as a separate extract attempt, not as a numbered continuation failure within a saved extract.

## Check a local worklist

From the checkout root, pipe the unchanged bytes of a permitted `dataset-extract-worklist` v1 into the checker. Replace `SHA256` with a lowercase digest retained independently of those bytes. These examples use POSIX shell redirection; avoid a text pipeline that changes the encoding or line endings.

```sh
node skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs SHA256 channel-share < channels.json
node skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs SHA256 item-period < item.json
node skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs SHA256 failed-next-page < registry.json
```

All three modes expect one page per extract and one recorded field per row. Numeric fields need an exact nonnegative safe integer, a JSON Pointer locator, and observation start/end dates. Modeled fields use `kind: "estimated"` and carry a `method`.

- **`channel-share`** expects one partial extract with `hasMore: true` and a declared total larger than the two captured rows. Add `keywordId` and `channel` to each field. One row must be `organic` and observed, the other `paid` and estimated; both must share the keyword, field ID, and observation window. The receipt retains each row's value and provenance but withholds the combined share because coverage is incomplete and the evidence classes differ.
- **`item-period`** expects three complete one-row extracts for the same record ID, field ID, and observation window. Supply one observation and two estimates with different method labels. The receipt lists the three values with their own extract IDs, revisions, retrieval dates, and locators. It emits no average or combined fact.
- **`failed-next-page`** expects one partial extract with `hasMore: true` and a declared total larger than the two captured rows. Add a `rowLocator` to each row. The first row has the observed zero; the second records another field and omits the target field. Add `nextAttempt` to the extract with `nextPage: 2`, `status: "failed"`, a `locator`, and `attemptedOn` no earlier than the retrieval date. The receipt records the earlier zero with its field locator, observation window, and retrieval date; the omitted field has a row locator but no field value or observation dates. The failure has its own locator and attempt date and supplies no captured value.

Exit 0 means the diagnostic ran, not that collection is complete or an aggregate is eligible. A stale pin, malformed or out-of-shape input, or rejected coverage replay exits 1 without a receipt. The checker reads at most 64 KiB, rejects duplicate keys and unexpected properties, and replays the existing recorded-extract coverage check on the pinned bytes. A receipt binds references to those bytes. It does not verify separately archived page bytes, authenticate providers, prove that channel labels are correct, or validate model accuracy. The receipt contains recorded values; share it only where those values may be disclosed.
