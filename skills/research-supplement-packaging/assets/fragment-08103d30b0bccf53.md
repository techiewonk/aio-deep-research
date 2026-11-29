# Review supplement accessibility before staging

Pin each original and reviewed copy by SHA-256. Keep findings, repair notes, and retest results with the digest of the exact file inspected. Staging checks bytes, not accessibility. Stage only the revision that was reviewed and approved separately.

## Workbook receipt

1. Record generic sheet names, merged headers, and groups whose meaning is conveyed only by fill color. Give sheet and cell addresses. In the example these are `Sheet1` and `Sheet2`, `Sheet2!A1:B1`, and `Sheet2!A2:A3`.
2. Create a new copy; don't save over the source. Add `Group`, `Dawn`, and `Dusk` at `Sheet2!C1:C3`. Compare every original cell by sheet, coordinate, type, and exact value, then rehash the original. The example's numeric values remain `7` and `11`; only the second worksheet package member changes in the copy.
3. Resolve the internal links against both revisions and record the exact destinations. In the example, `Sheet1!A1 → Sheet2!B2` and `Sheet2!A1 → Sheet1!A1` resolve before and after the change. This is a structural navigation retest, not a live Excel keyboard or screen-reader retest. Leave both manual checks open and keep the unchanged sheet-name and merged-header findings visible.

## Submission document receipt

| Format | Observed in the example | Still open |
| --- | --- | --- |
| PDF | Catalog object `1 0 R` declares `en-US` but has no structure tree (high severity in this example). | Verify actual reading order and screen-reader use in a trusted viewer. Missing tags alone do not identify the actual reading order. |
| DOCX | `word/document.xml body/p[1]` uses bold for a pseudo-heading (medium). `body/p[3] wp:docPr[@id="1"]` has no alt description for a meaningful image (high). | Verify Word Navigation Pane behavior, screen-reader use, and alt-text quality. |
| Unsupported | Record the digest and mark the format unsupported and observations not run. | Assign a reviewer or replace it with a supported format and review the replacement. |

In Word, apply **Home > Styles > Heading 1** to the pseudo-heading. For the meaningful image, use the picture's **Alt Text** pane to describe its purpose; don't mark it decorative. Save a separate reviewed copy. In the example the follow-up XML inspection checks both the heading style's outline level and the image's `descr` attribute. The metadata repair neither resolves the PDF finding nor completes any manual checks.

The repository fixture test is opt-in: set `FRAGMENT_08103_PYTHON` to the absolute path of a trusted, preinstalled Python 3 executable and `FRAGMENT_08103_SCRATCH` to an absolute disposable scratch directory, then run the fragment's Node test from the repository checkout. It generates small offline XLSX, DOCX, PDF, and unsupported specimens and deletes them afterward. The fixture observer does not accept user documents and is not a general Office/PDF accessibility scanner.
