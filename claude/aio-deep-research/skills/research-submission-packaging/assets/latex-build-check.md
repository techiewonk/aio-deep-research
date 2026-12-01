# Check a LaTeX submission build

Many venues accept or require LaTeX sources and rebuild them on their own systems. A package that builds on your machine can still fail there. Run this check on the exact source package you will upload.

## Build from a clean copy

1. Copy the submission package into an empty folder; do not build in your working directory.
2. Build with the engine the venue uses (pdfLaTeX, XeLaTeX, or LuaLaTeX) and the venue's class file at the version it publishes. Run the full sequence (for example LaTeX, BibTeX or Biber, then LaTeX twice) or a build tool that does.
3. Compare the resulting PDF with the PDF you reviewed. Page count, figures, tables, and references should match.

## Log checks

| Check | Passes when |
|---|---|
| Errors | The log has no errors. |
| Undefined references and citations | No "undefined" warnings remain after the final pass. |
| Missing files | Every included figure, table, and input file is in the package; no absolute paths. |
| Fonts | All fonts are embedded in the PDF (many venues reject unembedded fonts). |
| Overfull boxes | No text runs into the margin visibly; small overfull warnings are reviewed, not ignored. |
| Bibliography | The `.bbl` file is included if the venue does not run BibTeX or Biber. |

## Package checks

- Only allowed file types; no build outputs other than those the venue asks for.
- No comments that reveal author identity in a double-blind submission (comments survive in source uploads).
- No hidden text, tracked changes, or unused figures with sensitive content.
- File names without spaces or characters the venue's system rejects.
- Page limit and anonymity requirements met in the rebuilt PDF.

Record the engine, class file version, build command, log check results, and the checksum of the uploaded package.
