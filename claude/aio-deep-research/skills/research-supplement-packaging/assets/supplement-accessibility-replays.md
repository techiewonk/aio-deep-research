# Review supplement accessibility before staging

Pin each original and reviewed copy by SHA-256. Keep findings, repair notes, and retest results with the digest of the exact file inspected. Staging checks bytes, not accessibility. Stage only the revision that was reviewed and approved separately.

## Workbook receipt

1. Record generic sheet names, merged headers, and groups whose meaning is conveyed only by fill color. Give sheet and cell addresses. In the example these are `Sheet1` and `Sheet2`, `Sheet2!A1:B1`, and `Sheet2!A2:A3`.
2. Create a new copy; don't save over the source. Add `Group`, `Dawn`, and `Dusk` at `Sheet2!C1:C3`. Compare every original cell by sheet, coordinate, type, and exact value, then rehash the original. The example's numeric values remain `7` and `11`; only the second worksheet package member (`xl/worksheets/sheet2.xml`) changes in the copy.
3. Resolve the internal links against both revisions and record the exact destinations. In the example, `Sheet1!A1 → Sheet2!B2` and `Sheet2!A1 → Sheet1!A1` resolve before and after the change. The broken-target control (`Sheet1!A1 → Sheet2!Z9`) fails; the same-fill control does not report color-only groups.
4. Leave live Excel keyboard and screen-reader checks open (`not-run`): resolving links in the package is a structural retest only. Keep both sheet-name findings and the merged-header finding open on the reviewed copy.

| Fixture | SHA-256 |
| --- | --- |
| `source.xlsx` | `81a7afcfe237050b2c4b717c0c1a044dcc90ec98d948917145b181a9997933e8` |
| `reviewed.xlsx` | `707fc40bae052c765401f36afb606d899860a5cdc0a3533267b24c8639c9e66d` |

## Submission document receipt

| Format | Observed in the example | Still open |
| --- | --- | --- |
| PDF | Catalog object `1 0 R` declares `en-US` but has no structure tree (high severity in this example). | Verify actual reading order and screen-reader use in a trusted viewer. Missing tags alone do not identify the actual reading order. |
| DOCX | `word/document.xml body/p[1]` uses bold for a pseudo-heading (medium). `word/document.xml body/p[3] wp:docPr[@id="1"]` has no alt description for a meaningful image (high). | Verify Word Navigation Pane behavior, screen-reader use, and alt-text quality. |
| Unsupported | Record the digest, mark the format `unsupported`, and mark observations `not-run`. | Assign a reviewer or replace it with a supported format and review the replacement. |

In Word, apply **Home > Styles > Heading 1** to the pseudo-heading. For the meaningful image, use the picture's **Alt Text** pane to describe its purpose; don't mark it decorative. Save a separate reviewed copy and rehash the original. In the example, follow-up XML inspection finds outline level `0` for `Trail counts` and the image's `descr` value `Marker identifying the north trail count station.` The metadata repair neither resolves the PDF finding nor completes any manual checks.

| Fixture | SHA-256 |
| --- | --- |
| `counts.pdf` | `c1faba98231745088d0f6ff125e4ba14e78321aafa833e04779d60071f94d510` |
| `counts.docx` | `60b1204db75e8f3edacfbc4bc7ab55f9e69b2c1cbe8cb8a94df1cc31639c4d0d` |
| `counts.xyz` | `9360f9d5ab53edcf33d36241f5e3da23e7bd3eb19f6a5e50773b3388a7cdc41f` |
| `counts-reviewed.docx` | `7db1d16b300ecf6b736bf042c31e61f58ad23a8701e878815bf3bd0297981fe1` |

## Replay the two receipts

From the repository checkout, set `FRAGMENT_08103_PYTHON` to the absolute path of a trusted, preinstalled Python 3 executable and `FRAGMENT_08103_SCRATCH` to an absolute disposable scratch directory. Run `node --test test/research-supplement-packaging/office-workbook-and-document-accessibility-review.test.mjs`. Without both opt-ins, the test is skipped. It generates small offline XLSX, DOCX, PDF, and unsupported specimens and deletes them afterward. The observer only reads its own specimens, including a fixed classic-xref PDF shape; it does not accept user documents or act as a general Office/PDF accessibility scanner.

### Native format metadata replay

This separate replay uses the same copy-only review and digest procedure above, but checks different metadata on different specimens. Neither replay substitutes for the other.

From the checkout, set `AIO_OFFICE_SCRATCH` to the absolute path of an existing disposable scratch directory and run `node --test test/research-supplement-packaging/native-tail-supplement-formats.test.mjs`. Without the scratch opt-in, both the metadata and [scoped revision](derivative-output-provenance-review.md#native-scoped-revision-replay) checks skip. For the combined PDF/XLSX case, also set `AIO_OFFICE_PDFTOTEXT` to the absolute path of a trusted, preinstalled `pdftotext` executable. Without it, that entire case skips and native PDF evidence stays open.

| Criterion | Fixture check |
| --- | --- |
| `df870ea5d34d` | Locate `PDF.TH.ASSOCIATION` at page 1, table 1, `TH 10 0 R` (MCID 0). Rescan a separate copy with column scope: the copy reports `metadata-present`, while the original still reports `unassociated-header`. Page 1 of both PDFs yields the same extracted tokens. `PDF.READING-ORDER` and `XLSX.TABLE.REVIEW` at `Counts!A1:A2` remain `manual-open`. |
| `f32b5b99b8c1` | Locate `DOCX.TABLE.HEADER` at table 1, row 1 and `PPTX.SLIDE.TITLE` at slide 1. Rescan separate copies with the header-row flag and title placeholder; keep the original findings and pins. DOCX and PPTX reading-order checks remain `manual-open`. The unsupported format reports `FORMAT.UNSUPPORTED` (`manual-open`), not a clean result. |

Each test creates and removes a fresh synthetic directory. The PDF command uses fixed arguments, no shell, a 15-second timeout and a 64 KiB output bound; text extraction does not establish semantic reading order. The stored ZIP and xref writer patterns are adapted from the checkout's `test/native-office-lineage.test.mjs`. The Office checks inspect only bounded, first-party XML parts. No Office app or service, browser, network, install, or real submission is involved. Sight, assistive technology, semantic reading order, and the manual workbook table review remain untested. These fixture criteria do not establish application behavior, standards conformance, or submission approval.
