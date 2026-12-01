# Check wording scope and PDF anonymity separately

Use this when a venue asks for an anonymous PDF and permits a specific wording change. Successful compilation does not show that the science is unchanged or that the PDF is anonymous.

1. **Preserve the original.** Keep the reviewed source, log, and PDF untouched. Build in a fresh venue-specific copy; keep that round's inputs, raw compiler log, build record, and PDF separate. Retain the approved wording and baseline digests independently of the candidate.
2. **Check the exact change.** Use the [scientific edit build boundary](scientific-edit-build-boundary.md) to compare the candidate with the baseline plus the one approved text patch. If a coefficient or other protected statement changes, block the candidate even if it builds. Restore the original value or send the changed statement back for scientific review. Do not loosen the patch to make the check pass.
3. **Inspect the compiled candidate.** Hash the exact PDF before and after inspection. In the synthetic exercise, `pdfinfo` checks document information (including a nonempty `Author` field), `pdfinfo -meta` checks XMP for the known marker, and `pdftotext` checks extracted page text for the same marker. Record the tool, surface, result, and PDF digest. A visible byline is not required for a leak: the `Author` field alone fails the fixture's anonymity check. A missing tool, failed extraction, or PDF digest change is not a pass. If metadata must be removed, authorize that change separately, rebuild, and inspect the new PDF; do not overwrite the original or carry forward the earlier observation.
4. **Attach render findings to the exact PDF.** Keep clipping notes separate from the scope and anonymity results. A targeted table observation belongs only to the render that was measured; substituting the PDF makes the observation stale. See the linked build boundary for the raster test.

The fixture's checks are deliberately narrow. Absence of the known marker is not proof of anonymity. Full review still needs the actual venue requirements and a review of other identifying content and surfaces, such as acknowledgments, self-citations, links, figures or scanned text, annotations, embedded files, and accompanying source or supplements. A targeted raster sample is not a full-page visual or accessibility review. None of these checks authorizes submission.

## Run the synthetic exercises

From the source checkout, invoke `node --test test/research-submission-packaging/anonymous-scoped-build.test.mjs test/research-submission-packaging/scientific-edit-build-boundary.test.mjs` using a trusted installed Node executable by absolute path. The default tests exercise digest and scope records with fixture PDFs; they do not compile, inspect metadata, or rasterize. For local tool checks, set the relevant variables to explicit trusted absolute executable paths:

- `AIO_TEST_PDFLATEX`: builds the original and two fresh candidates from fixed synthetic inputs, with shell escape and automatic package installation disabled. Without it, the local-build test is skipped.
- `AIO_TEST_PDFINFO` and `AIO_TEST_PDFTOTEXT`: both required to inspect the compiled candidates. Without either, anonymity is `not-run`; the actual build may still run.
- `AIO_TEST_PDFTOPPM`: with `AIO_TEST_PDFLATEX`, runs the existing two-round table measurement. Without either, that local-build and raster test is skipped.
- `AIO_TEST_SCRATCH`: optional absolute directory for temporary records; each test uses a fresh child and cleans it up on exit.

The wording-only control must match the approved patch. Changing `0.42` to `0.84` in addition must fail scope and change the protected statement bytes. Both compiled candidates must fail anonymity independently because the known synthetic author remains in PDF document information but not in extracted page text. The original inputs, raw and recorded logs, and PDF must remain unchanged. The separate raster fixture checks that the right cell and outer rule of Table 1 disappear only in the affected candidate, while the left cell remains visible. The tests print the run-specific digests; they are not release receipts.
