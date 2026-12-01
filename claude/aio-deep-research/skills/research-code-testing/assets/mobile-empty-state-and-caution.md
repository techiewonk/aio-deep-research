# Retest the empty state and mobile caution separately

A chart can pass a keyboard disclosure check while the surrounding results page still withholds information or traps a user in an empty result. Treat the empty-state explanation, caution, chart, and recovery action as four separate checks.

From the skill directory, use a trusted, preinstalled Node.js 22 or newer:

```sh
node scripts/check-mobile-empty-state-and-caution.mjs original
node scripts/check-mobile-empty-state-and-caution.mjs retest
```

The checker accepts only the two named first-party synthetic component fixtures. It does not load a page, start a browser, or take user-supplied paths. Each report identifies its exact fixture and includes the 390 px and 1024 px model results. Exit 0 means the replay completed; the individual statuses identify which checks failed.

| Synthetic fixture | Exact fixture SHA-256 | Empty explanation at 390 px | Uncertainty note at 390 px | Chart disclosure at 390 px | Clear filter at 390 px |
|---|---|---|---|---|---|
| `original` | `f0c42f9a0d9f9e52e9eea332e837742f8b139322d53a8bf8d57f66fb2121b09e` | Missing | Hidden | Pass | Reachable |
| `retest` | `f858c31617a32474a0fe5423620bd3367b8151e70d46fc80375f7fdadd6ba72f` | Correct | Still hidden | Pass | Skipped |

## Steps and expected results

1. Start with the populated page at 390 CSS px. It shows one row, “Creek A.” Focus `#filter` and enter `no-such-creek`. Verify there are zero rows and no stale result. On `original`, `#empty-status` has no explanation; on `retest`, it reads “No matching readings. Clear the filter to show all readings.” Verify the text, not just the absence of rows.
2. Check `#uncertainty-note` on that filtered page without relying on the chart. The declared text (`Estimates have high uncertainty.`) is hidden at 390 px in both fixtures. At 1024 px the note is shown on the same filtered state, so the narrow failure is not missing copy across all widths.
3. From the focused filter, press Tab once to focus `#chart-data > summary`. Press Enter to open the disclosure; press Enter again to close it. This task passes in both narrow fixtures and says nothing about the caution or recovery.
4. From the closed disclosure on narrow `retest`, press Tab. Focus goes to `#after-results`, skipping `#clear-filter`. Enter there leaves `no-such-creek` in the input and the results empty. As positive controls, the same Tab and Enter at 1024 px on `retest`, or 390 px on `original`, focus Clear filter, clear the input, and restore “Creek A.”

The original check flags both the unexplained empty state and the lost mobile caution despite the passing chart task. The active retest clears only the empty-state explanation finding. The consolidated narrow check retains the hidden note and flags keyboard recovery separately: telling users to clear a filter does not make the action reachable.

These are model results, not browser, device, or assistive-technology observations. No renderer was selected or run. For a live check, use an explicitly selected, trusted preinstalled browser with a disposable offline profile and an exact pinned first-party synthetic build. Verify computed visibility, actual focus and activation, and restored rows before closing either remaining finding. No conformance or release assessment follows from this replay.
