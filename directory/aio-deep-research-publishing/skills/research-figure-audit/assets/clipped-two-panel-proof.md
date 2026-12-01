# Clipped two-panel proof

One original synthetic ledger drives both panels. Panel A plots gain with supplied intervals; it does not estimate intervals from the delays. Panel B bins the pooled delays. Separate axes and explicit units make a legend disagreement observable without relying on color.

| Sample | Gain (dB) | Interval (dB) | Delays (ms) |
| --- | ---: | --- | --- |
| Flint | 3 | 1–4 | 0, 2, 3, 6 |
| Quartz | 5 | 3–6 | 1, 3, 4, 7 |

The counts for `[0,2)`, `[2,4)`, `[4,6)`, and `[6,8)` ms are `2, 3, 1, 2`.

## Run from the source checkout

Use Node.js 22 or later and trusted, preinstalled Poppler executables. Inspect the paths before setting them. The fixture uses the existing paired-panel test pattern: fixed in-memory PDFs, direct calls to the selected tools, and no installs or network access.

```powershell
Get-Command pdftoppm,pdfimages,pdftotext -CommandType Application | Select-Object Name,Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFIMAGES = 'C:\absolute\path\to\pdfimages.exe'
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/clipped-two-panel-proof.test.mjs
```

If any tool path is unset, the rendering test explicitly skips; only the ledger, embedded sample and PDF byte pins are checked. A skip is **not** a rendering proof. With all three absolute paths set, tool invocation or measurement failures fail the test.

## Measured with Poppler 24.04.0

The run rendered all four one-page PDFs (288 × 144 pt, or 4 × 2 in) to 1200 × 600 grayscale PGMs at 300 dpi. Raster probes checked the visible interval caps and estimates, and the four histogram heights and gaps. Axis units remained `dB` and `ms` in every variant.

| Variant | `Quartz` suffix ink pixels | Legend units (A, B) | B image pixels | Effective PPI (x, y) | Only blocker |
| --- | ---: | --- | --- | --- | --- |
| Control | 162 | `dB`, `ms` | 400 × 200 | 300, 300 | None |
| Clipped label | 0 | `dB`, `ms` | 400 × 200 | 300, 300 | `clipped-label` |
| Swapped units | 162 | `ms`, `dB` | 400 × 200 | 300, 300 | `legend-unit-mismatch` |
| Low vertical resolution | 162 | `dB`, `ms` | 400 × 100 | 300, 150 | `effective-raster-resolution` |

- **Clipping:** Page 1, panel A, lower row label `Quartz`. The audit region is `[22,61,65,74]` pt (left, bottom, right, top; PDF origin at bottom left), and the seeded clip's right edge is at x = 49 pt. In the 300 dpi raster the audit region is `[91,291,271,346)` px (left/top inclusive, right/bottom exclusive; origin at top left). `pdftotext -layout` still extracted `Quartz`, but the suffix lost all ink. The prefix probe retained 883 ink pixels; all 238 changed pixels were confined to the suffix region, allowing a one-pixel tolerance at the clipping edge.
- **Legend disagreement:** Text extracted from the actual PDF showed both legends disagreeing with their own axis units. The rendered changes were confined to the two legend regions (1,015 pixels in each).
- **Resolution:** `pdfimages -list` measured the embedded image in panel B (PDF object 6), placed at 96 × 48 pt. The fixture requires at least 300 PPI on each axis. Only the vertical axis fell below that minimum, despite the unchanged page raster size and export DPI; 2,209 pixels changed, all inside that image placement.

The test asserts SHA-256 pins for the ledger, raw embedded samples and the four PDFs. Its TAP diagnostics record the SHA-256 of every rendered PGM, executable versions, measurements and warnings; render digests describe a run rather than requiring identical antialiasing across versions. The measured run logged missing display fonts for `Symbol` and `ArialUnicode`. The control and clip also received an on-screen preview check, not a human review receipt.

This proves the three isolated seeds in this fixture only. Physical print, placement in a typeset publication, and human final-size or accessibility review are **not tested**. This is not a detector for arbitrary PDFs or a publication sign-off.
