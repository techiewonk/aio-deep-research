# Article reference replay

This checkout fixture uses a fictional tally article and a minimal fictional statistics-journal template. The article has separate seeded and repaired exports. Read the HTML citation spans, bibliography entries, and table anchor; use the extracted PDF text for captions, citation text, and equation and table numbers. A successful compiler exit alone does not resolve a reference.

From the checkout root, run the tool-free fixture preflight:

```powershell
node --test test/research-submission-packaging/native-tail-article-references.test.mjs
```

For direct replay, first select trusted executables that are already installed and an existing disposable local scratch directory. Replace the example paths with those absolute local paths. MiKTeX must already have a usable pdfLaTeX format, the standard article class and fonts, `graphicx`, and `hyperref`. Pandoc must support built-in `--citeproc`.

```powershell
$env:AIO_NATIVE_TAIL_PANDOC = 'C:\absolute\path\pandoc.exe'
$env:AIO_TEST_PDFLATEX = 'C:\absolute\path\pdflatex.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\absolute\path\pdftotext.exe'
$env:AIO_TEST_RENDER_SCRATCH = 'C:\absolute\path\disposable-scratch'
$env:AIO_NATIVE_TAIL_ARTICLE_REFERENCES = '1'
node --test test/research-submission-packaging/native-tail-article-references.test.mjs
Remove-Item Env:AIO_NATIVE_TAIL_ARTICLE_REFERENCES
```

The test makes fresh work directories and removes them after the run. It uses only fixed synthetic inputs and fixed command arguments, with no shell, PATH discovery, downloads, or package installs. It launches MiKTeX directly with installer and shell escape disabled; Pandoc does not launch a PDF engine. The local opt-in and staging patterns follow the checkout's bibliography diagnostics and DOCX reference tests.

| Criterion | What the replay expects |
| --- | --- |
| `4631a31d9d60` | The repaired export contains both resolved citations and both captions. In the seeded HTML the second citation displays as unresolved and has no bibliography entry; the table link targets an absent ID although the real table still exists. The seeded and repaired HTML and PDF digests differ. |
| `71285420d68d` | The seeded Markdown-to-PDF export displays `See Table ??`; the repair displays `See Table 1`. Compared with the frozen numbering expectation `(1), (2)`, extracted seeded numbers `(5), (6)` give a `+4, +4` difference. The two PDF digests differ. |
| `c8522ef5e09f` | Preflight identifies the absent image and citekey and compares the template to its frozen SHA-256. The opt-in build checks abstract and keywords in the PDF, `plain` as declared in the native auxiliary file, and the unchanged template digest. The build should leave `sec:absent` and `absent-key` unresolved in the final log and PDF and display the missing-image fallback. |
| `49a8975de572` | The seeded log shows the duplicate `eq:first` label and the undefined `eq:second` reference; the seeded auxiliary file contains two definitions of the first label and none of the second. In the repaired PDF the reference pair is `(1), (2)` and the extracted equations preserve the exact operators of `a+b=c` and `d=e+f` after removing layout whitespace. |

Without the explicit opt-in, the native build is **not run** and rendered outcomes remain open. Missing or unsupported tools, or a build that does not complete, do not provide an observation. The statistics fixture checks the declared bibliography style, not a BibTeX backend or a real journal's template. Sighted review of layout and glyphs, live link activation, assistive-technology behavior, human review, and submission readiness remain open; PDF text extraction and exported HTML inspection do not establish them. This file records expectations and commands, not a native run, receipt, or verification result.
