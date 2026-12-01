# Reconcile a change campaign and audit deck revisions

Run the shared fixture from the checkout root:

```sh
node --test test/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.test.mjs
```

The fixture uses fictional office-label changes and a fictional practice-set deck. It exercises two pure functions in `skills/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.mjs`. It does not open native files, run a renderer, or inspect any upstream material.

## Frozen change campaign

The five-change label fixture produces a valid report with two closed rows, one duplicate, one unresolved row, and one uninspected row synthesized for missing work. The last two block declared coverage. The test rejects reversed frozen order, a repeated report row, a duplicate pointing at another finding, and a closed row without evidence. A second report is `accounted-for`, but completion remains unverified.

Use the [frozen change campaign coverage guide](frozen-change-campaign-coverage.md) for the pinning, reconciliation, and output contract.

## Deck audit: keep content and layout separate

The practice-set deck fixture reports a stale source revision and locator, changed framing, displayed estimate and estimand, and a comparator introduced too late. Changes to notes and citations remain visible. Declared corrections for overflow, illegible labels, and a misplaced visual are reported separately from declared clipped axis text, truncation, and a small table. Stale and wrong-view declarations are disregarded. A different scene or reused evidence pin cannot serve as the matching recheck. Render observations remain open, and even a clean content comparison leaves `layoutOnly` unverified.

Use the [deck revision content and layout audit guide](deck-revision-content-and-layout-audit.md) for the projection contracts and intended-view observation procedure. For separately supplied, independent review records, use the [byte-bound closure check](verified-fragment-fixtures.md#independent-byte-bound-closure).
