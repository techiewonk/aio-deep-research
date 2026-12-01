# Font and physical-size proof

Test the final exports, not the plotting settings. This worked example uses original synthetic daily counts `6, 12, 9, 15`, one series, and the axis label `DAY 中`. The figure occupies the whole PDF page; the matching PNG is authored separately from the same data and geometry, not rasterized from Poppler's PDF output. The glyph drawings are synthetic, not assets from an installed font. The mock venue calls for **85 × 51 mm** (±0.1 mm on each axis), embedded PDF fonts, **3:1** minimum tick-to-background contrast, and **300 effective PPI** on each placed raster axis. Use the actual venue requirements for real submissions.

## Run from a source checkout

Set `FIGURE_PROOF_PDFTOPPM`, `FIGURE_PROOF_PDFTOTEXT`, and `FIGURE_PROOF_PDFFONTS` to absolute paths of trusted, preinstalled Poppler executables. Run from the checkout root:

```text
node --test test/research-figure-audit/font-and-physical-size-proof.test.mjs test/research-figure-audit/sized-label-and-contrast-proof.test.mjs test/research-figure-audit/final-size-figure-review.test.mjs
```

No renderer is searched for, downloaded, or installed. If a Poppler selection is absent, the new PDF subtest records `not-tested`; the exact-byte and PNG tests still run. The existing placed legend/label proof needs `pdftoppm` and `pdftotext`. Tools receive only the generated PDF bytes on stdin, with page, time, and output bounds. The tests check independent, fixed SHA-256 expectations before measurement, then print the input hashes, observations, findings, and (for PDF) tool versions, derived-output hashes, and warnings.

## Measurements and retests

| Check | Reference finding | Retest on the new digest |
| --- | --- | --- |
| Intended `中` paints | In `bilingual-size` the PDF still extracts `DAY` and `中`; the Chinese code maps to a blank `.notdef` drawing. In both the rendered PDF and decoded PNG all four stroke probes read 255 (white); the control reads 25, and its two background probes stay white. | On page 1, repeat the stroke/background probes of the expected glyph at the label position, and verify legibility by eye. Extraction or an embedded font alone does not prove the glyph appears. |
| Physical size | Page 1 of `bilingual-size` is 226.771654 × 136.062992 pt (80 × 48 mm); decoding the paired PNG's `IHDR` and metre-based `pHYs` gives the same 80 × 48 mm. | Re-measure the delivered PDF page and PNG intrinsic dimensions. Aim for 85 × 51 mm on both axes, and confirm actual layout placement separately. The control PDF reads 240.944882 × 144.566929 pt. |
| PDF embedding | On the 85 mm `journal-font-ticks` and `journal-font-ppi` PDFs, `pdffonts` lists `Helvetica`, object 6 (`DAY`), as not embedded. The Chinese Type 3 drawing at object 7 is embedded. A viewer can still substitute for the unembedded font. | Run `pdffonts` again on the final PDF; require all used fonts embedded and visually inspect the labels. A PNG has baked pixels, not PDF font-embedding status. |
| Axis tick contrast | All three tick interiors on page 1 of `journal-font-ticks` measure `#cccccc` on `#ffffff` in the PDF render and paired PNG: **1.606:1**, below 3:1. Control ticks `#191919` on white measure **17.582:1**. | Re-sample each tick interior and nearby backing; recompute the sRGB relative-luminance ratio. Use the same final placement. |
| Placed raster resolution | The `journal-font-ppi` PNG decodes to 510 × 306 pixels. At 85 × 51 mm, `pixels × 25.4 / placed mm` is **152.4 PPI** on each axis. Control: 1020 × 612 pixels, **304.8 PPI**. | Export at adequate native resolution, then divide the actual pixel dimensions by the final placement in inches. Neither editing density metadata nor changing the PDF preview's render DPI adds source pixels. |

Probe coordinates use a 100 × 60 scene, origin at bottom left (100 units = 85 mm at target). The Chinese drawing occupies x=55–62, y=10–17; tick interiors are sampled at x=16, y=25.75, 37.75 and 49.75. In the PDF, multiply scene units by measured page width in points ÷ 100; in the PNG, map to decoded pixels and invert y. The test also checks all four fixed data marks still paint. Individual single-defect cases ensure that one failure does not mask another.

## Reference run and exact exports

Poppler 24.04.0: `pdftoppm` rendered page 1 at 304.8 dpi; `pdftotext -bbox` supplied page dimensions and label extraction; `pdffonts` reported embedding. The PNG test decoded the original PNG bytes in Node, checking chunk CRCs, density, pixel dimensions and image samples. The PDF renderer and extractor warned about unavailable display fonts `Symbol` and `ArialUnicode` on the Helvetica cases; those fonts are not referenced by the fixture, and the measurements completed. The following SHA-256 values identify the synthetic export bytes, not a generic pass for matching filenames or a requirement that every renderer produce identical derived output.

| Case | PDF SHA-256 | PNG SHA-256 |
| --- | --- | --- |
| Control | `541979c0c9d8dbf0f84b771776f08279d711d34a929d1ecf9ac7235ba34773ad` | `13dbf9fb6a91cf6e2dfdd994fc8b15ac8a8c88cd9fe418ecf9bb471f78cd7815` |
| Bilingual size | `a8db65330cb1afcc1fe87a5f18542bfbcbe8618f8cf64f5e395808062155ec20` | `47d8981fed8243575934274063f1e51535859f3339b322182243a48f2b7159b3` |
| Journal font and ticks | `e2b424040b8660a070d1ff6c131b7e38cbbd4797d6a4beb550abb8bc27517aeb` | `f9d4f392516a669c0e724efb0143f6a4d54bb4a687968b3f2ac8322ecad65de9` |
| Journal font and PPI | `38264ade0d930d005c5c01da936527154c901980d49b0391fdbb2a8e8a88496d` | `c2e531e01035e0b6f94b9b56f700585f244929433f7c5b2a6fa1cc67a2d4bcf6` |

For the separate pinned report of a clipped legend and undersized axis label, use the existing [sized label and contrast proof](sized-label-and-contrast-proof.md). It measures `AXIS` at 5 pt against a 7 pt minimum and `BETA-END` with the suffix clipped on page 1; it then verifies 7 pt and restored suffix ink at the same placement on the revised PDF. Its receipt gate rejects stale bytes and does not treat machine measurements as a semantic review.

These probes are bounded to the known fixtures. They do not establish general Chinese font coverage, accessibility, or the meaning and legibility of arbitrary exports; a new export needs fresh measurements and a final-size review.
