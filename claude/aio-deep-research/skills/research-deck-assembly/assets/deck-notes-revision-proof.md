# Replay timed notes after a figure revision

Keep the reviewed outline, notes, evidence, and figure from the earlier build. Make a new build rather than replacing that packet. A figure change can make a note stale even when the measured result is unchanged.

1. Tie each result slide to its claim ID, held evidence digest, source revision, and locator. In the synthetic replay, the held value is at `/meanDifference`: across three pairs, the difference was 1 unit on average. The lay wording is reviewed and pinned anew; it is not edited over the previously reviewed result text.
2. Before building, compare the actual figure bytes and draft notes bytes to the pins recorded when that note was reviewed. If the figure differs, hold the note; if the note differs, review it rather than reusing the old decision. The checkout replay does this as a preflight and creates no output for a held note. `deck.mjs` itself does not enforce a note-to-figure pin. Recheck the new figure, refresh the note, build to a fresh directory, and verify that the editable outline, build receipt, and rendered image agree on the exact revised PNG.
3. Rehearse in slide order and record time by slide ID, not position alone. The three-slide fixture declares 12, 25, and 8 seconds against a 45-second budget. The result note repeats the checked wording, and the timed brief points to the exact held evidence. These are planned durations, not measured delivery times.
4. On an image-only result, do not write a numerically specific note while the visual finding is unknown, conflicting, or stale. Inspect the current render yourself and record the number and exact deck digest. The separate two-slide fixture uses a path-drawn value, not selectable digits. A corrected layout and a fresh matching declaration still do not substitute for inspecting the rendered revision. The replay uses stipulated OCR strings; it does not run OCR.
5. Inspect the notes-free viewing file and the intentionally clipped draft separately. In the supported screen render, the clipped draft truncates the legend and its declaration also records a numeric conflict. The unmodified public HTML from the refreshed build displays the full caption and revised marker. The fictional rehearsal marker remains in the private notes and is absent from the public HTML bytes and rendered slide text. Keep the private directory local. The public file is a notes-free projection, not evidence of stripping notes from an arbitrary presentation file.

## Run from a checkout

```sh
node --test test/research-deck-assembly/deck-notes-revision-proof.test.mjs
```

To opt into the visual test, set `DECK_NOTES_PROOF_CHROMIUM` to the absolute path of a trusted, preinstalled local Chrome or Chromium executable. The test uses a fresh profile, a debugging pipe, and offline page loading; it does not download a renderer. No renderer means an explicit visual skip, not a pass. Setting `DECK_NOTES_PROOF_TMPDIR` to an existing scratch directory preserves synthetic PNG screenshots there for independent visual inspection. Inspect the image-only result and the legend at the reported viewport; review the entire notes-free derivative as well.

In the checkout run with Chrome 158 at a 1024 × 1320 viewport and scale 1, the [seed](visual-evidence/seed.html) and [corrected](visual-evidence/corrected.html) both visibly read `42`. The seed cuts off `Sample group`; the corrected view shows the full label. The refreshed public deck shows all three slides and the revised figure. This is a screen-render observation, not an OCR result.

This replay covers editable outline JSON and rendered standalone HTML. It does not verify native presentation files, other renderers or viewport sizes, print/PDF output, audience comprehension, or release readiness.
