# Windowed attribution coverage

A category's share can fall even when its count stays the same. In this synthetic attribution log, paid volume stays at two unique units while the number of observed units rises from four to six. That is a change in composition, not incremental lift.

Use the same unit ID and the same half-open observation window for the paid and unpaid feeds and the observed-unit ledger. Both windows span three days: `[0, 3)` and `[3, 6)`. Deduplicate within each feed and window; a unit appearing in both windows counts once in each, not once for the whole study. The observed-unit ledger supplies an independent denominator. Reconcile the union of the channel IDs to that ledger before publishing shares.

| Scenario | Window | Paid IDs | Unpaid IDs | Both | Observed unique | Paid share | Unpaid share |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline and concurrent-change variant | Before | 2 | 2 | 0 | 4 | 2/4 | 2/4 |
| Baseline and concurrent-change variant | After | 2 | 4 | 0 | 6 | 2/6 | 4/6 |
| Overlap variant | After | 2 | 5 | 1 | 6 | 2/6* | 5/6* |

The baseline paid share drops from `1/2` to `1/3` (a decrease of `1/6`, or about 16.7 percentage points) with no change in paid count. In the overlap variant, `p1` is in both after-window feeds: `2 + 5 - 1 = 6`. The starred shares describe membership in each feed, not an exclusive partition; adding them would double-count `p1`. The before window is unchanged. In the concurrent-change variant the IDs and shares stay as in the baseline, but an intake form change occurs inside the after window. Test these threats separately so neither can mask a missing check for the other.

Report the supported counts in both variants. Withhold incremental lift independently for overlap and for the concurrent change. Even the baseline has no untreated comparison or assignment information, so it supports no lift estimate either; a withheld estimate is not an estimate of zero.

## Synthetic inputs

Each row is `[day, feed, unit ID]`. Feed order in each window is paid, unpaid, observed; these are separate window declarations and must agree. Rows at day 3 belong only to the after window; the day 6 row is outside both. Each variant is applied to the baseline on its own.

```windowed-ledger-v1
{
  "windows": [
    {"paid": [0, 3], "unpaid": [0, 3], "observed": [0, 3]},
    {"paid": [3, 6], "unpaid": [3, 6], "observed": [3, 6]}
  ],
  "rows": [
    [0, "paid", "p1"], [1, "paid", "p1"], [2, "paid", "p2"],
    [1, "unpaid", "u1"], [2, "unpaid", "u1"], [2, "unpaid", "u2"],
    [0, "observed", "p1"], [2, "observed", "p2"], [1, "observed", "u1"], [2, "observed", "u2"],
    [3, "paid", "p1"], [4, "paid", "p1"], [5, "paid", "p2"],
    [3, "unpaid", "u1"], [4, "unpaid", "u1"], [4, "unpaid", "u2"], [5, "unpaid", "u3"], [5, "unpaid", "u4"],
    [3, "observed", "p1"], [5, "observed", "p2"], [3, "observed", "u1"], [4, "observed", "u2"],
    [5, "observed", "u3"], [5, "observed", "u4"], [6, "observed", "edge"]
  ]
}
```

```windowed-variants-v1
{
  "overlapRow": [3, "unpaid", "p1"],
  "concurrentChange": {"day": 4, "id": "intake-form-change"}
}
```

From the checkout root, run `node --test test/research-statistical-analysis/assets/windowed-attribution-coverage.test.mjs` to replay the pinned inputs and check the counts, shares and claim limits.
