# Rehearse a bilingual TeX build

From the source checkout root, run:

```sh
node --test test/research-submission-packaging/native-tail-bilingual-tex.test.mjs
```

The engine-declaration check runs without TeX. For the native comparison, work offline and set these environment variables before running the same command:

- `AIO_MULTILINGUAL_XELATEX`, `AIO_MULTILINGUAL_PDFTOTEXT`, and `AIO_MULTILINGUAL_PDFFONTS`: trusted absolute local paths to preinstalled MiKTeX XeLaTeX and Poppler executables. Set the matching `_SHA256` variable for each to the trusted executable's lowercase SHA-256. On Windows, `Get-FileHash -Algorithm SHA256 -LiteralPath $env:AIO_MULTILINGUAL_XELATEX` displays the XeLaTeX digest; use the corresponding absolute paths for the Poppler digests.
- `AIO_MULTILINGUAL_SCRATCH`: an existing dedicated local scratch directory. Each run makes and cleans up a fresh subdirectory. Preinstalling or refreshing dependencies is not part of this check: the supported setup already has the LaTeX `report` class, `fontspec`, and Arial.

Missing settings skip the native comparison; unrecognized tool banners leave it unsupported. An opted-in build error does not clear any native observation. The test runs only the fixed synthetic bytes, with no shell, shell escape, or TeX package auto-install. The fixture has no remote sources; these options are not an OS network sandbox. An undeclared engine blocks dispatch; the test does not guess pdfLaTeX or any other replacement.

## Expected evidence

The same two-pass XeLaTeX check covers the seeded and corrected revisions. It reads native warnings and probes the resulting PDF with `pdftotext` and `pdffonts`. It reports the selected engine banner and executable digest, input file digests, log digest, and exact PDF digest for each completed revision. These are run-specific measurements, not a promise of bit-for-bit repeatability across installations.

| Seeded issue | Location and owner | Expected pinned rerun |
| --- | --- | --- |
| Delivery mode unset (blocker) | `proof.tex:1`; build profile | Declares the fixture's `blind` mode. |
| Roman folio leaks past preliminary matter (blocker) | PDF page 2 footer reads `ii`; main source | The front page still reads `i` and chapter one starts at `1`. |
| Unresolved reference (warning) | `first.tex:4`; chapter source; native log gives input line 4 | Extracted `See chapter ??.` changes to `See chapter 2.` |
| Wrong bibliography mode under the declared GB/T 7714 profile (blocker) | `references.tex:2`; bibliography | The manual list is replaced by the declared inline bibliography mode. |
| Broken citation (warning) | `first.tex:5`; bibliography; native log gives input line 5 | Extracted `[?]` becomes `[1]`. |
| Missing U+0416 (warning) | `first.tex:6`; chapter font; fixed probe locator matched to the native `cmr10` warning | The bracketed glyph is extractable with Arial, and the missing-character warning is absent. |
| Duplicate label and missing abstract (blockers) | `first.tex:2` and `second.tex:2`; chapter sources. PDF page 1; front matter. | The duplicate-label warning is absent and the preliminary page contains `Abstract / Аннотация.` |

These are expected outcomes, not an observed run. Text extraction and an embedded-font listing do not establish what a person sees or what assistive technology reads. Visual proofing, assistive-technology checks, actual anonymity review, GB/T 7714 style conformance, institutional class suitability, and checks not specified by the fixture remain open. The fixture class and bibliography mode are not recommendations for a real submission.
