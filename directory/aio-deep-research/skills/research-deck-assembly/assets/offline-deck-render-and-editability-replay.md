# Offline deck checks

Use these synthetic checks to distinguish an approved source, a rendered slide, and an editable slide. A successful build is not evidence that figures fit or that a slide pictured in the export is still editable.

| Check | What the replay measures |
| --- | --- |
| Bilingual revision | Chromium flags a clipped heading and a 13-line overflowing English/French paragraph. The corrected render has no overflow and two lines within the four-line fixture limit. The test records the HTML and PNG SHA-256 for both revisions. The line count is a fixture readability threshold, not a general readability assessment. |
| Beamer figure and citation | Compile both revisions with the same local bibliography. On frame 1, compare the raster bounds of the red placement figure against the citation bounds extracted from the same PDF. Moving only the figure clears the overlap. Both PDFs retain the same citation and ledger text; output includes the source, PDF and raster pins. |
| Defense outline and notes | Print the exact public HTML to PDF and check the three pages against the outline in order. Compare the separate private notes with their approved input; verify the result source and locator. Replacing visible text with a hidden unsupported claim at the same byte length fails the deck replay check. Neither the approved HTML nor the PDF includes the hidden claim or the seeded private note. |
| Editable versus screenshot-only | Render a structured HTML slide, then render its screenshot as the only object of a second slide falsely labeled editable. The two PNGs match in this replay; the second slide has no native heading or paragraph. This is an HTML object and render check, not a test of native PPTX editing or rendering. |
| Shared visual hold | Measure the clipped result legend in Chromium. Windows OCR reads `24` from the same capture, while the pinned synthetic evidence gives `1`. Pass those observations to the existing visual review checker and check that it holds the result for both clipping and numeric conflict. The production public derivative comes from the same source kit and omits the marker present in the separate notes. The instrumented clipped draft is for inspection only. |

## Run in a checkout

Set `AIO_F147_SCRATCH` to an existing disposable offline scratch directory. Opt in to each check with absolute paths to trusted, already installed executables: `AIO_F147_CHROMIUM`, `AIO_F147_PDFLATEX`, `AIO_F147_PDFTOTEXT`, `AIO_F147_PDFTOPPM`, and `AIO_F147_POWERSHELL` (Windows PowerShell with preinstalled Windows OCR language `en-US`). The Beamer observation requires the local Beamer class. From the checkout root run:

```shell
node --test test/research-deck-assembly/offline-deck-render-and-editability-replay.test.mjs
```

The test uses fixed local inputs, separate disposable browser profiles, and no live services. Only the scratch copy permits the inline layout probe; the exported deck's security policy stays intact. Missing opt-in tools skip their checks. Do not treat a skip, exit code alone, or a review of different bytes as a visual pass.
