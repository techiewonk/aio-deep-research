# Reinspect the exact manuscript candidate

A successful build does not promote a manuscript. Keep the editable source manifest, compiler record, and inspection tied to the same PDF digest. An inspection of an earlier revision cannot clear a finding on the new one. A layout repair also cannot clear independent venue or scientific-scope blockers.

## Run the synthetic checkout exercise

From the source checkout root, run:

```console
node --test test/research-submission-packaging/native-observed-candidate-reinspection.test.mjs
```

Before running, set these environment variables to explicitly selected trusted absolute local paths:

| Variable | Path |
| --- | --- |
| `AIO_TEST_PDFLATEX` | Preinstalled `pdflatex` from MiKTeX or TeX Live, with the pdfLaTeX format, standard `article` class, and Computer Modern fonts already available |
| `AIO_TEST_PDFTOTEXT` | Poppler `pdftotext` |
| `AIO_TEST_PDFFONTS` | Poppler `pdffonts` |
| `AIO_TEST_PDFINFO` | Poppler `pdfinfo` |
| `AIO_TEST_PDFTOPPM` | Poppler `pdftoppm` |
| `AIO_TEST_PDF_SCRATCH` | Existing non-root local directory for disposable work |

A missing selection skips the test and leaves the observations open. No mock receipt substitutes for a native result. The exercise builds fixed first-party inputs in fresh disposable directories using bounded, shell-free invocations. TeX shell escape and package installation are disabled. No manuscript path or external material is accepted. On a completed run, the diagnostic output records tool versions and hashes of native build, PDF, and inspection evidence. The scratch directory created by the test is removed at exit.

## Expected assertions

| Criterion | Expected evidence and decision |
| --- | --- |
| `0351bc22eaf7` | Current editable inputs staged with an earlier PDF fail the binding gate. The existing build checker rejects the old PDF bytes against the exact rebuilt candidate's receipt. Prior inspection cannot clear the current build. Exact reinspection is required after findings and again after repair; only the freshly inspected repair clears the seeded render defects. |
| `7ca0ba834572` | The rebuilt PDF contains the ruler commands, but Poppler shows no ruler on page 1 and a red ruler cut off at page 2's crop edge. At 72 dpi only 82 of 140 pixels of intended width are visible. The page 2 font inventory and compiler log record the `OT1/cmr/m/zz` to `OT1/cmr/m/n` substitution. Reinspect the repaired candidate for the full-width ruler and no substitution warning. |
| `14f292af311e` | The retained prior editable files, bibliography, and PDF are byte-identical after retargeting. Both candidate PDFs exceed the new one-page limit and contain the fictional identifying acknowledgment on page 1. Source comparison and PDF extraction catch the unintended results change from 12 to 21. The prior review concern remains logged as unresolved. Even after the render repair, the blind venue candidate stays blocked. |

These checks cover the seeded ruler, font substitution, page count, and declared acknowledgment marker, not general layout or anonymity. Manual visual and assistive-technology reviews, user testing, rights clearance, and submission approval are not run. No candidate is promoted.
