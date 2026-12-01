# Native PDF outline and page-region search

This checkout-only acceptance command is shared by `2b6ba0176765` and `14611af3c46b` (`S-e4dac8884fdb1535`). It uses only synthetic PDFs built by the test, a fresh disposable directory, the existing page extraction checker, and explicitly selected local Poppler executables. It will skip unless opted in. From the checkout root in PowerShell, substitute trusted absolute paths and an existing disposable scratch parent:

```powershell
$env:AIO_NATIVE_PDF_OUTLINE = '1'
$env:AIO_TEST_PDFINFO = 'C:/path/to/preinstalled/pdfinfo.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:/path/to/preinstalled/pdftotext.exe'
$env:AIO_NATIVE_PDF_OUTLINE_SCRATCH = 'C:/path/to/disposable-scratch'
node --test test/research-evidence-extraction/native-observed-pdf-outline.test.mjs
```

The test expects the embedded `Tile inventory` outline entry to join its named destination in the native `pdfinfo -dests` output and resolve to physical page 2 (`#page=2`). A second PDF retargets the entry to `Front matter` on page 1 without moving the hits. The exact query `blue tile` should produce two hits on page 2, with separate left- and right-column boxes measured by `pdftotext -bbox-layout`. Page 1 is searched and has zero hits; page 3 contains a raster panel and must report `unsearched` with no count, a `#page=3` locator and an explicit region-review request. Boxes are in PDF points from the top left. The panel review box comes from the fixture layout, not recognition or review of the image.

The outline checker handles the generated fixture's classic xref, single bookmark and named destination; it is not a general PDF parser. The command does not exercise arbitrary PDFs, OCR, link behavior in any particular viewer, visual or assistive-technology review, or user or rights decisions. Those observations are not run.
