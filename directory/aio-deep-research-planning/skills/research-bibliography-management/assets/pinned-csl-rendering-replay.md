# Replay pinned citation styles

Use this local exercise to check rendered citations and reference lists together. It covers three synthetic CSL 1.0 styles. Each is revision `1`, dated `2026-01-01`, and pinned by the SHA-256 of its exact UTF-8 bytes in the test. None is a named publication style.

## Run from the repository checkout

Use Node.js and the trusted, preinstalled Windows build of Pandoc 2.12 with citeproc 0.3.0.8. The exercise checks the executable SHA-256 (`5af6ac833cfd90bd7e810827cb96a41ee1071408180b08d5671ad5221d57deb5`) before running it. Do not substitute another build and treat the result as the same replay.

```powershell
$env:AIO_CITATION_PANDOC = 'C:/absolute/path/to/pandoc.exe'
$env:AIO_CITATION_SCRATCH = 'C:/absolute/path/to/existing/offline-scratch'
node --test test/research-bibliography-management/pinned-csl-rendering-replay.test.mjs
```

The replay stages its own fixed CSL, CSL-JSON, and Markdown in a disposable subdirectory and removes it after each case. Pandoc receives an empty data directory and scratch-local home and temp paths. The test does not use network resources or accept external manuscripts, styles, or records. Without both opt-in variables only the byte-pin check runs; skipped native cases are not evidence of rendering.

## Review the results

| Check | Expected observation |
| --- | --- |
| Author–year | The in-text uses are `Quill 2024b` and `Quill 2024a`, even though `Blue tile` is cited first. The bibliography assigns `2024a` to `Amber card` and `2024b` to `Blue tile`. Citeproc warns that `missing-key` was not found; the visible placeholder is not a resolved entry. |
| Configuration | Citeproc rejects truncated style XML. A well-formed later edition renders when used as a negative control but fails the replay's SHA-256 check. That check binds the edition; it is not a general CSL schema validator. |
| Dated style | The rendered three-entry proof matches the fixed expected text. `Amber card` has volume `7` with no issue or empty parentheses. Only `Copper ruler` gets `required-issued-year-missing`, emitted by the fixture preflight, not by citeproc. No date or issue is invented. |
| Numeric style | Reordering the source paragraphs changes first-use numbering. Comparing a deliberately stale copy with the new render detects both old in-text numbers and the omitted `Blue tile` reference. Comparing the new render with itself returns no findings. |

Keep a missing key or required field unresolved rather than guessing a value. This exercise does not verify real metadata, citation support, venue compliance, or parity with another processor or output format.
