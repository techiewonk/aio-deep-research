# Native panel audit fixture

This checkout test generates fixed, first-party synthetic exports from a pinned row ledger. It compares native output, not a review receipt. The PDF/PGM probes follow the clipped two-panel and paired-panel composition tests; the keyboard probe follows the private DevTools-pipe test in `test/research-figure-audit/mobile-keyboard-observed-proof.test.mjs`.

## Run from the source checkout

Use Node.js 22 or later, trusted preinstalled Poppler tools, and existing absolute disposable scratch directories. Set only paths you have independently identified as trusted installed executables; the tests do not search `PATH`. Chromium is needed only for the interactive parity case.

```powershell
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:AIO_NATIVE_PANEL_SCRATCH = 'C:\absolute\path\to\existing\disposable-scratch'

# Optional: also enable the interactive parity case.
$env:AIO_TRUSTED_CHROMIUM = 'C:\absolute\path\to\preinstalled\chromium.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\absolute\path\to\existing\disposable-browser-scratch'

node --test test/research-figure-audit/native-tail-panel-audit.test.mjs
```

Unset prerequisites skip the corresponding case and leave its native observations open. Bad paths or tool failures fail the opted-in case. Calls use fixed arguments, no shell, time limits, and bounded output. PDFs go through Poppler on stdin. Chromium opens only fixed generated data pages with a restrictive CSP, offline DevTools network settings, and a fresh private headless profile; it does not use an existing browser session. No downloads or installs are part of this check.

## Expected evidence

| Criterion | Original case | Consolidated case |
| --- | --- | --- |
| `cfcad635b361` | The vector PDF and its control raster show both observations in A and B. Narrowing only the raster export's B axis removes `P04` from the native pixels. | B presented with A's source digest is rejected. The clipped export loses only B's second mark; A's measured finding is unchanged. |
| `0606eb238ff3` | Native text extraction still matches all four mapped rows. Native pixels show no label ink for white-on-white B, and the page is 288 pt wide rather than 300 pt (4 in rather than 4⅙ in). Both issues block rendered approval. | The shared three-panel repair check rejects swapped source bytes and an out-of-bounds crop. It requires a new exact-build target and a new native composite render. |
| `39252d9f1114` | The three-panel composition agrees with the standalone A/B/C probes. On repair, only B is rerendered as a standalone panel; A/C's prior layers and measured findings are reused. The final composite is rendered anew, including the newly positioned `P03`. | Independent swapped-source and crop negatives both fail. The revised build digest differs, so the first build's review cannot stand in for review of the repaired artifact. |
| `a80e26d3fcec` | The refreshed browser reports `P03 12 mm` against a stale PDF that Poppler reads as `P03 10 mm`, so that pair is rejected. The matching revised PDF is the control. | At a 320 CSS-pixel viewport with offline networking, actual Tab and Enter input selects `P03`. The meter, visible tooltip, and selected-row fallback match the pinned ledger. Changing just the tooltip yields `tooltip-mismatch`. |

TAP diagnostics are intended to report the native tool versions, measured artifact hashes, page width, and browser observations. These are fixture-specific expectations, not observed results from authoring this test. No physical print or human sight review, publication approval, or assistive-technology result is established. Those observations remain open on the exact final build even if the automated checks pass.
