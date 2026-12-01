# Check five-minute deck exports and timed notes

This checkout test uses one synthetic deck across two revisions. It compares the actual PDF page order and text with the fixture's approved plan, then checks that the edited HTML, PDF, and private timed notes belong to the same revision. The synthetic plan stands in for an approval; this does not record a real approval.

## Run from a checkout

From the checkout root in PowerShell, substitute trusted, preinstalled executables and an existing local disposable scratch directory. Run offline. The test prints fixed local HTML pages with Chromium, reads the PDFs with `pdftotext`, and removes its scratch subdirectory. It uses a fresh private headless profile for each browser call, no external resources, fixed arguments without a shell, and per-process time and output limits. It does not download or install tools or use an existing browser profile.

```powershell
$env:AIO_TEST_DECK_LINEAGE_CHROMIUM = 'C:\path\to\installed\chrome.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\path\to\installed\pdftotext.exe'
$env:AIO_TEST_SCRATCH = 'C:\path\to\existing\offline-scratch'
node --test test/research-deck-assembly/scripts/visual-evidence.test.mjs
```

Missing settings skip the entire native test; invalid selections or tool failures fail it. These are expected assertions, not observed results:

| Criterion | Expected assertion |
| --- | --- |
| `e7fa0db77b65` | The prior PDF has three pages for four planned slides; `backup` is missing. The private timing record totals 325 seconds against 300, with all 25 excess seconds on `result`. The timing record must match the plan digest, slide IDs, titles and cues. |
| `c0a07e3a6528` | Chromium sees four editable HTML slides against three pages in the prior PDF. The new PDF matches all four edited slide IDs, headings and body lines in order. A reopened digest manifest pins the updated plan, editable HTML, PDF and private notes and rejects the old PDF. Edited notes total 300 seconds, align with the edited slide text and budget, and reject stale notes even if relabeled with the edited plan's digest. |
| Both, shared | Chromium measures hidden horizontal overflow on the old result legend, but not on the repaired one. The seeded OCR claim `7` conflicts with the PDF text-layer value `1`; `1` is the agreeing control. The existing visual-evidence checker is expected to hold the old result for both reasons. The seeded confidential marker is present in the private PDF extraction but absent from the notes-free HTML and PDF extraction. |

Diagnostics identify the plans, sources, PDFs, extracted text, notes, and updated pair by SHA-256. Planned durations are not a measured rehearsal. The OCR claim is stipulated; neither the extraction nor the declaration checker runs OCR. Chromium layout and text extraction do not replace human visual review, assistive-technology testing, or user testing. This covers editable HTML, not native office-format editability. The notes-free file is a projection of known fixture content, not an arbitrary PDF sanitizer. Rights and release approval remain untested.
