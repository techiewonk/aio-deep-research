# Two-round render review

A successful compile is not a layout pass. This local exercise measures two synthetic clipping markers on the exact PDF from each build, and rejects a later review that accidentally opens the earlier PDF. Keep the original and both build outputs in separate archive slots. Nothing here promotes a render or authorizes submission.

## Run the synthetic proof

From a source checkout with Node.js and explicitly installed MiKTeX `pdflatex` and Poppler `pdftoppm`, set `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFTOPPM` to their absolute executable paths, then run:

```text
node --test test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
```

Without either variable the command checks only CLI argument rejection; the compiler/rasterizer proof is reported **not run**. The proof compiles a fixed first-party source (same bytes for all three builds), once per isolated directory, with the package installer and TeX shell escape disabled. It captures the original, a wide first round, and a narrower second round. To retain the complete synthetic artifacts, set `AIO_TEST_RENDER_SCRATCH` to an absolute local scratch directory and `AIO_TEST_RETAIN_RENDER_EVIDENCE=1`. The test reports the new evidence directory. Otherwise it removes the temporary evidence after the run.

## Replay the evidence

From the skill bundle, use the checker against the **trusted, quiescent synthetic archive**, never arbitrary PDFs:

```text
node scripts/check-two-round-render-review.mjs EVIDENCE_DIR RETAINED_MANIFEST_SHA256 ABSOLUTE-PDFTOPPM
```

Retain the manifest SHA-256 outside the archive at freeze time. Do not refresh it in response to a mismatch. The evidence directory holds `review.json` (UTF-8 `JSON.stringify(record, null, 2)` plus LF, no BOM). Use `schemaVersion: 1`, `kind: "synthetic-two-round-render-review"`, `sourceSha256` for `paper.tex`, `claimSha256` for `claim.txt`, and `proposedClaimSha256` for `proposed-claim.txt` or `null` if no proposal. The `builds` array lists `original`, `round-1`, and `round-2` in that order. Each entry has `id`, `configurationSha256`, `logSha256`, and `pdfSha256` for the separate `<id>.tex`, `<id>.log`, and `<id>.pdf` files. Set `round-2-reviewed.pdf` to the exact bytes presented for the second review. Files must be regular files, nonempty, and at most 64 KiB.

The checker measures visible widths of the fixed red table and blue figure markers on page 1 at 72 dpi. The wide first round retains widths of 70 and 60 pixels; the narrower second round shows 45 and 40 pixels, respectively. Findings carry only the affected build ID and PDF digest. If the reviewed bytes are the first PDF, the checker reports the review digest mismatch and does not treat those bytes as the second render. The measurements on the archived second PDF remain separate evidence. In the scope variant, a proposed change from association to causation blocks the formatting-only review; the proposal is retained separately and is not compiled. Restore the original or first PDF by copying its archived bytes to a clean destination and checking its SHA-256 against the frozen manifest.

Exit 1 (`blocked`) reports clipping, a stale review PDF, or the rejected edit. Exit 2 (`invalid-evidence`) reports malformed, unreadable, or unpinned evidence, including a failed rasterizer. Exit 0 (`narrow-checks-current`) means no blocker was found within the synthetic check, not that a final PDF was verified. The checker is read-only and always withholds promotion.

Report general PDF layout inspection, manual visual review, accessibility, and venue compliance separately as not run unless you actually perform them. This proof does not authenticate compilation or reviewer authority, test arbitrary PDF geometry, or replace a fresh review for an actual manuscript.
