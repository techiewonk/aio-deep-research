# Figure finding priority and coverage

Pin the export and its source separately, then inspect the complete figure at the intended placement. For each finding, record the reading task it affects, the criterion and observation, an export locator, a source or measurement locator, and a same-size retest. Keep separate problems separate even when they are nearby. A hash match says which bytes you checked, not what those bytes show.

## Four synthetic cases

These examples use a full 2.5 × 1.25 in SVG viewport sampled at 96 dpi (240 × 120 pixels). Pixel boxes below are `[x, y, width, height]` from the upper left. These are deliberately defective fixtures, not example plots to publish. The limits are fixture rules, not universal design standards.

| Case | Baseline evidence and disposition | Same-size recheck |
| --- | --- | --- |
| Colliding labels and indistinguishable series | In `encoding.svg`, the isolated masks for `#label-0` and `#label-1` share 18 dark pixels in `[26,23,20,18]`. Record this separately from series identity: the two trace crops and both key crops are pixel-identical, so neither trace can be uniquely matched to a key. Compare `ledger.json#/encoding/labels`, `/encoding/traces`, and `/encoding/keys` to their respective export objects. | Check for clear space between the labels. Compare the strokes in the plot and the key: A remains solid, B is dashed in both, and each trace now has only one match. |
| Illegible unit before decorative spacing | In `priority.svg`, the `ms` unit at `(102,105)` measures 1.090:1 against its adjacent backing, below 4.5:1. The 1 px gap between `#decoration-1` and `#decoration-2` fails a separate 3 px fixture rule. Keep the unit and spacing locators; fix the unit first because it carries meaning. | At the same size on revised bytes, the unit measures 17.928:1 and passes the contrast rule. The gap is still 1 px and remains open. Do not carry the old observation forward as current. |
| Two reports of one legend occlusion | In `occlusion.svg`, the same legend hides both 8 × 8 marks: 64 mark pixels are lost in each of `[94,42,8,8]` and `[118,52,8,8]` relative to a control. Report one occlusion with both export locators (`#legend` over `#mark-0` and `#mark-1`) and both source locators (`ledger.json#/occlusion/marks/0` and `/occlusion/marks/1`). Retain the 1 px decorative gap as a separate minor finding. | Recheck both probes for restoration of all mark pixels without sacrificing the legend. Merge reports only after confirming the export revision, placement, and underlying occluder are the same; preserve each observation. |
| Excluded row, overlapping labels, overstated title | In `coverage.svg`, no mark ink appears at the expected `#mark-c` box `[148,87,8,8]`; `ledger.json#/coverage/rows/2` records the exclusion but gives no reason. The masks for `#label-0` and `#label-1` share 18 dark pixels; retain both row-label source locators. The export `#title` says “All regional labs” but `/coverage/category` scopes the data to “North lab.” These are three findings, not one layout complaint. | Reconcile the absent row or disclose the reason for exclusion, remeasure both label masks, and check the visible title against the supported category. |

## Related full-size measurements

- The [placed PDF proof](sized-label-and-contrast-proof.md) separately checks clipping and effective text size on page 1 at 2 × 1 in. The `BETA-END` suffix beyond the original x=177 pt clip has zero dark pixels even though text extraction returns the complete word. The corrected proof shows 715 suffix pixels in the same probe with the prefix intact. `AXIS` at `(110,48)` measures 5 pt from its extracted advance and reaches the fixture minimum of 7 pt in the revised proof. Both checks require fresh observations on the revised PDF at the same placement.
- The [full-viewport SVG proof](full-size-missing-mark-proof.md) finds zero pixels at the expected high mark (64 in its positive control) and locates the clipped `HI` label at the right viewport edge (68 visible pixels, 48 more in the diagnostic overscan). It retains export and ledger locators even though the export, source, and caption all match their expected hashes. Overscan helps diagnose clipping; it does not replace the full-size export.

## Replay in a source checkout

Select trusted, preinstalled tools by absolute path: Python with PySide6 in `FIGURE_PROOF_QT_PYTHON`, and Poppler tools in `FIGURE_PROOF_PDFTOPPM`, `FIGURE_PROOF_PDFTOTEXT`, and `FIGURE_PROOF_PDFIMAGES`. The latter is for the separate two-width raster check. Set `FIGURE_PROOF_SCRATCH` to an existing scratch directory if needed. Run from the checkout root:

```text
node --test test/research-figure-audit/figure-finding-priority-and-coverage.test.mjs test/research-figure-audit/sized-label-and-contrast-proof.test.mjs test/research-figure-audit/full-size-missing-mark-proof.test.mjs
```

Unselected renderers leave their checks `not-tested`; the byte-pin checks still run. The reference run used offscreen Qt SVG 6.9.2 and Poppler 24.04.0. The diagnostics bind observations to the exact synthetic inputs and rendered output. They are not a viewer receipt. An independent reading and accessibility review was not performed; record one separately on the delivered export rather than inferring it from these probes.
