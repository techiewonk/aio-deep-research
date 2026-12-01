# Paired-panel placement proof

This checkout test uses one synthetic ledger. Panel A plots a point estimate and supplied interval for each group; it does not estimate intervals from the durations. Panel B pools the same ledger's duration observations into four equal-width bins. The two panels have separate, labeled axes, so a swap in their legend units can be distinguished from a change in the underlying data.

| Group | Estimate (percentage points, `pp`) | Interval (pp) | Durations (minutes, `min`) |
| --- | ---: | ---: | --- |
| A | 1 | −1 to 3 | 1, 2, 3, 3, 6 |
| B | 2 | 1 to 4 | 2, 4, 4, 5, 7 |

| Duration bin (min, lower edge included) | [0, 2) | [2, 4) | [4, 6) | [6, 8) |
| --- | ---: | ---: | ---: | ---: |
| Count | 1 | 4 | 3 | 2 |

## Run from the source checkout

Use Node.js 22 or later and explicitly select trusted, preinstalled Poppler programs. Inspect the reported paths before assigning them; the test does not install or discover executables itself and does not use the network.

```powershell
Get-Command pdftoppm,pdfimages,pdftotext -CommandType Application | Select-Object Name,Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFIMAGES = 'C:\absolute\path\to\pdfimages.exe'
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/paired-panel-proof.test.mjs
```

If any of the three paths is unset, the placed-PDF/raster check is **not tested**; only the fixture and PDF byte pins are checked. With all three set, an invocation or measurement failure fails the test. The test only passes its own small, fixed synthetic PDFs to these programs.

## Measured result

Poppler 24.04.0 rendered page 1 of each exact PDF to a 1050 × 1500 grayscale PGM at 300 dpi. Panel A is vector; panel B has a grayscale image under vector text. Both panels have a nominal 144 × 96 pt footprint (2 × 1⅓ in). Measured footprints were `(225, 208, 600, 400)` for A and `(225, 850, 601, 401)` for B in all three runs, as top-left `x, y, width, height` in page pixels. The raster edge can extend one pixel past the nominal boundary; effective resolution comes from intrinsic image pixels and physical placement, not from the rendered page's 300 dpi setting or a rounded mask edge.

| Variant | Extracted legend units (A, B) | B image pixels | Effective PPI (x, y) | Audit result |
| --- | --- | --- | --- | --- |
| Reference | `pp`, `min` | 600 × 400 | 300, 300 | No blocker |
| Legend units swapped | `min`, `pp` | 600 × 400 | 300, 300 | `legend-unit-mismatch` only |
| Under-resolved image | `pp`, `min` | 600 × 200 | 300, 150 | `effective-raster-resolution` only |

The 300 PPI minimum applies to **both** axes of the embedded image. `pdfimages -list` measures image dimensions and effective PPI from the actual PDF placement. `pdftotext -layout` checks the actual legend and axis text in each panel. Raster probes check the interval caps, estimates, spans and gaps, and the four histogram heights and gaps. Against the reference page, the legend seed changed pixels only in the two legend regions (1,011 in each); the resolution seed changed pixels only inside the embedded image (3,336). All three rendered pages had the same size, so checking the page export DPI alone would have missed the resolution defect.

The test retains independent SHA-256 expectations for the ledger, intrinsic image bytes, and exact PDFs. TAP diagnostics identify the rendered PGM for each variant by SHA-256 and record tool versions, measurements, and warnings. The measured run logged missing display fonts for `Symbol` and `ArialUnicode`; the reference preview's Helvetica labels rendered without clipping or overlap at a screen preview size.

This is a local check of this two-panel fixture, not a generic PDF audit or a publisher-ready receipt. Physical print, typesetter placement, other plot families, and a human accessibility or final-size review are **not tested**.
