# Native poster preflight

Check the exact delivered PDF separately from the editable master. Keep trim, placement, clipping, exported fonts, image resolution, and evidence fidelity as separate findings. A clean delivery does not make an image-only file an editable master.

1. Record SHA-256 for the source, linked assets, PDF, and physical render. Set the required trim and printable margin before inspection. Use `pdfinfo -box` for the actual `TrimBox`, not `MediaBox` or a thumbnail. The local fixture renders the delivered crop at 36 dpi without fit-to-page scaling.
2. Use word coordinates from `pdftotext -bbox-layout` to check the caption and methods, and compare the caption with the painted panel footprint. Inspect the raster for missing credit or panel ink: even retained searchable text would not prove visibility. Use `pdffonts` to check both declared font names and embedding, and `pdfimages -list` to check placed resolution rather than the asset's nominal DPI.
3. Trace wording back to the pinned evidence. The synthetic ledger `E7` supports only the fixture wording `Conclusion Observed in sample`. The broader `Conclusion Proven in all cases` is a seeded mismatch, not an actual claim or a general semantic test.
## After a poster edit

Reopen the editable master, move one panel, and export a new PDF. Record separate SHA-256 values for the prior and new masters and PDFs. Reject the old PDF against the edited source. Observe panel overlap and physical size independently on the exact new export, even if the declared dimensions did not change. Repeat the trim, credit, and font checks using the [poster trim and figure-credit proof](poster-trim-and-credit-proof.md). An image-only replica at the right trim still fails the separate editable-master gate.

The offline byte receipt can flag the need for a new export and mark overlap and size as pending; it neither reopens the master nor verifies the PDF. Unchanged bytes do not prove readiness.

## Run the checkout fixture

With Node and preinstalled MiKTeX or TeX Live and Poppler, set each variable to a trusted local **absolute executable path**. Use an existing dedicated local scratch directory (not a volume root). Replace these example paths with your own; do not install packages as part of the test.

```powershell
$env:AIO_TEST_PDFLATEX = 'C:\installed-tex\bin\pdflatex.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\installed-poppler\bin\pdftotext.exe'
$env:AIO_TEST_PDFINFO = 'C:\installed-poppler\bin\pdfinfo.exe'
$env:AIO_TEST_PDFFONTS = 'C:\installed-poppler\bin\pdffonts.exe'
$env:AIO_TEST_PDFIMAGES = 'C:\installed-poppler\bin\pdfimages.exe'
$env:AIO_TEST_PDFTOPPM = 'C:\installed-poppler\bin\pdftoppm.exe'
$env:AIO_TEST_SCRATCH = 'C:\local-scratch\research-tests'
node --test test/research-figure-planning/native-observed-poster-fit.test.mjs
```

Run from the repository root. This command is for a source checkout, not an installed skill bundle. Missing selections skip the native observations; a skip does not count as a pass. The fixture generates its own TeX and images in a fresh directory and removes only that directory. It disables TeX shell escape, first-line overrides, and automatic package installation (MiKTeX installer disabled; no package fetcher invoked for TeX Live). Inputs do not include any personal data or external files.

## Expected assertions, not observed results

| Criterion | Expected fixture behavior |
| --- | --- |
| `ac25c9a03e3d` | A0 control passes these layout checks. A PDF with unchanged A0 media but 830 mm wide trim has both wrong trim and a methods overflow; the PDF still contains the linked `E7` count. Isolated A0 credit clipping and font substitution each have their own finding. |
| `be5b082164a8` | A 36 × 48 in control has a 300-dpi placed image and no overlap. The seeded same-size PDF has an embedded wrong credit font, 90-dpi placed image, and an overlapping caption. |
| `ed20b503776f` | The A0 gate rejects the actual A1 export and locates a caption beyond the printable margin of the delivered page. |
| `73653d851b5a` | Reopening and moving the TeX panel invalidates the old PDF. Rebuild changes both digests. The new PDF retains A0 geometry but fails overlap. A separate image-only A0 master fails editability even when the paired delivery is clean. |
| `9b3d74ce022f` | The seeded PDF is exactly A0 within PDF box precision; raster evidence detects a partially clipped result panel, and extracted wording fails the fixed evidence match. |

The test records source, PDF, evidence, and render digests from local bytes at run time. It does not claim PowerPoint or HTML authoring/editability, printer fallback, press color, bleed, actual print legibility, venue acceptance, human visual review, assistive-technology behavior, user observations, or rights clearance. Those observations remain untested.
