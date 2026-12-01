# Audit quantitative backlinks and exhibits in a synthetic PDF

From the source checkout, select the absolute path of a trusted, locally installed Poppler `pdftotext` and run the shared check. For example, in PowerShell, replace the executable path with your own:

```powershell
$env:AIO_TEST_PDFTOTEXT = 'C:\Tools\poppler\bin\pdftotext.exe'
node --test test/research-claim-audit/scripts/check-native-pdf-quantitative-backlinks-and-exhibits.test.mjs
```

Without that selection the test skips; the native observations remain open. The test sends a fixed two-page PDF to `pdftotext` once, with fixed arguments, a disposable working directory, time and output bounds, and no shell or network. It adapts the checkout's first-party paired fixture by repeating the final pair and reuses the claim-audit page sweep on extracted text. The audit locates records by physical page and zero-based UTF-16 offset after trimming each extracted line; the PDF SHA-256 binds the report to the exact input.

| Criterion | Expected assertions |
| --- | --- |
| `e303f9680c4f` | Page 1 prose `C1` reports `1.3` after rounding; table cell `T1` reports exact `1.25`. Their PDF link annotations point to the same result destination on page 2, which contains the ledger digest. Both trace to `R1`, its exact paired inputs and the same code digest and line evidence. `F1` traces its two operands to source lines, but the combined expression is absent from the pinned source and the named destination is broken. Unmapped primary output `U1` on page 2 and a same-input rerun from a different source revision are reported separately. |
| `b2022e2be920` | The sweep finds undeclared `73%` and plot `P1` on physical page 2. The embedded vector marks come from the earlier fixture generator, and the revision extracted from the PDF differs from the current generator's source digest. Both are findings with page locators, not truth verdicts. |

`pdftotext` supplies text and page breaks. Link resolution is a structural check of the annotations and flat named destinations in these exact fixture bytes, not an observation of clicking the links. The formula check is a literal check in one pinned source snippet, not a search for equivalent algorithms. OCR, general-purpose exhibit discovery, visual layout and link navigation, assistive-technology behavior, and scientific or independent human review remain open. These are expected results, not a test-run receipt.
