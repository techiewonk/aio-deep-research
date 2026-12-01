# Offline Beamer build report

Use this checkout fixture to distinguish a checked PDF from an earlier PDF, a failed build, and a skipped build. It uses its own minimal tutorial scaffold and the deck bundle's pinned synthetic swatch. It does not replace the reviewed HTML export or accept arbitrary TeX files.

## Replay from a checkout

Set `AIO_TEST_SCRATCH` to an existing disposable local directory. To run the native cases, explicitly set `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFTOTEXT` to absolute paths to trusted, preinstalled pdfLaTeX (MiKTeX or TeX Live) and Poppler `pdftotext`. The LaTeX installation must already have Beamer and its dependencies. Stay offline. The fixture invokes fixed commands in fresh scratch directories with shell escape and automatic installation or generation of missing TeX dependencies disabled. It does not search for or install tools.

From the checkout root:

```sh
node --test test/research-deck-assembly/scripts/check-owner-fit-beamer-report.test.mjs
```

With only scratch configured, the fixture checks explicit missing-scaffold and no-tool reports, and the native subtest skips. A skipped native subtest provides no evidence of a successful or failed compile.

| Case | Required report and evidence |
| --- | --- |
| Intact scaffold | `checked`: pdfLaTeX exits successfully and `pdftotext` reads the expected title and body on exactly one page from the same PDF bytes. The report records the PDF digest. |
| Same scaffold, swatch omitted | `failed`: pdfLaTeX exits unsuccessfully and names the missing swatch. The report has no current PDF reference; the intact attempt's checked PDF stays unchanged. |
| Scaffold absent | `skipped` with `missing-scaffold`: no compiler is invoked and no checked PDF is produced. |

Each `build-report.json` binds the verdict to SHA-256 digests of the exact fixture source and swatch, or `null` for a missing input. The test prints the report digest and then removes the attempt directories. Only `checked.pdf` named by a `checked` report counts as current; compiler intermediates do not. This checks a local build and the visible page text, not cropping, legibility, citation support, or accessibility. For figure placement on the actual render, see [Offline deck checks](offline-deck-render-and-editability-replay.md).
