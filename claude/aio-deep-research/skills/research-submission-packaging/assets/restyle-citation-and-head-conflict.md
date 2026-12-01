# Replay a restyle with competing draft heads

A formatting change can drop a citation or break a reference even when compilation exits successfully. Stop the candidate handoff while the selected draft has a competing head. A reviewed resolution permits a fresh check; it does not inherit the old result or authorize submission.

## Freeze, resolve, and replay

1. **Freeze the checkpoint.** Record the common base and both head digests, the approved restyle scope, and the last reviewed stage inputs and results. Retain the originals separately. If a head changes or the conflict has no reviewed resolution, withhold the candidate and record why. Do not run candidate checks on an arbitrary choice of head.
2. **Pin the resolution separately.** Bind the review to the observed head set, both exact competing revisions, and the resolved manuscript digest. Confirm what survived the merge. In the fixture, `Drop` disappears from usage, the competing draft contributes `Add`, and the section reference must be repaired. Confirm an intentional citation removal against the scope; if it was accidental or changes support for a claim, send it back for review. Do not edit the older drafts or refresh an old pin to clear a mismatch.
3. **Re-run mechanics on the resolved bytes.** Use a clean build directory, retain inputs and build evidence separately from the checkpoint, and check the final-pass diagnostics against the current manifest, requirements, and PDF. The recorded-build checker checks bindings and diagnostics; a zero compiler exit does not clear an unresolved reference. If the resolution still has a broken reference, record it and withhold. Repair in a new candidate and obtain a new resolution review before replaying.
4. **Verify the final usage only.** After mechanics pass, derive a citation usage manifest from the current candidate's final-pass AUX or a reviewed usage extraction. Pin the extraction and the bibliography receipt. Confirm all actually used keys match exactly; earlier usage and bibliography-only entries are not the final verification set. The fixture verifies `Keep` and `Add`; `Drop` is reported as unused, not verified. Record what was checked and return the fixed candidate for owner review, not release.

## Run the local synthetic tests

From a source checkout, set `AIO_TEST_PDFLATEX` to a trusted installed MiKTeX `pdflatex` executable's absolute local path and `AIO_TEST_PDFTOPPM` to a trusted installed Poppler `pdftoppm` executable's absolute local path. Optionally set `AIO_TEST_RENDER_SCRATCH` to an existing absolute local scratch directory. Run:

```text
node --test test/research-submission-packaging/restyle-citation-and-head-conflict.test.mjs test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
```

- **Restyle and conflict:** the first test file exercises an in-memory head gate and builds only its fixed synthetic TeX, with MiKTeX's installer and shell escape disabled. It archives the base, both heads, the resolved-but-broken draft, and the repaired candidate separately. It records the mechanical failure after the first resolution, then uses new final-pass evidence and the bibliography key preflight on the repaired draft. Without `AIO_TEST_PDFLATEX`, only the head-gate test runs.
- **Independent scope and render check:** the existing [two-round render review](two-round-render-review.md) verifies distinct log and PDF digests, blocks a proposed scientific edit during a formatting-only review, and attaches the measured table clipping only to the affected build ID and PDF digest. Its render proof needs both executables. It does not rely on the restyle test's results.

This proof does not merge real histories, run arbitrary TeX, verify source metadata or claim support, or check browser behavior, general PDF layout, accessibility, or venue compliance. For an actual manuscript, review those requirements and the authorization for the exact handoff separately.
