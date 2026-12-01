# Held PDF table layout replay

A text layer can preserve the words of a table while losing the evidence needed to assign them to cells. Keep the original PDF, its exact per-page derivatives, and the reviewed table decision separate. A consolidated record does not replace the original or establish claim support.

## Keep the original and derivative pins separate

1. In disposable offline scratch, run the bundled native text helper on a permitted local PDF. Supply absolute paths to trusted, already installed executables. The helper does not provide a sandbox or run OCR.

   ```text
   node scripts/extract-pdf-pages.mjs PDF ABSOLUTE-PDFINFO ABSOLUTE-PDFTOTEXT
   ```

2. Retain the exact source SHA-256, converter identity, physical page inventory and per-page text SHA-256. Preserve literal whitespace and line breaks before consolidating anything. Record a printed page label separately from the one-based physical index. If using the bundled `scripts/excerpt.mjs`, save the page's exact `text` field as UTF-8 with no added newline; use the separate text digest and code-point offsets for that artifact.
3. Review each material row against the source layout. Use repeated headings as structural evidence on their own pages, not observations. Attach a wrapped line only when its row and column are unambiguous. Keep both source line references when joining it. Leave an ambiguous line unassigned, with the exact text and a locator; don't move it to the closest row automatically.
4. Keep image-only content without OCR `unavailable` for table extraction. `no-text-extracted` describes the native tool's result. It does not mean a blank page, an empty cell, a zero count or complete coverage. Record a blank page only after separately confirming that it is blank. A confirmed numeric zero in a checked cell is different from unavailable data.

## First-party synthetic replay

One local synthetic PDF has three physical pages. Native extraction was checked with `pdftotext version 24.04.0`. Source SHA-256: `80d020b5d8a85f6de782dd950279ca5b90ecae3f0d3036fb6699e90698351220`.

| Physical page | Printed label | Native output SHA-256 | Reviewed coverage |
| --- | --- | --- | --- |
| 1 | A-7 | `e058a863020f728df1e8a56ff7325ee5be210d3a4afd27d7714240914d4282ce` | Two reviewed rows; item A has count `0`, with note `wrapped continuation` from lines 3 and 4. |
| 2 | A-8 | `098223a87579524d6e22bcd6291d10c3689c682d26306ca55d8890b28971e884` | Two reviewed rows; `unassigned` at line 4 is equally spaced between them in the fixture and belongs to neither in the reviewed output. |
| 3 | Unknown | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | Two-column, three-row raster table with no native text or OCR. The digest is for empty native output; table content and row count remain unavailable. |

The original replay preserves both instances of `Item / Count / Note`. The reviewed consolidation retains both as heading locators, four reviewed data rows, and two unresolved entries (the unassigned fragment and unavailable page). Four is the number of reviewed rows, not an estimate of total table content across all pages. Line references count the exact native output's physical lines, including blank lines; they are not printed line numbers. If another converter changes the bytes, treat it as a new derivative that requires review rather than updating the old pin in place.

This fixture does not validate OCR, arbitrary PDF table reconstruction, external sources, or claim support.
