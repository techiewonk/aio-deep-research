# Native keyboard figure replay

This fixture checks whether a keyboard selection updates two figure panels, a value summary, a caption, and a table in the delivered local build. The generated pages contain only synthetic readings. The initial `P01` selection shows `P01 4 mm` and `P02 7 mm`; the `P03` selection should show `P03 12 mm` and `P04 15 mm`. A separately frozen SVG provides the static reference for `P03`.

## Run from the source checkout

Use Node.js 22 or later and a trusted, preinstalled Chromium executable. Supply absolute local paths to the executable and an existing disposable scratch directory. Neither command searches for Chromium or installs software.

```powershell
$env:AIO_TRUSTED_CHROMIUM = 'C:\absolute\path\to\preinstalled\chromium.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\absolute\path\to\existing\disposable-scratch'
node --test test/research-figure-audit/scripts/check-native-observed-keyboard-figure.test.mjs
```

To print a JSON replay receipt from the same checker, run `node skills/research-figure-audit/scripts/check-native-observed-keyboard-figure.mjs` from the checkout. The test skips without both settings; the standalone checker requires both. A missing executable, browser error, or timeout is not a pass. The replay starts headless Chromium with a fresh private profile and a private DevTools pipe. It loads only fixed, CSP-constrained data pages, blocks external resource URLs, and applies offline network conditions before navigation. It does not open an existing browser session.

## Expected observations

| Criterion | Expected assertion |
| --- | --- |
| `8c997d3eee6f` | At 320 CSS px, Tab, Tab, Enter selects `P03` with a trusted keyboard activation. Both panels and the alternative table show the two `P03` rows. Tabbing to the first point reveals its ledger value. A tooltip-only mutation fails with `tooltip-mismatch`. |
| `5ca979db7366` | At 320 CSS px, the tooltip is initially hidden after selection. Both actual pointer hover and, in a separate replay, keyboard focus expose `P03 12 mm`. The table and ledger agree; `P03 99 mm` fails. |
| `7fd872123bad` | The offline 320 CSS px replay matches the frozen SVG and the table, not just the plotted mark. The test pins and reports the fixture, ledger, and static-reference digests. |
| `2aedbd3713a8` | At 360 CSS px with no horizontal overflow, a keyboard-only change from `P01` to `P03` updates both panels, the values summary, and the caption from the same local data. |
| `14550147daa2` | A build that starts on `P03` is rejected before any key is sent when the case requires `P01`. In the stale build, the keyboard selects `P03` and the panels update, but the table still shows the two `P01` rows; the receipt records an `alternate-view-values` failure with those actual rows and the expected `P03` rows. |

The receipt records the browser version, build digest, observed viewport, offline state, dispatched keys, and actual and expected values for failed assertions. The rows above are expectations, not observations from an acceptance run. Human usability and visual review, assistive technology, actual-user observations, and rights review were not run. This check does not establish accessibility conformance or approve a figure for publication.
