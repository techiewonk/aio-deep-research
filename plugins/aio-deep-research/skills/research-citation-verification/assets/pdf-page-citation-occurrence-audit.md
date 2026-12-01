# Native PDF citation occurrence audit

Criterion `9711bcd8b29c61ce5b2b7e8a9f88a61ab23999d9735ecde31a5d7f61b92fca1e` · group `S-30003522d77028d9`. These are expected assertions for a first-party synthetic fixture, not a recorded verification run.

## Run from the checkout root

Set these PowerShell variables to trusted **existing local** paths. Use an installed Poppler `pdftotext` executable and an existing disposable scratch parent, not a system or browser profile directory. The placeholders are not discovery commands.

```powershell
$env:AIO_NATIVE_CITATION_PDF = '1'
$env:AIO_TEST_PDFTOTEXT = 'C:\trusted-tools\poppler\bin\pdftotext.exe'
$env:AIO_NATIVE_CITATION_SCRATCH = 'C:\existing-disposable-scratch'
node --test test/research-citation-verification/scripts/check-pdf-page-citation-occurrence-audit.test.mjs
```

Without opt-in the test is skipped and the native observation stays open. The test uses a fresh subdirectory, passes fixed arguments without a shell, bounds execution time and output, and removes the scratch files on completion. It runs no installer, fetches nothing, and passes only its own generated PDFs to the converter. A missing tool, extraction error, or unsupported converter behavior does not count as evidence.

## Expected assertions

- **Original —** For an authorized PDF with one unreadable page, reconcile marked occurrences to held references, keep page coverage incomplete and separate structural failures from semantic findings. The fixture is created locally for this test. The original PDF yields text from physical pages 1 and 3 and no text from the image-only physical page 2. The two `[@tiles]` markers reconcile to the held bibliography; `[@unheld]` is a structural finding on page 3, not a semantic verdict. Resolving that finding and supplying all verdicts must still leave coverage incomplete because page 2 yielded no text.
- **Consolidated —** Require distinct prose and caption verdicts for one key and invalidate the receipt after either the caption or bibliography changes. The prose occurrence of `tiles` has a recorded `supported` verdict with an exact held passage; the caption occurrence of `tiles` has a separately supplied `no-supporting-passage` verdict. Omitting the caption verdict leaves its occurrence unresolved. Re-extracting the caption-only replacement PDF or replacing only the bibliography bytes independently makes the old receipt stale; no old semantic verdicts replay.

The local adapter takes exact PDF bytes plus a caller-held output slot for each physical page; it does not open PDFs or discover their page counts. It pins the PDF, raw per-page outputs, bibliography, and verdict-bound source bytes. Locations describe lines and columns in extracted text, not visual positions. The adapter reuses the held citation worklist and receipt checks for individual `[@key]` markers and `Caption: ` lines. The supplied semantic verdicts test recording and replay; text extraction and literal passage matching do not establish entailment.

Still open: handling of arbitrary or real manuscripts and authorization for them, OCR and recovery of unreadable content, unmarked citations and general PDF layout/reading order, human semantic or submission review, and actual visual or assistive-technology results. A successful no-text extraction does not establish that a page is blank or unreadable to a person.
