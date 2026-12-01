# Check deck timing and PDF parity

Hold a deck if the talk exceeds its slot or if a slide is dense, missing, or changed in the exported PDF. These are separate checks: a matching page count does not prove matching content, and a matching PDF does not prove that the talk fits the slot.

1. **Freeze the editable source.** Record the source SHA-256, ordered slide IDs, expected title and essential text per slide, and the planned time for each slide. Keep presenter notes out of the public source. Budget transitions and pauses explicitly if they count toward the slot.
2. **Check the budget.** Sum the planned durations and report the difference from the target. After cutting, recompute against the revised source pin. Planned timings are not a timed rehearsal.
3. **Inspect the exact export.** Record the PDF SHA-256, renderer/version, and inspection size. Count pages from the actual PDF, then compare each page with its expected slide in order. Check headings, statements, and figure or table labels where relevant. For a real deck, inspect the rendered pages as well as extracted text: extracted words can survive even when the corresponding mark is clipped or obscured.
4. **Try one concrete audience task.** For example, ask “What should we try next, and on which slide?” Look for the answer on the rendered slide, not in the notes or outline. Record the slide and answer, the size used for inspection, and any ambiguity. Recheck after the cut or export changes; do not carry a result over to changed bytes.

## Synthetic checkout replay

The editable source is a three-slide, plain-language outline (`setup`, `result`, `next`), rendered to PDF through local pdfLaTeX. It describes a paper guide tried on two empty boxes; it is not a report of a real experiment. The replay separates three cases:

| Case | Timing plan | PDF check |
|---|---|---|
| Dense draft | 80 + 230 + 170 = 480 s, 120 s over a 360 s slot | All three pages are present; the result has 14 body lines and small body text. |
| Missing export | Same pinned 480 s plan | There are two pages for three slides; `next` is absent. |
| Shortened revision | 80 + 175 + 105 = 360 s | All three pages match the revised source in order. On page 3 the next check is to try the guide on a full box. |

The fixture checks no more than five body lines per page, body-word bounding boxes at least 16 PDF points high, words inside the chosen margins, and visible ink inside each word's box on a 720 × 405 raster at 72 dpi. These are fixture thresholds, not universal typography rules. The revised result also keeps the scope limit visible: only empty boxes have been tried. The PDF is a bounded text-only case; no chart is needed. For the separate clipped-legend and conflicting OCR-record example, follow the existing synthetic visual-evidence replay in the skill. That gate checks declarations, not live OCR. It also has a checkout case that keeps the seeded marker in private notes and excludes it from the notes-free HTML handoff.

From a source checkout, set `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFINFO`, `AIO_TEST_PDFTOTEXT`, and `AIO_TEST_PDFTOPPM` to absolute paths to trusted preinstalled executables. The test uses MiKTeX with installation and shell escape disabled, or TeX Live with shell escape and automatic TeX/font generation disabled. If tools are not selected, the render case is explicitly skipped; timing arithmetic and comparison-logic tests do not replace it.

```sh
node --test test/research-deck-assembly/deck-timing-and-export-parity.test.mjs test/research-deck-assembly/deck-visual-evidence.test.mjs
```

The diagnostics print SHA-256 digests of the outline, editable TeX, and PDF for each build. Set `AIO_TEST_SCRATCH` to an existing local scratch directory and `AIO_TEST_DECK_KEEP=1` to retain the run directory for visual inspection. In the MiKTeX 26.5 NEXT / Poppler 24.04.0 local replay, the revised outline was `1ef134fdc86db9772fbac6405301c0dbb6c61a885f048961afb101002a43c7b6` and its PDF was `0483249b392523036a4be8b5d039626457017d864e4c6933e0bd22deba312072`; a different toolchain may produce different PDF bytes. Bind your observations to the artifact you actually inspect.

This is one layout and answer-finding check. It is not a reader study, measured delivery, a screen-reader or tagged-PDF test, an accessibility certification, or permission to release the deck.
