# Verify a multilingual build before handoff

A successful TeX exit and a PDF on disk do not clear unresolved citations, missing glyphs, or stale output. Check the final build log, the exact PDF, and the receipt separately.

## Set up an offline rehearsal

Use only a fixed, first-party synthetic chapter. In dedicated local scratch, keep clean and seeded builds in separate directories so they cannot inherit each other's `.aux` files. Before rendering, compare exact-byte SHA-256 pins for the template, clean chapter, seeded chapter, bibliography and marker. Each build reads four files; only the chapter differs. Keep the pins outside the build inputs.

Select trusted, preinstalled MiKTeX XeLaTeX and Poppler `pdftotext` by absolute local paths. Record the versions and compare the binaries with independently retained SHA-256 pins before launching them. The reproduction needs the `report` class, `fontspec`, Arial, and Computer Modern already installed. Work offline; do not install missing dependencies or compile supplied templates. Launch XeLaTeX directly (no shell), with `--disable-installer --disable-write18 --dont-parse-first-line --interaction=nonstopmode --halt-on-error --file-line-error`. These flags do not isolate an untrusted TeX document. If native tools or dependencies are unavailable, record the native check as unverified.

## Check both passes and both PDFs

Run two XeLaTeX passes per variant, retaining the final log and PDF digests separately. The synthetic bibliography uses LaTeX's `thebibliography` environment. The clean key is unresolved on pass one; it must resolve on pass two. Inspect page text in UTF-8 using `pdftotext -layout -enc UTF-8`; treat it as an extraction check, not a visual review.

| Gate | Exact witness in the seeded fixture |
| --- | --- |
| Unresolved citation | `chapter.tex:2`, PDF page 1: XeLaTeX still reports `missingbench` undefined on pass two. Page text reads `Control citation: [?].`, rather than the control's `[1]`. Page 2 still contains the `Synthetic Bench Note` bibliography entry. |
| Missing glyph | `chapter.tex:3`, PDF page 1: XeLaTeX reports `Missing character: There is no Ж in font cmr10!`. The glyph probe has empty brackets instead of the control's `[Ж]`. `Ж` is U+0416; the seed explicitly selects OT1 Computer Modern for this character only. |
| Stale output | Present the prior clean PDF under the seeded build's retained receipt. The observed PDF SHA-256 matches the prior clean pin, not the seeded pin. Do not overwrite either pin or regenerate the review to make the old PDF pass. |

Run the [recorded manuscript build checker](../scripts/check-manuscript-build.mjs) with the input directory, manifest, requirements, normalized log, candidate PDF, review, and retained review SHA-256. Bind the engine executable pin in the engine identifier and record the output digest from the observed PDF. Record the citation as `citation:` and the missing glyph as a separate `warning:` with no acceptance decision. A fresh seeded PDF is blocked by `unresolved-citation` and `unreviewed-warning`; the prior PDF adds `stale-output`. The checker reconciles the supplied evidence; it does not parse a native TeX log, extract PDF text, or clear a handoff.

This rehearsal covers a Latin chapter with one Cyrillic glyph probe and one citation key. It does not verify visual appearance, other scripts or fonts, an external bibliography backend, accessibility, venue compliance, or release readiness.
