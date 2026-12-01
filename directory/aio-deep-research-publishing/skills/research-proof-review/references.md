# research-proof-review references

Worked examples and method guides for the research-proof-review skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="native-observed-proof-overflow"></a>

## Teaching-proof review

Use this read-only review alongside the proof skill’s accepted-baseline comparison. A production change can alter an uncertainty statement, drop a required note or caption, or cut off notation without altering the source. Check the approved order by stable slide ID and record the affected revision and slide position; do not edit either proof during review.

### Review rendered proofs

1. Freeze the approved order, exact uncertainty wording, required presenter notes, and expected figure captions. Pin the exact bytes of each candidate PDF or HTML separately. When reviewing both formats, align by slide ID rather than matching positions alone. Retain a hash of any separate notes file in the review log and check its delivery scope; do not look for private notes in a deliberately notes-free public projection.
2. Inspect both current proofs independently. Record the program/version and settings (PDF page and zoom, or HTML viewport and zoom), the revision digest, slide ID and position, and the region (such as equation, heading, or figure caption). Inspect the slide at the intended reading size, including notation and text at the boundary. A warning or suspicious source line is a lead, not evidence of clipping. Record it separately even when inspection shows the slide is clear. If you cannot inspect a render or a specific region, record it as uninspected rather than clear. Check a claimed format-only issue on the corresponding slide of the other format before using “only”.
3. Keep findings tied to their original digests. Review corrected output as a separate revision against the unchanged approved baseline. Preserve earlier findings and keep any authorization, accessibility assessment, or scientific review separate.

### Reconcile the local records

`reconcileTeachingProof(approved, renders)` in `skills/research-proof-review/scripts/check-teaching-proof-reconciliation.mjs` takes already-decoded, trusted local records. It reads no files, invokes no renderer, and does not change the inputs.

- In `approved`, list `slideId`, `uncertainty` (exact text or `null` if out of scope), `notesRequired`, and `captionRequired` in approved order.
- In each of two distinct `renders`, supply `format` (`pdf` or `html`), a `Buffer` of the exact bytes, and the independently held `sha256` pin. Set `inspection` to `declared-inspection` and `inspectionSha256` to the digest saved when the notes were taken, not a freshly substituted pin. Supply `rows` in inspected order, one per slide. For a render you did not inspect, use `not-inspected`, `inspectionSha256: null`, and an empty `rows` array.
- A row contains `slideId`, the independently transcribed `uncertainty` text (`null` means no transcription), `notes` and `caption` (`present`, `missing`, or `unchecked`), `sourceConcern` (boolean), and `overflow` (`clear`, `clipped-text`, `clipped-equation`, or `unchecked`). Use `unchecked` if the relevant part was not reviewed. This is a narrow inventory that tracks at most one overflow declaration per slide; keep the detailed locations and evidence in the review log.

The output keeps findings separate by format and digest, identifies discrepancies by stable slide ID and position, and rejects stale declarations instead of rebinding them. Findings are declarations, not verified observations; an empty findings list with `not-inspected` is not a clean render. This extends the proof skill’s existing pin-and-compare approach and the deck assembly skill’s distinction between source warnings and actual overflow. It does not parse PDF/HTML, verify the notes inventory, certify accessibility, establish who inspected a render, or approve anything for release.

From the checkout root, run the shared declared-record replay:

```sh
node --test test/research-proof-review/teaching-proof-reconciliation.test.mjs
```

The replay hashes opaque fictional fixture tokens and supplies scripted rows. It leaves open three checks: comparison of two rendered revisions for changed uncertainty, missing notes, and clipped text; native verification of slide-5 PDF clipping with an unclipped source-warning control; and comparison of PDF and HTML with manual inspection. The native fixture below exercises slide-5 clipping and PDF/HTML differences on generated proofs only. It does not perform the rendered revision comparison or the manual inspection.

### Run the native fixture from the checkout root

This checkout test compares two generated five-slide teaching proofs. It records exact SHA-256 digests and distinguishes native observations from source warnings and human review. It never opens an existing deck or browser profile.

Select trusted, preinstalled tools by absolute local path. On Windows use `.exe` files, not shell wrappers. Use an existing disposable local scratch parent, and run offline. Do not download tools or TeX packages as part of the run. For example, in PowerShell (substitute your own preinstalled paths):

```powershell
$env:AIO_TEST_PDFLATEX = 'C:\trusted-tools\pdflatex.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\trusted-tools\pdftotext.exe'
$env:AIO_TEST_PDFTOPPM = 'C:\trusted-tools\pdftoppm.exe'
$env:AIO_TEST_SCRATCH = 'C:\disposable-scratch'
$env:AIO_TRUSTED_CHROMIUM = 'C:\trusted-tools\chrome.exe'
node --test test/research-proof-review/native-observed-proof-overflow.test.mjs
```

The first four selections are required for the PDF check. Without an explicit Chromium selection, the PDF check can run, but the paired criterion remains open. Check the per-criterion TAP diagnostics, not just the process exit code. TeX runs with shell escape and installation disabled (MiKTeX) or shell escape and on-demand TeX/font generation disabled (TeX Live). Browser invocations use fresh profiles, blocking network flags and a script-free local fixture. Only the fresh scratch directory created by the test is cleaned up.

### Expected observations

- `e308ea0ca05a`: PDF slide 2 emits a source overfull warning, but the native raster shows its full fraction rule and the text layer retains the final notation marker. PDF slide 5 translates the same equation to the right. Its fraction rule is shorter, aligned with the control after translation, and touches the last raster column. Only slide 5 is reported as clipping; its physical page, raster coordinates and exact PDF SHA-256 identify the finding. The review rehashes the PDF and source to check that neither was edited.
- `ea593b34ae50`: the PDF on slide 3 retains the caption; the Chromium DOM has the corresponding figure but no caption, and its print derivative has no caption text. Chromium's print raster and text retain the full notation on slides 2 and 5. Expect PDF-only clipping and HTML-only caption loss. The record binds the findings to PDF and HTML revisions and reports the DOM dump, screen capture, browser print, text and raster digests. The existing reconciliation checker checks the resulting records; it does not make native observations.

The screen capture is a byte-pinned render, not a human sight check. Manual visual review and assistive-technology observations are `not-run`. The fixture says nothing about real user artifacts, rights, or approval. Keep those observations open. Save the TAP diagnostics if you need the exact revision and render digests after scratch cleanup; renderer versions can change the bytes.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Teaching-proof review](#native-observed-proof-overflow): declared-record reconciliation and the optional native overflow and caption-loss fixture; manual inspection remains separate.
