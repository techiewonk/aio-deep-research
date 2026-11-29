# Rehearse a dated PDF preflight

This exercise uses fictional Lantern templates, policies and manuscript text. Run it from the skill directory:

```text
node scripts/check-bundle-d9f73289b9cad40d.mjs
```

The exercise pins the January 15 template even though a May 20 release is also present. The February 1 checklist selects the earlier release; its date and the template checksum do not establish that the checklist is current. For a real handoff, verify current policy and applicability separately.

## Checks

- **Fix the rule scope before counting.** The fictional review paper can exclude its marked final appendix page; the review poster cannot. Do not use a paper profile to clear a poster. The camera-ready paper counts all pages, checks the required supplement and does not treat author identity as an anonymity failure.
- **Check source before compile.** The fixed broken source has an undefined label, missing bibliography key, missing `plot.tex` and an unclosed `quote` environment. The portable check reports all four with digests of the exact inputs and `null` for the absent plot. `blocked-before-compile` is not a compiler exit. Resolving a citation key does not establish source support for a claim.
- **Inspect the output separately.** The optional replay measures pages, searches for the planted identity in extracted page text and in the PDF Author field, and checks font embedding. It fingerprints the inspected PDF bytes. It can keep an extra body page, an unembedded font and identifying metadata as three distinct findings on the same successful build. A checksum mismatch does not suppress the overage. Visual inspection is explicitly `not-run`; text extraction is not a visual anonymity or layout review.

The portable exercise runs without native tools. Its rule tests use declared examples, not measured PDF observations. To run the optional build and inspection, explicitly supply absolute paths to trusted, already-installed `pdfLaTeX`, `pdfinfo`, `pdftotext`, and `pdffonts` in `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFINFO`, `AIO_TEST_PDFTOTEXT`, and `AIO_TEST_PDFFONTS`, plus `AIO_TEST_PDF_SCRATCH` pointing at a disposable local offline scratch parent. Keep the environment offline; these options are not a sandbox. Do not install or fetch packages to make the exercise pass. The replay accepts no external TeX, PDF or template inputs. It creates a fresh directory, disables shell execution from TeX and enables no installer, and removes the scratch files after the run. A missing opt-in leaves native checks `not-run`.

In the local MiKTeX and Poppler replay, the camera-ready build flagged the unembedded font and absent supplement, the review PDF exposed the fictional author in a footnote, and the appendix case counted one body page from a two-page file. A separate build reported three independent defects (page excess, unembedded font, and author metadata); the missing-plot case had a nonzero compiler exit and no released output.

The exercise does not support arbitrary TeX syntax or PDFs, establish venue compliance, certify anonymity or support, or authorize release or submission. Use the bundled recorded-build check separately when reconciling a retained manuscript-build receipt.
