# Native Office and scan lineage

This opt-in replay binds actual first-party DOCX, XLSX, and raster PDF bytes to their derivatives. It distinguishes a deliberately removed feature from an observed native converter limitation: the dropped cell, omitted footnote, altered cell order, and values-only merge losses are deliberate test transformations. The PDF's empty native extraction is an observation, not a seeded tool response. None of these checks awards ledger closure.

## Run from the checkout root

```powershell
# Baseline: skips if opt-in variables are unset.
& "$env:ProgramFiles\nodejs\node.exe" --test test/native-office-lineage.test.mjs

# Select installed executables explicitly; change paths to match the local installation.
Get-Command pandoc, pdftotext -CommandType Application | Select-Object Name, Source
$env:AIO_OFFICE_PANDOC = "$env:USERPROFILE\anaconda3\Library\bin\pandoc.exe"
$env:AIO_OFFICE_PDFTOTEXT = "$env:LOCALAPPDATA\Programs\MiKTeX\miktex\bin\x64\pdftotext.exe"
$env:AIO_OFFICE_SCRATCH = Read-Host 'Absolute path to an existing disposable scratch parent'
& "$env:ProgramFiles\nodejs\node.exe" --test test/native-office-lineage.test.mjs
```

Observed on Windows 11 Enterprise 10.0.29708, Node 22.17.0, Pandoc 3.8, and MiKTeX `pdftotext` 24.04.0. An unset PDF executable skips the two scan-dependent checks; an invalid opted-in path or tool error fails. Each run creates and removes its own scratch child and sends only fixed local inputs to the tools. Each child has a 20-second timeout, no shell, scratch-local `TEMP`, `TMP`, and `TMPDIR`, and `SOURCE_DATE_EPOCH=946684800`. No install, download, network request, TeX engine, or OCR is needed. The exact child argv (after the configured executable path) is:

```text
pandoc --version
pandoc --data-dir=. -f markdown+raw_html+footnotes -t docx -o intake.docx -
pandoc --data-dir=. -f docx -t json intake.docx
pandoc --data-dir=. -f json -t json -
pandoc --data-dir=. -f json -t plain -
pdftotext -v
pdftotext -f 1 -l 1 -enc UTF-8 -nopgbrk raster.pdf -
```

The JSON-to-JSON invocation runs once per seeded DOCX variant. The XLSX observation reads the generated ZIP's worksheet relationship and stored XML directly, checks part CRCs, and emits a values-only JSON projection in-process. It does not exercise a general-purpose spreadsheet converter. The earlier held workbook and PDF cases cover links/styles and mixed text/raster page layout, respectively; this test adds a single-shot receipt per input, using one minimal workbook and one raster-only document for both relevant checks. To review the existing held assertions, use `node --test test/research-evidence-extraction/held-pdf-table-layout-replay.test.mjs`; that is separate from the native capture above.

## Observed checks, in packet order

| Criterion prefix | Observation |
| --- | --- |
| `51db224754` | Pandoc re-read numbered headings `1. Intake` and `2. Combined` from DOCX. Table 1's body widths changed from `[2,2]` to `[2,1]` after the explicit seed. The receipt retains surviving coordinates, flags body row 2, column 2, and does not add a replacement. |
| `a1884b6840` | The native DOCX yielded two notes and a two-row table. The seeded derivative retains note reference 1 and the first body row's coordinates, reports omitted note reference 2, and marks body row 2's order unverified even though the widths are unchanged. |
| `d40b87bfbc` | One current receipt each: `intake.docx` → loss, `counts.xlsx` → loss, `raster.pdf` → unavailable. XLSX retains `Counts!A1`, `Counts!A2`, and `Counts!B2`. Native PDF extraction returned exit 0 and zero output bytes, not evidence of a blank page. |
| `fcde50c4a8` | DOCX native AST records a two-column span at section `2. Combined`, table 2, body row 1, column 1. XLSX worksheet XML records the range `Counts!A1:B1`. Both values-only derivatives have separate hashes and report the missing merge structure. |
| `2cd9da067e` | The source DOCX, Pandoc AST, raster PDF, and empty PDF text output have distinct byte identities. DOCX retains `1. Intake` and table 1/body row 1/column 1 (`Ash`). The scan remains unavailable; separate OCR was neither run nor reviewed. |

## Observed byte pins

Pins identify bytes captured in the replay, not an assertion that every version or platform emits the same bytes. The test prints the current hashes and byte counts on each run.

| Bytes | Length | SHA-256 |
| --- | ---: | --- |
| DOCX source | 10886 | `f4b5aa6e554c795c8d71bb34ff6dc522a523893666d1a72c64142593fa22ac5f` |
| DOCX native JSON AST | 1824 | `6b0da2f152573796d65cee468d2c1c2e70fcc679a8b0fb8b1b229bbd87b139a4` |
| DOCX dropped-cell JSON | 1743 | `c8a1867b8592dbd88d823ee8643473d4776acf6b1ed3f565751fafac64219865` |
| DOCX omitted-note/reordered-cell JSON | 1721 | `0f3af90d943cb3d33eb386fd998f847c6094eefc542ea4b0417be4add92d7200` |
| DOCX merged-table values-only text | 32 | `26363fca39642a23c6b9e096e183ca4bddbace6db93bb211763395c1af321f8b` |
| XLSX source | 2149 | `b34242f80d2befddf63a7bc68efa620be9e03c07d9569fd36beaeacae2c49df8` |
| XLSX values-only JSON | 156 | `3c7068c5a98d32f643e732b39df6a8010b800db72b4ef170395322d86a8c2683` |
| Raster PDF source | 689 | `57d8801fbb63b67bc7b22b81ddb6acd366f71fad9725ee9cfba9f3d0bcdb4f24` |
| PDF page 1 native text output | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
