# Native PDF page checks

Run these checks from the checkout root to verify the PDF-page handoffs for `4afdde6479` and `373e06dc91`. The tests write first-party text-layer PDFs in disposable scratch and feed actual `pdftotext` output to the existing worksheet and retrieval checkers. They do not use stored extraction output as a fallback.

## Run locally

Without opt-in, both tests are skipped:

```powershell
node --test --test-reporter=tap test/research-scholarly-search/native-search-page-evidence.test.mjs
```

For an opt-in run, set the installed executable and an existing disposable scratch directory using absolute local paths. Example for MiKTeX on Windows:

```powershell
$env:AIO_NATIVE_SEARCH_PDF = '1'
$env:AIO_NATIVE_SEARCH_PDFTOTEXT = Join-Path $env:LOCALAPPDATA 'Programs/MiKTeX/miktex/bin/x64/pdftotext.exe'
$env:AIO_NATIVE_SEARCH_SCRATCH = 'C:/path/to/existing/disposable/scratch'
node --test --test-reporter=tap test/research-scholarly-search/native-search-page-evidence.test.mjs
```

The test invokes the executable directly, without a shell, with a 10-second timeout per invocation. Its argument vectors are `['-v']` and `['-f', N, '-l', N, '-enc', 'UTF-8', '-eol', 'unix', '-nopgbrk', ABS_PDF, '-']`. Each test creates and removes a fresh subdirectory. An unset or `0` opt-in skips the tests; invalid configuration after opt-in, extraction errors, and mismatched output fail. No TeX, OCR, network, or installation step is needed. TAP diagnostics retain the actual executable, argument vectors, version, page text, and hashes.

## Check the handoff in criterion order

1. **`4afdde6479` — Cross-index coverage.** The held bilingual fixture in `held-index-coverage-and-query-translation.md` has four sightings of three works. The worksheet retains the exact native and translated queries and leaves `es-native-archive` unsearched with its fixture access exception and no hit count. `Stop markers` points to export row `es-toy` / `es-shared`, `stop-signs-fixture.pdf`, physical page 3: “El mapa marca la parada nocturna con un círculo.” The extractor returns that sentence on page 3, not pages 1 or 2. The worksheet rejects the same excerpt when moved to page 2.
2. **`373e06dc91` — Scoped retrieval.** The existing kite ledger's `north` / `results` / `v2` scope indexes `pdf-a` and `pdf-b` and reports `pdf-missing`, which has no generated file. The literal query `Paper kites use blue labels.` returns only `p-a` (page 2), finding 1 of 1 expected hits. The same phrase is present in `p-section` (page 5) and is returned only when the test switches to `appendix`. The fixture-generated negative-control claim `Paper kites fill ten shelves.` receives `unsupported`, with no source locator.

## Compare raw bytes

Reference run: Windows 11, Node `v22.17.0`, MiKTeX `pdftotext` `24.04.0`. SHA-256 hashes below are for generated PDF bytes and unmodified extraction stdout, including terminal line feeds. Only terminal line feeds are ignored when comparing extracted text to the fixture.

| PDF | Physical page | PDF SHA-256 | Stdout SHA-256 |
| --- | ---: | --- | --- |
| `stop-signs-fixture.pdf` | 1 | `924e1d5c42fd9debab3bbc8ea78410db0e417cabf550a0efdc380e09479adaca` | `df65b286fdbe2eeaf13daac8d9faaa85e82fcdd47ad9a7728b32e4630e6c35cc` |
| `stop-signs-fixture.pdf` | 2 | `924e1d5c42fd9debab3bbc8ea78410db0e417cabf550a0efdc380e09479adaca` | `bf1af6c16708a4ddacbf3fa97232322d4f7a1e682f34b9546cfd6e79c8c6afc8` |
| `stop-signs-fixture.pdf` | 3 | `924e1d5c42fd9debab3bbc8ea78410db0e417cabf550a0efdc380e09479adaca` | `8042c0606df5ea79742fc0729c1089a12bebc5b467793519d739f7a2664af9cd` |
| `pdf-a.pdf` | 2 | `453e6c0a21a394c345ec69a159acf26cdf70f3d7446a5a977a173e5c327f59ff` | `2284871facb68bef32e4a739ab5f4ba494c11497c41b06379189df408d177103` |
| `pdf-b.pdf` | 3 | `a978911db0ad0e02310a6c4c7f3d36fb35412fe5904e768d47bf777c2c613111` | `ea272946785b7d0024b9af9ec600f00a2d1919c8e57c34e70447edf7af58e712` |
| `section-decoy.pdf` | 5 | `ecdb9d85a1f2812ddf4370fc2dab024cb35079841d9d4bffc2779d343bcd7475` | `2284871facb68bef32e4a739ab5f4ba494c11497c41b06379189df408d177103` |

The “blocked” state is supplied fixture data, not a measured provider response. Live access and authorization checks, OCR, external corpus indexing, and live answer generation remain unobserved. The section filter is a local metadata filter, not an access control. The checks do not update the audit ledger.
