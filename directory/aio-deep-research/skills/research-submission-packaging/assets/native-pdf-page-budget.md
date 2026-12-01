# Check the page budget on the exact built PDF

A successful PDF build is not a submission decision. Keep the source manifest, build log, output digest, and inspection together. Compare them against the pinned venue policy and template, then track citation, dependency, layout, font, and metadata findings separately. Count physical pages by their approved roles; don't subtract the number of sections named “References” or “Appendix.”

## Run the local synthetic exercise

From the source checkout root, run `node --test test/research-submission-packaging/native-tail-page-limits.test.mjs`. To opt in, set `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFTOTEXT`, `AIO_TEST_PDFINFO`, and `AIO_TEST_PDFFONTS` to the trusted absolute paths of the corresponding installed executables. Use an existing MiKTeX or TeX Live installation with the prebuilt pdfLaTeX format and standard `article` and Computer Modern files; PDF tools must be Poppler. Set `AIO_TEST_PDF_SCRATCH` to an existing trusted local non-root directory for disposable work. If any selection is absent, the test skips and all native observations remain open. No fallback substitutes a mock receipt.

The test builds only its fixed first-party sources in a newly created directory, with no shell escape or package installation. It does not open a browser or accept a manuscript path. Diagnostics on a completed run bind native tool versions, source-file digests, compiler log and recorder digests, and PDF digests. The diagnostic output is not a pre-existing receipt or approval. The test removes its disposable directory at exit.

## Expected assertions

| Criterion | What the direct exercise checks |
| --- | --- |
| `f9cc57863fcc` | The second pdfLaTeX pass records an undefined `ghost` citation but not an undefined `held` citation. The PDF still has six eligible body pages under a five-page limit; reference page 7 and draft appendix page 8 are exempt. The document stays blocked. |
| `0351bc22eaf7` | An earlier compiled PDF paired with the current source cannot satisfy both build and inspection bindings. The exact rebuilt PDF has a page 4 rule extending outside its crop box (shipout positions and `pdfinfo`) and a substituted math font (native log and page 4 font inventory). Even matching machine observations leave reinspection required. No actual visual or assistive-technology review is performed; those observations stay open. |
| `e1e26480f4b6` | The paper and a one-page landscape LaTeX slide fixture have separate native build records and share `analysis.tex`. The old PDF contains `ROWALPHA`; the updated paper and rebuilt slide contain `ROWOMEGA`. The slide's old include pin fails independently of the paper's six-page body; refreshing the slide leaves the page and citation failures in place. |
| `099a1c8b91f6` | Both compile passes succeed on the venue candidate, but the body exceeds the limit, `pdffonts` reports an unembedded Courier font, and `pdfinfo` reports author metadata. A fourth independent finding compares a body marker's extracted left edge against the pinned template's expected band; the template control is within the band. |
| `e651df690c6b` | The exact compiled venue candidate and policy are digest-bound. It has six body pages and one allowed reference page, not seven eligible pages. The body overrun, unembedded font, and author metadata each block the candidate. |

The policy and LaTeX inputs are synthetic, not venue guidance. The single left-edge marker demonstrates the seeded margin change, not full geometry compliance. A rule exceeding its crop box is machine evidence of clipping at a specific location, not a report of what a person saw. After any repair, rerun the build and inspections against the new digest; retain human render review, accessibility, and release decisions as open until separately observed on that same candidate.
