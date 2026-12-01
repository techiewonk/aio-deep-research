# Observed mobile keyboard proof

**Finding:** The chart control worked by keyboard, but the filtered-results journey did not. At 360 CSS px, the empty state gave only a count, the uncertainty caution disappeared, and Tab skipped the visible recovery button.

## Reproduce and compare

Use only the pinned first-party synthetic fixture (SHA-256 `f01e2f271b7e6d91e85077ffba075b317e0d66275ab469cc0993e79f097add2b`). The recorded run used explicitly selected, preinstalled headless Chrome `158.0.8127.88`, a fresh disposable profile, a local data page with no external assets, and an offline renderer (`navigator.onLine === false`). Do not use a personal profile, remote URL, or browser download. Without an opted-in trusted browser, leave the rendered check unverified; a skip, CSS review, or model result is not a browser observation.

| Step | Observed in Chrome |
| --- | --- |
| At 800 × 800 CSS px, inspect the caution. | `Caution: synthetic estimate; uncertainty is not quantified.` Computed `display: block`; one client rectangle. |
| Change the viewport to 360 × 800 CSS px. From initial body focus, press **Tab** to **Filter to unmatched cohort**, then **Enter**. | The results area rendered only `0 results`. The explanation had no client rectangles. The caution computed to `display: none` with no client rectangles. |
| With the filter applied, press **Tab** to **Show chart value**, then **Enter**. | The document's active element was the chart button. Enter revealed `1 of 4`, which had a client rectangle. This is a pass for that chart control, not for the journey. |
| Press **Tab** once more, then **Shift+Tab** once. | Focus moved to **Next section** and back to **Show chart value**, skipping **Clear filter** in both directions. The recovery button was enabled, computed to `display: inline-block`, and had a client rectangle, but was absent from the sequential keyboard path. |

**Before accepting the journey:** Explain why no results match and how to recover, keep the uncertainty caution visible at narrow widths, and restore **Clear filter** to the natural Tab order. Then verify that keyboard activation actually clears the filter. The receipt covers this fixture, browser, viewport, and keyboard sequence only; it is not evidence about a production page, a physical mobile device, a screen reader, or other browsers.
