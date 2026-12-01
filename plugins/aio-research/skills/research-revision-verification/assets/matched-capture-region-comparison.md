# Compare matched capture regions

Use pinned images under matched settings. A declared reference role does not imply human approval.

## Synthetic caption and legend pixels

`compareCaptures` checks pinned grayscale pixels, equal dimensions, scale, font label and renderer label. Historical input cannot substitute for the designated reference. Scale or font mismatch makes a pair unmatched. Compare narrow and wide independently; report the changed-pixel count, bounding box and touched regions.

The narrow caption variant changes two pixels in `caption`, with bounds `[6, 6, 8, 7]`. The wide control stays unchanged, with zero changed pixels, no bounds and no touched regions. A separate synthetic variant changes one `legend` pixel at bounds `[4, 2, 5, 3]`. The fixtures construct pixels without a browser; neither observes clipping in a changed build or validates deck layout declarations. Native observation stays open.
