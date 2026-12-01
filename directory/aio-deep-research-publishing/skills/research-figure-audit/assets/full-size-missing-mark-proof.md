# Full-size missing mark proof

Matching hashes establish that the audited bytes are the intended bytes, not that the intended export is correct. This bounded synthetic proof checks three separate failure modes: a missing mark and viewport-clipped label, label overlap outside a cropped capture, and raster undersampling at one of two print widths.

## Run the proof

Use Node.js 22 or later, a trusted preinstalled Python with PySide6/QtSvg for the SVG checks, and trusted preinstalled Poppler executables for the PDF check. Select the executable paths explicitly. The test does not install tools or use the network. Example from the repository root in PowerShell:

```powershell
$env:FIGURE_PROOF_QT_PYTHON = 'C:\absolute\path\to\python.exe'
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFIMAGES = 'C:\absolute\path\to\pdfimages.exe'
$env:FIGURE_PROOF_SCRATCH = 'C:\absolute\path\to\existing\scratch'
& 'C:\absolute\path\to\node.exe' --test test/research-figure-audit/full-size-missing-mark-proof.test.mjs
```

The source-checkout test pins the generated fixtures and prints artifact hashes, tool versions, measurements, and locators in TAP diagnostics. Without the Python selection, both SVG measurements report `not-tested`; without both Poppler selections, the PDF measurement reports `not-tested`. An explicitly selected but failing tool is a test failure. The byte audit and receipt checks run without these optional tools.

## Observed results

**Missing mark and clipped label.** Qt 6.9.2 rendered the exact SVG at its declared 2.5 × 1.25 in size onto a 240 × 120 px canvas (96 samples/in). The existing byte checker reported `files-match` for the SVG, ledger and caption. The full rendering still had two visual defects. Boxes below use top-left pixel coordinates with exclusive right and bottom edges. An ink pixel is a grayscale sample below 128.

| Finding | Ledger locator | Export locator and measurement |
| --- | --- | --- |
| Missing mark | `ledger.json#/rows/1` (`hi`), panel A | `export.svg#panel-a`, expected `hi-mark` in `[156,58,164,66)`: 0 ink pixels vs. 64 in the positive control. The other mark still paints. |
| Clipped `HI` | `ledger.json#/rows/1/label`, panel A | `export.svg#hi-label`, intended box `[227,55,247,69)`, viewport ends at `x=240`: 68 ink pixels remain. A separately pinned overscan of the same outline agrees on the in-bounds pixels and reveals 48 ink pixels beyond the viewport. |

Exact defective SVG SHA-256: `bda0f44a99354027f19cd84ca35c8d91be8e97b71628714be92bb93f829b08f1`. Rendered grayscale samples: `03048dd2534d852e25e96876bcc60f293f32caa17ab9efb522f32beb9c71a65f`.

**Crop versus full-size overlap.** In a separate SVG, the cropped screenshot `[0,0,144,120)` matches the full rendering pixel for pixel where it has coverage. Neither label appears in the crop; this is `not-in-frame`, not a clean review. The full-size raster and separately rendered label masks locate 8 shared ink pixels within `[182,84,196,94)`. The source locators are `ledger.json#/overlap/0` and `ledger.json#/overlap/1`; the export locators are `overlap.svg#left-label-label` and `overlap.svg#right-label-label`. Full/cropped grayscale sample SHA-256 values: `548b242289f3cd4477b3e752a75973a66eccd5398a35fe654f34f590c33b953b` and `99a796df438cc086fbf42b9cecdf206ec306ee8b36ce1b76a9883ffdb39efa30`.

**Two-width raster evidence.** `pdftoppm` 24.04.0 rendered page 1 at 72 dpi for footprint checks. That sampling rate is not the image's effective resolution. `pdfimages -list` 24.04.0 returned the effective horizontal and vertical PPI for two draws of the same 360 × 180 px image (PDF object 5). The synthetic threshold is 300 effective PPI on both axes.

| Locator | Declared placement | Observed painted footprint at 72 dpi | Effective PPI (X/Y) | Result |
| --- | --- | --- | --- | --- |
| PDF page 1, image 0 | 1 × 0.5 in | 73 × 37 px | 360 / 360 | `pass` |
| PDF page 1, image 1 | 2 × 1 in | 145 × 73 px | 180 / 180 | `undersampled` |
| Same unplaced source samples | No physical size | Not rendered as a placement | Unknown | `unknown-physical-size` |

The paint probe allows one edge pixel of rasterization variance; it does not round the effective PPI from the painted footprint. PDF SHA-256: `193c80913dd1e181ed469053b28c2203751a2039974b6cdfa7cb923cd74f35b5`; page PGM SHA-256: `136ebc4bbba7da10e231b08bd9926d84c9d2ea7586918f7330a82c357cd503e4`.

## Independent review is still required

The existing final-size checker separately binds an `independent` view to each exact SVG and confirms the receipt is blocked as `not-tested`. No unprimed second reviewer, human reading-size inspection, physical print, publisher placement, or accessibility review was performed. The tests prove detection of the planted defects, not suitability of the figures. For a real figure, give an independent reviewer the complete placed export at the intended size, capture their observations before sharing the seeded findings or tool report, and record that review separately from the measurements.
