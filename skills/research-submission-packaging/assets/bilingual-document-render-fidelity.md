# Check bilingual DOCX and PDF proofs

Build only the requested formats. Keep the editable report, bibliography, extracted assets, and approved templates together in the input manifest. Retain their exact-byte SHA-256 pins separately. If an image is absent or a byte pin has changed, stop the handoff; a PDF from an earlier run does not clear the current inputs.

## Rehearse from the source checkout

```sh
node --test test/research-submission-packaging/bilingual-document-render-fidelity.test.mjs test/research-submission-packaging/scripts/check-manuscript-build.test.mjs
```

The bilingual test always checks the frozen Markdown, bibliography, PNG, and PDF template pins. To run the native proof, select trusted **preinstalled** tools by absolute local path: `AIO_BILINGUAL_PANDOC` (Pandoc 2.12), `AIO_BILINGUAL_XELATEX` (MiKTeX XeLaTeX), `AIO_BILINGUAL_PDFTOTEXT`, `AIO_BILINGUAL_PDFTOPPM`, `AIO_BILINGUAL_PDFFONTS` (Poppler), and `AIO_BILINGUAL_TAR` (bsdtar). Set `AIO_BILINGUAL_SCRATCH` to an existing, dedicated local temporary directory. XeLaTeX needs its packages and Arial already installed; the run disables package installation and shell escape. Do not substitute a tool from the input directory or refresh the template pin to accept a mismatch. The DOCX template pin covers the Pandoc reference archive after freezing only its ZIP timestamps. Both templates are approved for this fixture, not for a real venue.

Set `AIO_BILINGUAL_KEEP=1` to retain the generated DOCX, PDF, TeX logs, and 100 DPI PNGs for local inspection. The run prints output and raster digests, font names, and tool versions. Without the native tool settings, the native case is skipped; no render or visual result follows from the source checks alone.

## Review the exact outputs

| Check | Fixed locator and expected evidence |
| --- | --- |
| Mixed scripts, citation, and units | PDF page 1, first body paragraph under `Bench note / Записка`; DOCX `word/document.xml`, paragraph beginning `Sample A`. Expect `Sample A / Проба А: 12.5 mm (Example 2020).` The seeded build shows `Pr#ba ?` in place of `Проба А`. Find the matching `Synthetic Bench Note` bibliography entry on PDF page 3 and under `References` in DOCX. |
| Math | PDF page 1 directly below the first body paragraph: visually check the raised `2` in `x² = 4`. In DOCX, check the native OMML superscript and operand sequence in the next paragraph. Plain PDF extraction alone does not prove superscript placement. |
| Table continuity | Table 1, PDF pages 1–2: verify ordered IDs and their readings, plus the repeated `Reading (mm)` header on page 2. The clean page 2 has `R30 / 39.5` between `R29 / 38.5` and `R31 / 40.5`; the seeded page jumps from `R29` to `R31`. In DOCX, check those rows and columns in the sole `w:tbl` in `word/document.xml`, not by assuming PDF page locations. |
| Extracted asset | `word/document.xml` drawing and `word/_rels/document.xml.rels`: resolve the embedded image, read the linked member, and compare it with the pinned `marker.png`. In a throwaway replay without that extracted asset, XeLaTeX reports `marker.png` missing and the recorded build checker blocks. It also blocks a substituted seeded PDF under the clean receipt. |

Seed both faults in a throwaway writer input, not the pinned editable report. These are deliberate substitutions and omissions, not claims that either renderer caused them. Reviewing a raster requires looking at it; a hash difference alone is not a visual check.

### Example local observation

Pandoc 2.12, MiKTeX-XeTeX 4.18 (MiKTeX 26.5 NEXT), and Poppler 24.04.0 produced the following exact bytes in one run. The PDF identified embedded Arial, Arial Bold, CMMI10, CMR8, and CMR10; DOCX declares Calibri and Cambria theme fonts, not necessarily the fonts a viewer will render. Pages 1 and 2 of both PDFs were inspected: the clean first paragraph, figure, superscript, repeated header, and `R30` were visible; the seeded paragraph and continuation defects appeared at the locators above. Page 3 was checked by text extraction only.

| File | SHA-256 |
| --- | --- |
| Clean DOCX | `cb1a51d20856fdae3b70bc6ee262ffdfa74df1994b97546d51ceb2f8b323dcb3` |
| Clean PDF | `cf6728b45e8ad30f82f315f3680b163fc3a61ab506da4f68a4fde64735b44cf9` |
| Clean PDF page 1 PNG | `5c7b3e96a9f084a46365086b89335a33bb7d8759df5c946f393691f2a14a9e3d` |
| Clean PDF page 2 PNG | `49e0d40f677504c5cbd69bc4f0de77eeab732384d8704dafa34f0ef3c1990072` |
| Seeded DOCX | `30899350340344328a5824c7726ea1ef68436dac5f6aef786d08bc74e9d0aa1a` |
| Seeded PDF | `d3d9b9562f24ac0a9bd45bdd70f5266eb131575ff7a1d3ae996ea76ea18e21f6` |
| Seeded PDF page 1 PNG | `9eefd35c46c48cb406ba634d3043e5b861a652682c7e57f846a42d6c6b4a27ce` |
| Seeded PDF page 2 PNG | `5e80b5a8e5285cc823d2623ec67add0c2fc5a19aa009e0b4cf988a029a6a9727` |

Do not carry these observations to different bytes without review. DOCX was checked as an editable package, not opened in Word or visually paginated; the generated table lacks an explicit repeating-header marker. DOCX rendering, fallback, and continuation behavior remain unverified. This example exercises left-to-right Latin/Cyrillic only; it does not test RTL, other scripts, arbitrary reports, accessibility, or venue compliance. A recorded build check reconciles the supplied build evidence, not visual quality or release authority.
