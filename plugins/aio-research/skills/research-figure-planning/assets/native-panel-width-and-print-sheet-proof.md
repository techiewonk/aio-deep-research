# Panel width and poster preflight

This opt-in checkout test builds a two-row publication figure from two pinned synthetic ledger files. It then includes the held figure PDF in a one-page print sheet, checks a correct export against seeded defects, and binds the corrected printable to the held asset. The expectations below describe what the test checks when run, not recorded observations.

## Run from the checkout root

Use already installed, trusted local tools. The TeX installation must already have the `pdflatex` format, standard LaTeX article class, and standard fonts usable offline. The scratch parent must already exist and be disposable. Select real executable paths, not command shims, URLs, or directories on a network share. For example, in PowerShell, replace these illustrative paths with the actual selections:

```powershell
$env:AIO_TEST_PDFLATEX = 'C:\trusted-tools\tex\pdflatex.exe'
$env:AIO_TEST_PDFINFO = 'C:\trusted-tools\poppler\pdfinfo.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\trusted-tools\poppler\pdftotext.exe'
$env:AIO_TEST_PDFTOPPM = 'C:\trusted-tools\poppler\pdftoppm.exe'
$env:AIO_TEST_SCRATCH = 'C:\disposable\native-proof'
node --test test/research-figure-planning/native-tail-panel-width.test.mjs
```

Without all five selections, the native test is skipped, not passed. The test uses only its fixed fixture, runs without a shell, disables TeX shell escape and auto-install/font generation as supported by the selected engine, and removes its fresh child scratch directory on teardown. Read the test diagnostics for tool versions, digests, media boxes, and blockers. No checked-in receipt substitutes for a native run.

## Expected assertions

| Frozen criterion prefix | Original check | Consolidated check |
| --- | --- | --- |
| `2cbb4288c79f` | Build two ordered rows from independently pinned local files. Poppler measures a 288 × 144 PDF-point page (4 × 2 in), extracts the same ordered labels as the SVG, and renders a 288 × 144 PNG at 72 dpi with ink at the label bounds and with both 240-point row rules. Old source pins block a build before export. | Changing only B changes B's source/raster lineage and the PDF, SVG, and PNG digests. A's source, panel PDF, and row-raster digests stay held, B and composite fixture QA go stale, and the new PDF/PNG size and row probes still apply. |
| `40a5d633f8c7` | Compile separate vector panel PDFs, assemble them as forms, and compile the local include into the print sheet. Poppler checks that the included labels are present at the expected translation and natural size. Independent A-only and B-only changes stale each affected panel and the composite. | The B-only edit leaves A's lineage held; independent size and raster checks apply to the rebuilt composite. |
| `0f9bd1607cde` | Render both ledger rows and compile the local include. A fixture QA snapshot derived from the prior render is invalid for any changed panel and composite, even after a valid repin and rebuild. | B and composite are stale, A retains its lineage, and the new width and row output remain independently inspectable. |
| `617028ffccfd` | Compare a declared 360 × 288 PDF-point sheet with independent wrong-width, clipped-caption, and combined variants. The correct sheet includes the held figure at natural size. | `pdfinfo` measures the PDF `MediaBox`; native PNG pixels check the retained caption prefix and missing suffix without relying on extracted text alone. No failing variant emits a receipt. The corrected receipt binds the held source asset PDF SHA-256, both ledger pins, printable PDF SHA-256, raster SHA-256, and measured box. |

## What remains open

A native run is required to obtain those observations. The SVG check covers the generated dimensions and label elements; it is not an SVG-engine rendering or visual typography comparison. PNG checks measure geometry and ink at locations derived from the native PDF, not OCR. The fixture QA snapshot is not a durable approval system and does not stand in for a reviewer. Actual sight, print-distance legibility, physical printing, assistive-technology output, and human visual or venue approval were not tested and remain open. The fixture neither checks arbitrary compositions nor certifies trim, bleed, press color, or production-poster accessibility.
