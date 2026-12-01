# Synthetic theme and inventory checks

## Declared theme tokens

Check the two named tokens together, not against a default page background. This fixture uses opaque sRGB and a **4.5:1** threshold for normal-sized text. The scope is the chart's `Depth (mm)` label in the default state; runtime focus appearance is **not tested**. Compare against the unrounded ratio.

| Theme | Foreground `--figure-label` | Background `--figure-surface` | Expected |
| --- | --- | --- | --- |
| Light | `#262626` | `#ffffff` | Pass |
| Dark | `#303030` | `#202020` | Fail |

The light pair is 15.1335:1; the dark pair is 1.2345:1.

For an sRGB channel normalized to 0–1, use `c / 12.92` at or below `0.04045`, otherwise `((c + 0.055) / 1.055) ** 2.4`. Weight the linear channels by `0.2126`, `0.7152`, `0.0722`. Contrast is `(lighter + 0.05) / (darker + 0.05)`. Do not assign a ratio to transparent paint over an unknown backing color: report **not tested**, not pass or fail.

## Compare a read-only approved inventory

Use a separate, digest-pinned approved manifest and declare the exact directory in scope before inspection. In a disposable local workspace, use only regular direct children of `figures/`; do not walk the workspace or follow links. Keep `excluded/` outside the scanned directory.

| Path within `figures/` | Approved bytes (UTF-8, no newline) | Current bytes | Expected |
| --- | --- | --- | --- |
| `new.txt` | Absent | `new` | Added |
| `old.txt` | `retired` | Absent | Removed |
| `plot.txt` | `draft` | `revised` | Changed |
| `same.txt` | `steady` | `steady` | No finding |

Index SHA-256 digests by exact filename and compare the union of approved and current names. A change in `excluded/private.txt` is not a finding, and that file must not be inspected by the comparator. Report differences and the scope separately. Compare the approved manifest bytes before and after the run; never refresh or normalize it in place as part of triage.

## Compare the two inline SVG placements

At 360 × 180 px, place the same horizontal bar chart group over each opaque theme surface. The synthetic `Depth (mm)` values are A = 4 and B = 7; the horizontal scale uses 18 px/mm. The visible source line reads `Source: synthetic tray readings`. The expected raster bar widths are 72 and 126 px in both builds. Check raster ink in the source line's own region (a render with that line removed is the negative control). Equal data, units and provenance do not clear the dark theme: the `Depth (mm)` label fails its contrast criterion there. Only the fixed optical and semantic observations above are tested; no HTML browser, reading order, assistive technology, or interactive states are implied by a standalone SVG render.

For a second contrast check at the same intended size, remove the dark backing rectangle without assigning any replacement color. Confirm an alpha-zero pixel beside the label and report the contrast of that placement as **not tested**. Separately, the [placed PDF contrast proof](sized-label-and-contrast-proof.md) measures a low-contrast label and a hue-only series as distinct failures, with controls that restore label contrast and add dash signatures. Restoring contrast alone does not restore series identification.
