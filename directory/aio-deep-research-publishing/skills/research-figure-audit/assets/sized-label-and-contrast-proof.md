# Sized label and contrast proof

This recipe exercises four distinct findings on one fixed synthetic PDF and retests them on a corrected PDF at the same placement. It does not review a manuscript, certify accessibility, or validate an arbitrary PDF. The test builds both PDFs from fixed drawing commands; no TeX, external source, or data is needed.

## Run locally

Select trusted, preinstalled `pdftoppm` and `pdftotext` via their absolute paths in `FIGURE_PROOF_PDFTOPPM` and `FIGURE_PROOF_PDFTOTEXT`. Optionally set `FIGURE_PROOF_SCRATCH` to an existing scratch directory. Run `test/research-figure-audit/sized-label-and-contrast-proof.test.mjs` using the trusted local Node executable with `--test`. Missing selections skip the render test as `not-tested`; they do not skip the PDF pin and receipt-gate test. The render test streams only the two fixtures to the tools, selects page 1, bounds output and execution time, and logs PDF, raster and text-extraction hashes with tool versions and warnings.

Page 1 is 288 × 144 pt. The figure occupies `[72,36,216,108]` pt (2 × 1 in); raster samples on both sides of the four edges check that placement. Locators below use PDF points from bottom-left; `pdftotext -bbox` reports bounds from top-left. At 288 dpi the renderer produces a 1152 × 576 RGB PPM (four pixels per point).

## Measurements and retest rules

| Check | Page 1 locator and baseline observation | Same-placement retest and observed result |
| --- | --- | --- |
| Axis label ≥ 7 pt (synthetic rule) | `AXIS` baseline (110,48). Its extracted 11.395 pt advance divided by the Helvetica `AXIS` advance of 2.279 em gives **5 pt**. Raster ink confirms the label paints; glyph ink height is not font size. | Repeat extraction and check ink at the same locator. Advance 15.953 pt gives **7 pt**; ink remains visible. |
| Entire legend visible | `BETA-END` baseline (160,84); clipping edge x=177. Extraction retains the whole word to x=200.448, but the render has 525 dark pixels in the prefix probe `[160,81,176,91]` and none in the suffix `[178,81,213,91]`. | Keep the prefix and recover the suffix inside the figure. Right clip x=213 contains the extracted bounds; the same probes found 525 and 715 dark pixels. |
| Fitted text contrast ≥ 4.5:1 (synthetic rule) | `FIT` crop `[79,91,109,104]`, adjacent backing at (108,100). Sampled glyph interior `#aaaaaa` on `#ffffff` yields **2.323:1** using relative sRGB luminance. | Re-sample the fitted pair and recompute the ratio. `#191919` on `#ffffff` yields **17.582:1**. |
| Match the upper trace to its legend key without color | Plot x=90–134 at y=63 (Alpha) and 73 (Beta); keys x=138–156 at y=98 (Alpha) and 86 (Beta). The solid strokes have no markers. Sampled `#506070` and `#51606f` have relative luminances 0.1124106763 and 0.1126276974. Both project to sRGB gray code 94 at 8 bits. Translated plot and key crops are identical in that projection, so either assignment fits the non-color encoding. The unrounded luminances are close, not mathematically equal. | Verify non-color identity in both locations, not just a palette change. The Beta trace and key have matching dash gaps; the Alpha trace and key remain solid. |

## Evidence scope and revision binding

Reference run: local Poppler 24.04.0, RGB and bbox output from both revisions. The tool emitted display-font warnings for `Symbol` and `ArialUnicode`; the fixture references Helvetica only and all glyph/pixel checks ran. Derived-output hashes below identify this run, not portable golden images across renderers or font installations.

| Revision | PDF SHA-256 | Render PPM SHA-256 | Extracted bbox SHA-256 |
| --- | --- | --- | --- |
| Baseline | `72f71fb14156b7be003426f8c85c9202fef01568c86ead583ff847e7b127572c` | `042157e481382dc5cd556e3ea47eea8f8a5304bac1588a99ca343db6968c0a29` | `9755ed891c1b69e990d111f0c3e99c9eddad88383e2b5fd28f4ea61051545556` |
| Corrected | `4bb65197d928057a6bbf283029965ae95776a9b3a5ac0608ba3a49c4559ef7d1` | `f0f5a3c58d62f88fe9dbd01928af09335187d8ca0929086d826f085dc48e05c5` | `41e6999e6bd6960f7d1ba24afd860c87cf81396295a88a41ab925c5f8249c509` |

The baseline has four machine findings despite an exact PDF hash match. None recur in measurements on the corrected PDF. The baseline findings are stale for the new bytes; the test also uses the existing final-size receipt checker to verify that a baseline receipt is rejected with `figure-digest-mismatch` even at identical dimensions. The visual/semantic receipt remains `not-tested` on both revisions. These fixed pixel and metric checks do not review whether the labeling conveys the intended meaning, whether captions are adequate, or whether a real export is accessible. A changed export needs fresh measurements and its own semantic review.
