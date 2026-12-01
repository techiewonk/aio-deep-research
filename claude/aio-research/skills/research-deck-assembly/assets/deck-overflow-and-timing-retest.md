# Retest talk timing and equation overflow

Keep the reviewed source unchanged. Identify the slide by ID and source location, not just by PDF page number. Rebuild a separate revision after editing and check the same slide again. These are two separate synthetic cases; neither is a general-purpose deck or TeX checker.

## Six-minute notes in a four-minute slot

- Review the pinned editable plan and sum the notes in slide order. The draft budgets 75 seconds for `setup` and 285 for `synthesis`: 360 seconds in a 240-second slot. Report both the 120-second overrun and the overlong `synthesis` body (11 lines against the fixture's five-line threshold).
- Shorten the synthesis to the result and its limit, and cut its notes to 165 seconds. The revised plan totals 240 seconds. In fresh PDFs for both source revisions, compare the rendered text with the corresponding editable outline: page 2 keeps its assertion title and goes from 11 body lines to 2. An old source pin does not validate the revision. These are planned durations, not a timed rehearsal.

## Assertion title and overflowing equation

- Compile the exact editable source. Retain the real warning from the compiler log, including its line range. This run reported `Overfull \hbox (673.2425pt too wide) in paragraph at lines 20--20`. The log brackets the warning inside `equation`, and reopening the pinned source puts the equation on line 20, under the assertion title “Each term contributes to the total”. The same title identifies page 2 of the rendered deck.
- Check the actual frame as well as the log. At 72 dpi on the 400 × 225 raster, the fraction bar had 348 consecutive dark pixels ending at the physical right edge (x=399). That measured clipping is separate from the warning, which reports excess beyond the text area.
- Rewrite the expanded numerator as the equivalent indexed sum. Recompile, reopen the corrected source, and inspect page 2 again. The overfull warning cleared; the rightmost equation ink was at x=85, with zero dark pixels at the right edge. The test emits the warning, geometry, and source, PDF, log and raster digests for each run. The measurements above are from MiKTeX-pdfTeX 4.27 and Poppler 24.04.0; the test asserts the clipping and correction rather than exact compiler-specific values.

## Shared visual and notes proof

For both cases, reuse the separate offline HTML proof. `deck-visual-evidence.test.mjs` independently checks that a pinned review flags the clipped legend and conflicting recorded number, rejects stale findings, and that the public derivative lacks the seeded note found in the private copy. The companion `deck-notes-revision-proof.test.mjs` can additionally measure the clipped legend in a browser and check the rendered notes-free derivative. Its asset records an earlier screen observation; the browser check was not rerun for this PDF proof. No test runs OCR. The derivative is a known notes-free projection, not a sanitizer for arbitrary presentation files.

## Run from a checkout

Set `AIO_TEST_SCRATCH` to an existing absolute scratch directory and `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFTOTEXT`, and `AIO_TEST_PDFTOPPM` to absolute paths to trusted, preinstalled binaries. pdfLaTeX needs the local standard `article` class and fonts. The test accepts only its fixed, hash-pinned synthetic TeX, disables shell escape and automatic installs or generation, and removes the temporary build directories. Missing tools skip the corresponding render test, not the source checks.

```sh
node --test test/research-deck-assembly/deck-overflow-and-timing-retest.test.mjs test/research-deck-assembly/deck-visual-evidence.test.mjs test/research-deck-assembly/deck-notes-revision-proof.test.mjs
```

The shared browser check requires a separate opt-in: set `DECK_NOTES_PROOF_CHROMIUM` to an absolute path to trusted, preinstalled Chrome or Chromium. It uses a disposable profile and offline page loading; without the setting no new browser result is inferred.
