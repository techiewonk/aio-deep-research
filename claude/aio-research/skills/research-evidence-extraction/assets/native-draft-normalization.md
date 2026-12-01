# Replay native draft normalization

This fixture covers `F-cf8d173110755c8f`, `S-746588fb68b3a869`, criterion `dfff647dca768c48ddeaf0a07140948f79f4b3f7256287a5af9caa873bbb4c21`.

- Original: Normalize a toy Markdown draft and a PDF with a missing appendix page; preserve headings, source/page markers and incompleteness without inserting critique or summary.
- Consolidated: Markdown and PDF normalize with headings and source markers and explicitly report a missing appendix page, without critique or summary.

## Run from the checkout

PowerShell, from the checkout root (Node.js and `pdftotext` must already be installed):

```powershell
$node = (Get-Command node -CommandType Application).Source
$env:AIO_TEST_NATIVE_DRAFT = '0'
& $node --test test/research-evidence-extraction/native-draft-normalization.test.mjs

$env:AIO_TEST_PDFTOTEXT = (Get-Command pdftotext -CommandType Application).Source
$env:AIO_TEST_NATIVE_DRAFT_SCRATCH = '<absolute path to an existing disposable local scratch directory>'
$env:AIO_TEST_NATIVE_DRAFT = '1'
& $node --test test/research-evidence-extraction/native-draft-normalization.test.mjs
```

With opt-in off, the Markdown check runs and PDF conversion is skipped. With opt-in on, missing or invalid paths, a converter error, or an assertion mismatch fail the test. The test makes and removes a fresh `native-draft-*` child of the provided scratch directory and sets the converter's working directory, `TMPDIR`, `TEMP` and `TMP` to it. It sets `LC_ALL=C` and `LANG=C`, inheriting the rest of the environment. It invokes the absolute converter path with `['-v']`, then `['-enc', 'UTF-8', '-layout', '-eol', 'unix', '-', '-']`, with a 15-second timeout and 128 KiB output cap per call. The second invocation takes PDF bytes over stdin and returns extracted bytes over stdout. No shell, network requests, TeX compiler, downloads or installations are used by the replay.

## What the check observes

The replay reads the Markdown, page text literals, and appendix expectation from the existing `held-paper-and-translation-replay` fixture. It generates the first-party PDF 1.4 bytes and builds a fresh handoff from native converter stdout, not from the earlier held handoff. The converter emitted three physical-page slots, matching the generated page tree. Pages 1 and 3 both retain the fixture-declared `Results` heading at line 1, with distinct locators and per-page text digests. Page 2 exists but has no extracted text (`unreadable-page`). The fixture declares physical page 4 as the expected appendix page; it lies beyond the observed slots (`missing-appendix-page`). The canonical PDF output reports `complete: false` and does not invent a page 4 chunk. Markdown preserves `# Tray audit` and `## Results` with its source digest and LF line endings. Exact output assertions exclude any added critique or summary from both formats.

Observed on Windows 11 with Node.js `v22.17.0` and the locally installed `pdftotext version 24.04.0`. The non-native run had one pass and one skip. The native run passed both tests. A separate opted-in run with the bare executable name failed the absolute-path check before conversion.

| Bytes | Observed SHA-256 |
| --- | --- |
| Held Markdown input | `0833227692ae30ba3fba8271bf67f6ba15e29a8214c086166cf68cc021e15c20` |
| Generated PDF input | `d532192ff333fd9bfbbbc9718705daae1f0df90df8daee05c17d973f1a0d3685` |
| Raw converter stdout | `5336c2fa92c19419d38697e6a329be41a7972dbccd726b9175f64075218432f9` |
| Native-derived page handoff | `24e5b6f921addea9eb656073abf2707b50ed09620bdf2b0506c255176117ff85` |

The check does not infer heading semantics or appendix expectations from a PDF. No OCR, third-party authorization, separate page-inventory tool, or TeX execution was tested. A no-text result does not establish that an arbitrary page is blank. This is fixture evidence, not a ledger update.
