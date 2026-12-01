# Synthetic Beamer clipping proof

A fixed, local one-slide Beamer fixture separates a successful build from a slide that is ready to release. This is a test-side gate, not part of the production submission pipeline. It does not review arbitrary PDFs or decks.

## Reproduce

From the repository root, run `node --test test/beamer-clipped-equation-proof.test.mjs`. By default, this checks only the fixed input hashes. From the repository root, run `node --test test/beamer-clipped-equation-proof.test.mjs`. By default, this checks only the fixed input hashes. To opt in to the live test, set `AIO_BEAMER_KPSEWHICH`, `AIO_BEAMER_PDFLATEX`, `AIO_BEAMER_BIBTEX`, `AIO_BEAMER_PDFTOTEXT`, and `AIO_BEAMER_PDFTOPPM` to absolute paths of trusted, preinstalled local executables. Run offline. Optionally set `AIO_BEAMER_SCRATCH` to an existing absolute local temporary directory. The test uses fresh per-candidate directories and removes them afterward. It disables TeX shell escape and automatic package installation or on-demand file generation; these flags are not a network sandbox. No browser is used.

The test reports unselected build tools separately from unselected inspection tools. If any tool is unselected, or `kpsewhich` reports that `beamer.cls` is absent, it does not compile, verify convergence, produce a PDF pin, or measure clipping. A bad explicit path, a missing TeX dependency during compilation, or a renderer error fails the live test rather than counting as a pass. An early attempt failed because pdfLaTeX could not find `translator.sty`; a later lookup and the successful run found it in the existing installation. No install was performed for this proof.

## What the live test proves

- **Convergence and visual hold:** Each candidate starts with undefined reference and citation warnings. One BibTeX pass generates the bibliography, and three more pdfLaTeX passes follow. The last two `.aux` files agree, the generated bibliography is unchanged, the final log does not request a rerun, and the clean and clipped PDFs both show reference `1`, citation `[1]`, and the bibliography entry. Poppler rasterizes exactly one slide from each final PDF. The clean control shows the full 18 mm red rule inside the equation: 71 pixels across, columns 392–462. Moving that same math term right makes the rendered rule only 33 pixels wide, columns 471–503, with all eight marker rows touching the rightmost column of a 504×378 raster. This is observed clipping, not an inference from an overfull-box warning. Both builds exit zero. The clipped candidate stays on hold; the clean candidate is eligible in this fixture only with passing QA for its own PDF and raster.
- **Broken reference and stale evidence:** The third candidate keeps the clean layout and resolves its bibliography but renders `??` for the deliberately broken reference and logs an undefined reference. It exits zero and stays on hold even with clear slide QA. Substituting the earlier clean PDF fails its byte pin; submitting QA for a different render does not count. Altering a TeX input, bibliography, build log, or raster also fails the same pin check.

## Recorded run

The opted-in test passed on Windows with Node 22.17.0, MiKTeX 26.5 NEXT (pdfTeX 4.27, BibTeX 4.2, Beamer 3.78), and Poppler 24.04.0. Two tests passed with no skips. The default and `PDFTOPPM`-unselected runs each had one pass and one skip. The missing-class branch and TeX Live were not tested. No browser, production gate, or general-purpose clipping detection was tested.

SHA-256 digests below pin the exact bytes from one successful run. The fixed input pins are also asserted in the test; log, PDF, and raster pins are recomputed and checked per run rather than treated as portable byte-for-byte baselines. In particular, raw build logs can include run-specific data. This repository record includes measured outcomes and hashes, not the transient output files.

| Candidate | Bytes | SHA-256 |
|---|---|---|
| All | Bibliography source | `50a6c2e2135463763d94ba22a3d89ceef8d1a9a05a4ed551169e1953164ca2fa` |
| Clean | TeX source | `30ab7c860efc2870e0ed475064aceeed7463b630cc43114ef5529a9e1d222cae` |
| Clean | Final log | `596d512daa68720708079ebee38b3b97383d8012d8f0a2d6c4323327b0fd5c72` |
| Clean | PDF | `e731e2e110780394e5683977467ad826de5fac1630bcb7bedc0b0832aebc06e5` |
| Clean | Slide raster | `3eb0f0e88c10b05176c64c3d6c0c0a2c5916c8452977eb8997e7937662464fec` |
| Clipped | TeX source | `1bacd6e23de0c1f9197cf641b52867f4a13fc2d75ae67fab426cf550275315a3` |
| Clipped | Final log | `a505aaa04dcf94142925f5e2d38ec00ed2f0ffb42ae1c3f152a305f52102cd29` |
| Clipped | PDF | `37ffb44b891472c0fa4b1b8dd2aa909f9cc3613aff9cd042a4b76792080d34cf` |
| Clipped | Slide raster | `9672af55e29ee09f41937227f639617631f429a5ef72994766743c3bfbc8fb5f` |
| Broken reference | TeX source | `93a004637eff9ba23a9eaa77597819246c406ba425eb3915cbd68405e451c770` |
| Broken reference | Final log | `3d1ccbaa444e2f7ab95f20881d1895fa93cfdb6ac4d80b911bbafb2f156ff491` |
| Broken reference | PDF | `08d318643af95ece32a1da8d559479df6cb6abb7f35846c7f77232dbf1be8bab` |
| Broken reference | Slide raster | `3cd2cf91bba58614576e4b69e77e8502a8258a0e4b10567a747f4c67407cd675` |
