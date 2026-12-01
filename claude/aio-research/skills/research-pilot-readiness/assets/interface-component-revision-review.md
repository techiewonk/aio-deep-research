# Interface component revision review

## Changed component routing

Route changed form and dialog records to the label, error, language-switch, bidirectional amount and initial-focus checks. Use the prototype's expected amount without changing notice content. Combine report IDs for the same current component/check/locator; ignore stale report IDs. Carry forward only prior chart evidence matching the identical unaffected chart record. Withhold readiness for regressions or missing comparison evidence; even a clean local comparison does not verify a browser retest.

The five current regressions are `error-state` at `build/enrollment/error`, `mobile-label` at `build/enrollment/phone/label`, `language-switch` at `build/notice/en-ar/switch`, `bidi-amount` at `build/notice/ar/amount`, and `initial-focus` at `build/help/open`. Both `component-review#3` and `design-delta#2` bind to the current error locator, while only `dialog-review#1` binds to current initial focus. An unrelated chart revision invalidates chart carryover.

The individual-dialog initial-focus check remains in [the existing trace checker](../scripts/check-pilot-change-and-interface-replays.mjs). Component routing is not a [held scanner comparison](interface-observation-revision-delta.md), nor does it clear the browser retest.
