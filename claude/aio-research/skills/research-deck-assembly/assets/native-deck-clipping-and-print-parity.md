# Native deck clipping check

This opt-in check uses the checkout's synthetic outline, notes, paired result and figure. It writes only synthetic fixtures to fresh disposable scratch. It does not open a deck from the user's files or use a browser session. The outline is a fixture for the approved input, not evidence of live approval.

From the checkout root in PowerShell, substitute trusted preinstalled executable paths and an existing local disposable scratch directory. Use an offline environment; the browser also runs with background networking disabled, blocked name resolution, no external page resources and a fresh private headless profile per invocation. No install, download, server or browser login is needed.

```powershell
$env:AIO_TEST_DECK_LINEAGE_CHROMIUM = 'C:\path\to\installed\chrome.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\path\to\installed\pdftotext.exe'
$env:AIO_TEST_SCRATCH = 'C:\path\to\existing\offline-scratch'
node --test test/research-deck-assembly/native-tail-deck-clipping.test.mjs
```

Missing selections skip the test and leave the native checks open. Invalid or failing selections fail the opted-in test. Arguments are fixed, with no shell; each call has a timeout and an output cap. Scratch is removed on normal test teardown. Test diagnostics carry hashes and measurements, not private-note contents.

| Criterion | Expected assertion when opted in |
| --- | --- |
| `7bce694ed47b` | Render both revisions in Chromium. Reject the earlier screenshot's source digest against the current source and accept the current binding. The prior legend fits; only the current result slide has hidden horizontal legend overflow. |
| `c569d50e6a1d` | Start with the synthetic approved-outline fixture. Check each slide's frame/title bounds and order, preserve its source notes and detect the prototype labeled editable as a loaded image with no editable text/cell. Chromium must perform an actual typed-text insertion into the source body and result cell. |
| `fb1c9a4142a5` | The figure and equation load as images; the source body and result cell are editable in HTML, and the printed equation is labeled raster-only. Page-by-page `pdftotext` output must preserve slide order, body text, numeric table values and private notes in the private rendered copy. |
| All three, consolidated | The native geometry check flags the clipped legend on `result`. Compare the seeded OCR claim `7` with the public PDF's native text-layer value `1`, with an agreeing control. Strip notes before printing; the positive-control private PDF contains the notes, while the public HTML source and public PDF extraction omit them, including the confidential fixture marker. |

**Open / not tested:** live OCR, human sight and visual approval, and actual assistive-technology results. `pdftotext` reads the text layer; it is not OCR and does not prove pixels are legible. Bounds and editable HTML observations do not establish office-format editability, and notes omission from source plus extraction is not a general PDF sanitization claim. This write-up describes assertions, not observed pass results.
