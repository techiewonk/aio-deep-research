# Evidence-linked talk deck review

Run this opt-in acceptance test from a source checkout. It generates editable TeX, renders intentionally defective PDF exports, and opens two script-free local HTML views of a synthetic tray-and-tiles ledger. It does not take a thesis, deck, presentation theme, or rehearsal recording as input.

Set these variables explicitly before running the checkout command:

| Variable | Select |
| --- | --- |
| `AIO_TEST_SCRATCH` | An existing absolute local directory for disposable output |
| `AIO_TEST_PDFLATEX` | A trusted absolute path to preinstalled MiKTeX or TeX Live `pdflatex` with the standard article class and fonts |
| `AIO_TEST_PDFTOTEXT` | A trusted absolute path to preinstalled Poppler `pdftotext` |
| `AIO_TEST_PDFTOPPM` | A trusted absolute path to preinstalled Poppler `pdftoppm` |
| `AIO_TRUSTED_CHROMIUM` | A trusted absolute path to preinstalled headless Chromium or a compatible Chromium browser supporting the private debugging pipe |

```sh
node --test test/research-viva-preparation/native-observed-viva-timing.test.mjs
```

A missing opt-in skips the shared test; it does not count as acceptance. No tool is discovered through `PATH` or installed. TeX shell escape and automatic installation are disabled; the browser uses a fresh offline profile and no injected JavaScript. The test removes only its own scratch subtree.

| Criterion key | Expected assertion |
| --- | --- |
| `c9677d0a2ad4` | The held export is an exact hashed PDF. On S3, the TeX log reports an overfull title, the overflow tail is absent from extracted text, and title ink reaches the raster edge. Its declared notes exceed the slot by 45 seconds. |
| `e84795741cf3` | The planned main route totals 600 seconds and excludes B1/B2. Extracted PDF order swaps S2 and S3 against the editable order, and the deck checker rejects readiness. |
| `4510e3c72128` | Five editable TeX slides retain their order in the PDF. Exactly one result label is stale: S3 reads “One tile” in the export instead of “Two tiles”. |
| `91a29806f064` | Native Tab and Right Arrow advance through three radio stages at 320 × 420. Each active caption fits, and the final caption matches both the static fallback and the extracted PDF caption. |
| `d30a56f7158f` | The short route has a 480-second budget and a declared 540-second script. S3's figure is present in editable source and missing from the export's text and raster; figure-bearing exports are the positive raster controls. |

The shared held case reconciles all six slide IDs and each source revision/locator, exposes stale S3 notes, and stays held after the native clipping observation. Diagnostics bind the editable and compiled TeX, PDF, log, extracted text, result raster, and browser input bytes by SHA-256. Exact bytes and timing declarations are not evidence of live delivery, visual quality, or accessibility. Manual visual review, human rehearsal, assistive technology, user observations, and rights review are not run. The editable slides are TeX, not a separate office-format export.
