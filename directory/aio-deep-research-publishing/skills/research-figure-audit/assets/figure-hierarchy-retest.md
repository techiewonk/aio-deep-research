# Figure hierarchy retest

At final size, check what the figure asks the reader to look at first and what could be read incorrectly. Record the intended reading, what the baseline actually shows, a page position, priority, the baseline export digest, and what must change on retest. Keep the data and reading size fixed. Give high priority to a wrong association or hidden evidence; use medium when a competing element distracts but leaves the evidence readable.

## Same-size examples

Both fixed synthetic PDFs are one 432 × 324 pt page (6 × 4.5 in), rendered at 144 dpi to 864 × 648 pixels. Positions below are in PDF points from the bottom-left. The observations come from inspecting both renders; the numerical checks come from raster pixels and extracted word bounds. Neither is a measurement of where another reader looks first.

| Priority and locator | Intended reading and baseline observation | Correction and same-size retest |
| --- | --- | --- |
| **High — ambiguous caption**, page 1 item 1, between panels A and B | `Peak 24` belongs to A. The free-floating caption looks closer to B, suggesting the wrong panel. The raster panel edges bound a gutter from x=186 to 254; the caption center is x=227.18, 7.18 pt to the B side of the midpoint. Sampled bar heights give A a peak of 24 and B a peak of 16. | Put `A: Peak 24` directly under A. Check that the caption lies below and within A’s footprint with the explicit A prefix; the two sets of bar heights must stay the same. The revised caption and bars passed these checks. |
| **Medium — dominant legend**, page 1 item 2, right key crop `[300,131,417,195]` vs. left plot `[20,120,290,197]` | The Alpha/Beta trajectories should be the first comparison; the key should help decode them. The big dark key pulls attention from the plot. It has 26,531 dark pixels (gray code <100) versus the plot’s 3,811. This is a measure of graphic weight, not gaze. | Keep the two names and solid/dashed swatches in a quiet key; keep the direct labels and the plot unchanged. The revised key has 607 dark pixels versus 3,811 in the plot. Both labels fit, both swatches paint, and the plot’s trace-ink count is unchanged (3,232). |
| **High — decorative title hides data**, page 1 item 3, Alpha at visit 2 near `(145,78)` | Both trajectories should be visible. `PERFORMANCE` is the largest text in the figure and its white backing interrupts the solid Alpha trace. The Alpha crop `[142,75,148,81]` contains no trace-colored pixels. A separate probe registers the earlier Alpha segment and another registers Beta at visit 2. | Replace the banner with `3. Count by visit` above the plot. Check that the title is above the plot, the decorative title is gone, and Alpha ink is restored at visit 2 without losing Beta. The Alpha crop goes from 0 to 63 trace pixels; the earlier Alpha and visit-2 Beta probes stay at 63 and 35. |

For a separate placed-print check, use the [sized label and contrast proof](sized-label-and-contrast-proof.md). At a fixed 2-inch placement on page 1, `AXIS` at `(110,48)` measures 5 pt against a 7 pt minimum, then 7 pt on the corrected PDF. `BETA-END` at `(160,84)` must be wholly visible: the initial clip at x=177 leaves no suffix ink beyond x=178; the corrected PDF restores 715 dark pixels in the suffix probe and retains the 525 in the prefix. Re-run both checks on the revised placed export, not just on the standalone figure or on extracted text. That proof pins its own baseline and corrected PDF; its evidence does not stand in for the hierarchy findings above.

## Reproduce from a checkout

Select the absolute paths of trusted, preinstalled `pdftoppm` and `pdftotext` in `FIGURE_PROOF_PDFTOPPM` and `FIGURE_PROOF_PDFTOTEXT`. Then run from the checkout root:

```sh
node --test test/research-figure-audit/figure-hierarchy-retest.test.mjs test/research-figure-audit/sized-label-and-contrast-proof.test.mjs test/research-figure-audit/final-size-figure-review.test.mjs
```

Missing renderer selections leave the render tests `not-tested`; the PDF pin checks still run. To retain the hierarchy PDFs and rasters for inspection, set `FIGURE_HIERARCHY_SCRATCH` to an existing absolute scratch directory; the run prints the path of its new output directory. No source documents, installs, or network access are needed.

Reference run: local Poppler 24.04.0, `pdftoppm` for the rasters and `pdftotext -bbox` for word bounds. It warned about missing display fonts for `Symbol` and `ArialUnicode`; the hierarchy fixture uses Helvetica and Times-Bold, and the visual and measured checks ran. Raster hashes identify this run, not portable golden images across renderers or font installations.

| Export | PDF SHA-256 | Rendered PPM SHA-256 |
| --- | --- | --- |
| Baseline | `ae371296f4d58a5831116a2460fc816e7e1138a344340606adf8dce31e22e56f` | `54258098a82afa52786c7316cb64f0c3c2e8b0e28490b51d5d1850a8dd46a369` |
| Corrected | `d0660e4419f721466394af9294e1f1c3fd9bbb79c7b8306b20aa9b16f65e6dd2` | `47a295f9e3e9982758977786b1a610704e694c8f87e25f43ff4822c7db43e8d7` |

These checks are specific to fixed synthetic fixtures. A new export needs a fresh review at its intended size; these results do not establish reader behavior or certify accessibility.
