# research-submission-packaging references

Worked examples and method guides for the research-submission-packaging skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="accessibility-artifact-scope-and-counts"></a>

## Accessibility scope and counts

Review the delivered artifact, not just the authoring source. Keep source findings, rendered or assisted-use observations, and checks that were not run separate. A source check or a receipt is not a conformance or release decision.

### Route by artifact

From the skill directory, use an installed, trusted Node executable to run:

```text
node scripts/check-accessibility-artifact-scope-and-counts.mjs ARTIFACT RETAINED_SHA256 [json|csv]
```

Supply the SHA-256 retained independently when the revision was frozen; do not repin unexpected bytes. The helper reads one local regular file, up to 65,536 bytes, and does not follow symlinks, open links, load images, render pages, or launch a tool. Use it in a trusted local directory without concurrent changes. The final filename extension selects a route, not a verified media type. Exit `0` means the report was produced, even when it contains findings; exit `2` means no report was produced.

| Artifact | Checks and version references | Evidence from the helper |
| --- | --- | --- |
| Markdown (`.md`, `.markdown`) | Markdown Source 1.0 heading sequence and informative image alt presence; WCAG 2.2 §1.1.1 for manual adequacy review | Observes the two source checks on supported input. The rendered alternative remains `not-run`. |
| PDF (`.pdf`) | Tagged structure review against PDF/UA-1; WCAG 2.2 §1.3.2 reading order and §1.1.1 figure alternatives | Lists the work to do, without inspecting PDF structure. All checks remain `not-run`. Use the [PDF review guide](#pdf-accessibility-review) for an actual review. |
| HTML figure (`.html`, `.htm`) | WCAG 2.2 §4.1.2 control name, role and state; §2.1.1 keyboard tasks; §1.1.1 figure alternatives | Lists the work to do without rendering or testing interaction. All checks remain `not-run`. |
| Unknown | Scope rules 1.0: identify the format, then select safe, appropriate checks | `manualReviewRequired: true`; no automatic accessibility verdict. |

### Export Markdown findings

Markdown Source 1.0 is a small local ruleset, **not** a generic Markdown or WCAG validator. Use it only for simple fixtures in which the ATX headings express the intended hierarchy and every standalone image is known to be informative. It accepts up to 256 lines of UTF-8: blanks, simple ASCII prose, `#` headings, and standalone image lines such as an `![alt]` label immediately followed by `(chart.png)` with a simple local filename. It rejects unsupported syntax instead of guessing. In particular, do not use it on Markdown with fences, inline formatting, decorative images, or embedded HTML. An absent target is `not-applicable`, not a source pass.

The fixture begins with `# Rain diary`, has `### Tuesday` on line 3 under that heading, and an image reference to `rain.png` with empty alternative text on line 6. Run in `csv` mode for the following ordered findings, each with the artifact digest, finding ID and remediation:

| Order | Exact line | Rule | Remediation |
| --- | --- | --- | --- |
| P2 (high) | 6 | `aio-markdown-source@1.0/informative-image-alt` | Provide text conveying the figure's information. |
| P3 (medium) | 3 | `aio-markdown-source@1.0/heading-sequence` | Use the level that represents the declared parent and subsection. |

The export also contains a `manual-not-run` row for WCAG 2.2 §1.1.1. Nonempty alt makes the source presence check pass; it does not answer whether the text conveys the same information. Finding IDs are stable for the same artifact basename, versioned rule, exact line and impact. A moved line or renamed artifact is not automatically matched, and the digest still changes when bytes change. Keep the package scope with the export if basenames repeat.

### Count checks and impacts separately

1. Freeze the plan, baseline and candidate artifacts, and baseline receipts. In [the retest workflow](references-2.md#scoped-accessibility-retest-cases), declare each method and exact locator, including the task. For example, `#plot (Enter to open values)` and `#plot (Escape to dismiss values)` are separate checks even at the same selector. Include enough detail in the locator to distinguish separate failures of the same criterion.
2. For a single verified revision, the helper's `mergeFindingEvidence(artifactId, observations)` API groups failures only when the versioned `rule`, exact `locator` and `impact` match. Use a stable artifact ID; each observation also needs `method`, `confidence`, `severity`, and `remediation`. Retain both automated and manual evidence without charging twice for one impact. Priority reflects the highest recorded impact severity (critical P1 through low P4), not confidence. A low-confidence critical report still needs confirmation; it does not become a low-severity report.
3. Use the existing retest checker for coverage and delta. Count `pass` and `fail` as tested; neither `not-run` nor `scan-failed` is tested. A later receipt cannot close a finding unless the changed artifact matches its binding and all relevant checks pass at the exact declared location and task.

In the accounting exercise, revision B has four tested checks out of ten. Two failing receipts (automated and manual) concern the same heading impact, and two describe distinct critical keyboard blockers: **four failed checks, three unique open impacts**. Five checks are `not-run` and one is `scan-failed`; none of those six are passes. Compared with A, the heading is carried, the open-values blocker is introduced after a recorded pass, and the dismiss-values blocker is newly recorded without a prior result. On C, the two heading receipts pass and resolve that one impact. The two blockers remain and the six untested checks still block reconciliation. These are modeled receipt states, not observed HTML, keyboard or scanner results. Four of ten describes review coverage, not how accessible the artifact is.

<a id="accessibility-provenance-and-remediation"></a>

## Accessibility evidence provenance and remediation

Use this procedure to distinguish observed PDF structure, recorded findings, proposed fixes, and checks that never ran. It is not a conformance or release gate.

### Compare PDF exports separately

Keep the artifact SHA-256, native template revision, page and element locator, rule, and inspection method with each finding. Inspect known synthetic PDFs with an explicitly selected local installation of `pdfinfo -struct-text`; retain the tool version and observed tag/text. Do not auto-discover tools or feed this exercise downloaded or production PDFs. For each document, use its own plan and artifact-bound receipts with [the revision checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-document-accessibility-retest.mjs). Group findings by shared template revision and demonstrated defect **after** preserving their individual finding IDs and locators. Similar symptoms alone do not establish a shared template cause.

The one-page exercise found `P` around “North logs” and “South logs,” both from the same synthetic heading template. These are two findings at separate locators. The independent table fixture had `Table → TR → TD` for its intended `Day` header and no `TH`. Only the fresh North export showed `H1` around its title; only the North finding resolved. The South and table findings stayed open. This observed tag structure, not reading order, header associations in assistive technology, or keyboard behavior.

For coverage, count completed planned checks separately from deduplicated findings. The existing fictional lantern receipt exercise reconciles four of ten checks: one pass, three failures, five not-run and one scan-failed. Two heading observations become one finding; the critical `#open-map` keyboard blocker stays separate. Those are modeled receipts, not a performed keyboard task. Neither missing checks nor scanner errors are passes.

### Replay saved evidence or export remediation

Run [the provenance checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-accessibility-provenance-and-remediation.mjs) with an installed Node executable:

```text
node scripts/check-accessibility-provenance-and-remediation.mjs FIXTURE_DIR RETAINED_MANIFEST_SHA256
```

Run from the skill directory or use the script's absolute path. Use a quiescent local fixture directory: fixed filenames, regular files, no symlink components, at most 32 KiB per file. Prepare records with `JSON.stringify(record, null, 2) + '\n'`, encoded as UTF-8. Every record is checked against its exact field set. Retain the expected SHA-256 of each source artifact and receipt independently of the directory being checked. Put those values in `manifest.json` and retain its expected digest separately; do not regenerate pins from whatever a later run finds on disk. Exit `0` means replay or export completed, not that any accessibility check passed; `2` means invalid input.

#### `replay` manifest

Set `schemaVersion: 1`, `mode: "replay"`, and include these six digests:

| Manifest field | Fixed filename |
| --- | --- |
| `candidateSha256` | `candidate.html` |
| `scannedSha256` | `scanned.html` |
| `manualArtifactSha256` | `manual.html` |
| `report1Sha256` | `report-1.json` |
| `report2Sha256` | `report-2.json` |
| `manualSha256` | `manual.json` |

Each report has `schemaVersion: 1`, `kind: "synthetic-lighthouse-export"`, `artifactSha256` matching `scannedSha256`, and `lhr`. This exercise supports a narrow Lighthouse-shaped profile: `lighthouseVersion`, `categories.accessibility` with `score` and `auditRefs` (`[{id}]`), and `audits` keyed by those IDs. Each audit has `id`, a binary `score` (0 or 1), `scoreDisplayMode: "binary"`, and `details: {type: "table", items}`. A failure has items of the form `{node: {type: "node", selector: "#local-id"}}`; a pass has no items. Full Lighthouse exports and other scanner schemas are out of scope.

The manual record has `schemaVersion: 1`, `kind: "synthetic-manual-record"`, `artifactSha256` matching `manualArtifactSha256`, `rule`, `locator`, `result: "fail"`, and `note`. The checker merges exact `(rule, locator, artifact SHA-256)` matches and retains the independent report hashes and scores. Even an identical rule and locator remain separate when the manual record belongs to other bytes. If the candidate differs by even one byte from the scanned export, it is `untested`; older evidence is retained as `stale-for-candidate`. Scores are replayed as recorded, not recomputed. No URL is visited, no HTML rendered, and no scanner or manual check is run.

#### `remediation` manifest

Set `schemaVersion: 1`, `mode: "remediation"`, `baselineSha256` for `baseline.pdf`, `proposedSha256` for `proposed.pdf` (or `null` if absent), and `findingsSha256` for `findings.json`. The findings record has `schemaVersion: 1`, `kind: "synthetic-remediation-findings"`, `artifactSha256` matching the baseline, and a `findings` array. Each row supplies `document`, `rule`, `page`, `location`, `criterion`, `staleHelpUrl`, and `nativeReference: {id, revision, tool, steps}`. A criterion-backed failure supplies a WCAG 2.2 criterion and `staleHelpUrl: null`; a stale-help advisory supplies `criterion: null` and a synthetic `https://example.invalid/` URL. Staleness is declared by the exercise record, not verified by visiting the URL.

The returned CSV keeps a stable ID from document/rule/page/location, the baseline digest, and the versioned native remediation. For the table, the proposed Word steps are to designate the top row as a header, export a tagged PDF, and retest the same table and header associations. The failure stays `open-pending-native-reexport-retest` even if proposed bytes exist; the proposed bytes remain `untested`. The stale help advisory has status `stale-reference`, not `fixed`, and is not a standards failure. To close a failure elsewhere, obtain a fresh export from the native source and run the location-specific retest against that export's pinned bytes. This exporter does not perform that retest or change a ledger.

<a id="anonymous-scoped-build"></a>

## Check wording scope and PDF anonymity separately

Use this when a venue asks for an anonymous PDF and permits a specific wording change. Successful compilation does not show that the science is unchanged or that the PDF is anonymous.

1. **Preserve the original.** Keep the reviewed source, log, and PDF untouched. Build in a fresh venue-specific copy; keep that round's inputs, raw compiler log, build record, and PDF separate. Retain the approved wording and baseline digests independently of the candidate.
2. **Check the exact change.** Use the [scientific edit build boundary](references-2.md#scientific-edit-build-boundary) to compare the candidate with the baseline plus the one approved text patch. If a coefficient or other protected statement changes, block the candidate even if it builds. Restore the original value or send the changed statement back for scientific review. Do not loosen the patch to make the check pass.
3. **Inspect the compiled candidate.** Hash the exact PDF before and after inspection. In the synthetic exercise, `pdfinfo` checks document information (including a nonempty `Author` field), `pdfinfo -meta` checks XMP for the known marker, and `pdftotext` checks extracted page text for the same marker. Record the tool, surface, result, and PDF digest. A visible byline is not required for a leak: the `Author` field alone fails the fixture's anonymity check. A missing tool, failed extraction, or PDF digest change is not a pass. If metadata must be removed, authorize that change separately, rebuild, and inspect the new PDF; do not overwrite the original or carry forward the earlier observation.
4. **Attach render findings to the exact PDF.** Keep clipping notes separate from the scope and anonymity results. A targeted table observation belongs only to the render that was measured; substituting the PDF makes the observation stale. See the linked build boundary for the raster test.

The fixture's checks are deliberately narrow. Absence of the known marker is not proof of anonymity. Full review still needs the actual venue requirements and a review of other identifying content and surfaces, such as acknowledgments, self-citations, links, figures or scanned text, annotations, embedded files, and accompanying source or supplements. A targeted raster sample is not a full-page visual or accessibility review. None of these checks authorizes submission.

### Run the synthetic exercises

From the source checkout, invoke `node --test test/research-submission-packaging/anonymous-scoped-build.test.mjs test/research-submission-packaging/scientific-edit-build-boundary.test.mjs` using a trusted installed Node executable by absolute path. The default tests exercise digest and scope records with fixture PDFs; they do not compile, inspect metadata, or rasterize. For local tool checks, set the relevant variables to explicit trusted absolute executable paths:

- `AIO_TEST_PDFLATEX`: builds the original and two fresh candidates from fixed synthetic inputs, with shell escape and automatic package installation disabled. Without it, the local-build test is skipped.
- `AIO_TEST_PDFINFO` and `AIO_TEST_PDFTOTEXT`: both required to inspect the compiled candidates. Without either, anonymity is `not-run`; the actual build may still run.
- `AIO_TEST_PDFTOPPM`: with `AIO_TEST_PDFLATEX`, runs the existing two-round table measurement. Without either, that local-build and raster test is skipped.
- `AIO_TEST_SCRATCH`: optional absolute directory for temporary records; each test uses a fresh child and cleans it up on exit.

The wording-only control must match the approved patch. Changing `0.42` to `0.84` in addition must fail scope and change the protected statement bytes. Both compiled candidates must fail anonymity independently because the known synthetic author remains in PDF document information but not in extracted page text. The original inputs, raw and recorded logs, and PDF must remain unchanged. The separate raster fixture checks that the right cell and outer rule of Table 1 disappear only in the affected candidate, while the left cell remains visible. The tests print the run-specific digests; they are not release receipts.

<a id="beamer-clipped-equation-proof"></a>

## Synthetic Beamer clipping proof

A fixed, local one-slide Beamer fixture separates a successful build from a slide that is ready to release. This is a test-side gate, not part of the production submission pipeline. It does not review arbitrary PDFs or decks.

### Reproduce

From the repository root, run `node --test test/beamer-clipped-equation-proof.test.mjs`. By default, this checks only the fixed input hashes. From the repository root, run `node --test test/beamer-clipped-equation-proof.test.mjs`. By default, this checks only the fixed input hashes. To opt in to the live test, set `AIO_BEAMER_KPSEWHICH`, `AIO_BEAMER_PDFLATEX`, `AIO_BEAMER_BIBTEX`, `AIO_BEAMER_PDFTOTEXT`, and `AIO_BEAMER_PDFTOPPM` to absolute paths of trusted, preinstalled local executables. Run offline. Optionally set `AIO_BEAMER_SCRATCH` to an existing absolute local temporary directory. The test uses fresh per-candidate directories and removes them afterward. It disables TeX shell escape and automatic package installation or on-demand file generation; these flags are not a network sandbox. No browser is used.

The test reports unselected build tools separately from unselected inspection tools. If any tool is unselected, or `kpsewhich` reports that `beamer.cls` is absent, it does not compile, verify convergence, produce a PDF pin, or measure clipping. A bad explicit path, a missing TeX dependency during compilation, or a renderer error fails the live test rather than counting as a pass. An early attempt failed because pdfLaTeX could not find `translator.sty`; a later lookup and the successful run found it in the existing installation. No install was performed for this proof.

### What the live test proves

- **Convergence and visual hold:** Each candidate starts with undefined reference and citation warnings. One BibTeX pass generates the bibliography, and three more pdfLaTeX passes follow. The last two `.aux` files agree, the generated bibliography is unchanged, the final log does not request a rerun, and the clean and clipped PDFs both show reference `1`, citation `[1]`, and the bibliography entry. Poppler rasterizes exactly one slide from each final PDF. The clean control shows the full 18 mm red rule inside the equation: 71 pixels across, columns 392–462. Moving that same math term right makes the rendered rule only 33 pixels wide, columns 471–503, with all eight marker rows touching the rightmost column of a 504×378 raster. This is observed clipping, not an inference from an overfull-box warning. Both builds exit zero. The clipped candidate stays on hold; the clean candidate is eligible in this fixture only with passing QA for its own PDF and raster.
- **Broken reference and stale evidence:** The third candidate keeps the clean layout and resolves its bibliography but renders `??` for the deliberately broken reference and logs an undefined reference. It exits zero and stays on hold even with clear slide QA. Substituting the earlier clean PDF fails its byte pin; submitting QA for a different render does not count. Altering a TeX input, bibliography, build log, or raster also fails the same pin check.

### Recorded run

The opted-in test passed on Windows with Node 22.17.0, MiKTeX 26.5 NEXT (pdfTeX 4.27, BibTeX 4.2, Beamer 3.78), and Poppler 24.04.0. Two tests passed with no skips. The default and `PDFTOPPM`-unselected runs each had one pass and one skip. The missing-class branch and TeX Live were not tested. No browser, production gate, or general-purpose clipping detection was tested.

SHA-256 digests below pin the exact bytes from one successful run. The fixed input pins are also asserted in the test; log, PDF, and raster pins are recomputed and checked per run rather than treated as portable byte-for-byte baselines. In particular, raw build logs can include run-specific data. This repository record includes measured outcomes and hashes, not the transient output files.

| Candidate | Bytes | SHA-256 |
|---|---|---|
| All | Bibliography source | `50a6c2e2135463763d94ba22a3d89ceef8d1a9a05a4ed551169e1953164ca2fa` |
| Clean | TeX source | `30ab7c860efc2870e0ed475064aceeed7463b630cc43114ef5529a9e1d222cae` |
| Clean | Final log | `596d512daa68720708079ebee38b3b97383d8012d8f0a2d6c4323327b0fd5c72` |
| Clean | PDF | `e731e2e110780394e5683977467ad826de5fac1630bcb7bedc0b0832aebc06e5` |
| Clean | Slide raster | `3eb0f0e88c10b05176c64c3d6c0c0a2c5916c8452977eb8997e7937662464fec` |
| Clipped | TeX source | `1bacd6e23de0c1f9197cf641b52867f4a13fc2d75ae67fab426cf550275315a3` |
| Clipped | Final log | `a505aaa04dcf94142925f5e2d38ec00ed2f0ffb42ae1c3f152a305f52102cd29` |
| Clipped | PDF | `37ffb44b891472c0fa4b1b8dd2aa909f9cc3613aff9cd042a4b76792080d34cf` |
| Clipped | Slide raster | `9672af55e29ee09f41937227f639617631f429a5ef72994766743c3bfbc8fb5f` |
| Broken reference | TeX source | `93a004637eff9ba23a9eaa77597819246c406ba425eb3915cbd68405e451c770` |
| Broken reference | Final log | `3d1ccbaa444e2f7ab95f20881d1895fa93cfdb6ac4d80b911bbafb2f156ff491` |
| Broken reference | PDF | `08d318643af95ece32a1da8d559479df6cb6abb7f35846c7f77232dbf1be8bab` |
| Broken reference | Slide raster | `3cd2cf91bba58614576e4b69e77e8502a8258a0e4b10567a747f4c67407cd675` |

<a id="bilingual-document-render-fidelity"></a>

## Check bilingual DOCX and PDF proofs

Build only the requested formats. Keep the editable report, bibliography, extracted assets, and approved templates together in the input manifest. Retain their exact-byte SHA-256 pins separately. If an image is absent or a byte pin has changed, stop the handoff; a PDF from an earlier run does not clear the current inputs.

### Rehearse from the source checkout

```sh
node --test test/research-submission-packaging/bilingual-document-render-fidelity.test.mjs test/research-submission-packaging/scripts/check-manuscript-build.test.mjs
```

The bilingual test always checks the frozen Markdown, bibliography, PNG, and PDF template pins. To run the native proof, select trusted **preinstalled** tools by absolute local path: `AIO_BILINGUAL_PANDOC` (Pandoc 2.12), `AIO_BILINGUAL_XELATEX` (MiKTeX XeLaTeX), `AIO_BILINGUAL_PDFTOTEXT`, `AIO_BILINGUAL_PDFTOPPM`, `AIO_BILINGUAL_PDFFONTS` (Poppler), and `AIO_BILINGUAL_TAR` (bsdtar). Set `AIO_BILINGUAL_SCRATCH` to an existing, dedicated local temporary directory. XeLaTeX needs its packages and Arial already installed; the run disables package installation and shell escape. Do not substitute a tool from the input directory or refresh the template pin to accept a mismatch. The DOCX template pin covers the Pandoc reference archive after freezing only its ZIP timestamps. Both templates are approved for this fixture, not for a real venue.

Set `AIO_BILINGUAL_KEEP=1` to retain the generated DOCX, PDF, TeX logs, and 100 DPI PNGs for local inspection. The run prints output and raster digests, font names, and tool versions. Without the native tool settings, the native case is skipped; no render or visual result follows from the source checks alone.

### Review the exact outputs

| Check | Fixed locator and expected evidence |
| --- | --- |
| Mixed scripts, citation, and units | PDF page 1, first body paragraph under `Bench note / Записка`; DOCX `word/document.xml`, paragraph beginning `Sample A`. Expect `Sample A / Проба А: 12.5 mm (Example 2020).` The seeded build shows `Pr#ba ?` in place of `Проба А`. Find the matching `Synthetic Bench Note` bibliography entry on PDF page 3 and under `References` in DOCX. |
| Math | PDF page 1 directly below the first body paragraph: visually check the raised `2` in `x² = 4`. In DOCX, check the native OMML superscript and operand sequence in the next paragraph. Plain PDF extraction alone does not prove superscript placement. |
| Table continuity | Table 1, PDF pages 1–2: verify ordered IDs and their readings, plus the repeated `Reading (mm)` header on page 2. The clean page 2 has `R30 / 39.5` between `R29 / 38.5` and `R31 / 40.5`; the seeded page jumps from `R29` to `R31`. In DOCX, check those rows and columns in the sole `w:tbl` in `word/document.xml`, not by assuming PDF page locations. |
| Extracted asset | `word/document.xml` drawing and `word/_rels/document.xml.rels`: resolve the embedded image, read the linked member, and compare it with the pinned `marker.png`. In a throwaway replay without that extracted asset, XeLaTeX reports `marker.png` missing and the recorded build checker blocks. It also blocks a substituted seeded PDF under the clean receipt. |

Seed both faults in a throwaway writer input, not the pinned editable report. These are deliberate substitutions and omissions, not claims that either renderer caused them. Reviewing a raster requires looking at it; a hash difference alone is not a visual check.

#### Example local observation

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

<a id="compiled-manuscript-preflight"></a>

## Replay a compiled-manuscript preflight

This fictional exercise separates active manuscript mechanics, bibliography and metadata checks, and review items that need the source owner. It neither reviews the merits of the work nor authorizes changes or release.

From the skill directory, with local Node.js, run:

```sh
node scripts/check-compiled-manuscript-preflight.mjs
```

The script reads only the fixed fixture embedded in it. Its JSON report includes SHA-256 digests of the UTF-8 fixture bytes, one-based file/line/column locators, and the paths by which a citation site was reached. It writes nothing. The fixture covers literal TeX `\input` and `\cite` syntax, Quarto include shortcodes and single-key bracket citations, line-local comments, and one-line BibTeX entry headers. It does not interpret macros, conditionals, verbatim, arbitrary Markdown, or a compiler's dependency list. Do not treat it as a complete audit of another manuscript.

### Read the findings by scope

- **Active TeX mechanics.** `main.tex` reaches the same citation site in `shared.tex` through `left.tex` and `right.tex`. Report `lostnote` once, retaining both routes. The commented citation and the inactive appendix's undefined citation and reference do not enter the TeX defect list. `orphan` is unused; report its bibliography location separately.
- **Exact key reconciliation.** The active Quarto include adds an exact `wick` use, an unresolved `ambers` with a one-edit suggestion `amber`, and a malformed `bad!key`. A suggestion does not resolve a citation. Keep distinct locators for missing, unused, malformed, and near-match evidence. Count distinct valid cited keys, distinct source sites, and path-expanded occurrences separately. `slate` has two exact bibliography definitions; report both locations, not a unique match.
- **Scoped metadata review.** Compare the four keys cited in `metadata.tex` with the separate fictional audit and comparison records. `atlas` is absent from the audit, the `slate` title disagrees, and the `wick` year is missing. Each blocks this scoped metadata check. The comparison record models an independent source; it is not external verification.
- **Owner review.** The prose value `0.125` and table value `0.152` have different source locators. The declared `site` adjustment is absent from the model formula. Route these to their owners in separate review lanes; do not execute the model or change values, code, or claims.

### Gate the current recorded build

Use the bundled `scripts/check-manuscript-build.mjs` protocol described in the skill. Bind the exact source files through the input manifest, and retain the log, render and independently pinned review. For the recorded exercise, seed an undefined `lostnote` citation and an overfull-box warning; rejecting the overflow and recording the unresolved citation keeps the build check blocked even when the transcript declares exit zero. A correction that leaves either diagnostic still blocks. Replaying an old log or substituting an old render is not a retest. Only a current source manifest, matching log and render, and a fresh review without either finding clear this **recorded build check**. Keep earlier evidence unchanged.

The log and opaque render in this exercise are synthetic records, not compiler or PDF observations. A clear recorded build check does not clear the separate structural, metadata or owner-review items, validate venue requirements, establish novelty or scientific support, or authorize release.

<a id="contribution-declaration-bounds"></a>

## Check contribution and declaration records for a frozen candidate

Use this standalone replay to distinguish a missing declaration, an unconfirmed role, a disputed role, and a stale record. These are separate findings; a reported signature for one author or an earlier revision satisfies neither another author's requirement nor the current requirement. This exercise uses three fictional contributors and a fictional venue. Its `reported-signed` entries are test labels, not signatures.

From the repository root, run `node --test test/research-submission-packaging/scripts/check-contribution-declaration-bounds.test.mjs`. The test uses only Node's standard library and the adjacent checker; it does not run the submission workflow or source tools.

### Local record format

`checkContributionDeclarationBounds({ candidate, checklist, ledger, pins })` accepts three UTF-8 buffers and the separately retained SHA-256 values `pins.candidate`, `pins.checklist`, and `pins.ledger`. Each buffer is `JSON.stringify(record, null, 2)` plus one LF, without a BOM, and at most 64 KiB. Each record uses `schemaVersion: 1` and the corresponding `kind`:

| Kind | Fields |
| --- | --- |
| `contribution-candidate` | `revision`, `manuscriptSha256` and `authors` (`id`, `revision`, `roles` for each author). Roles are supplied, not generated. |
| `contribution-venue-checklist` | `venue`, `revision`, and `requiredDeclarations`. Each listed declaration applies to every listed author in this schema. |
| `contribution-declaration-ledger` | `contributions` and `declarations` arrays. Each row gives `author`, `authorRevision`, `id` (role or declaration), `candidateSha256`, `checklistSha256`, `state`, and `evidenceSha256`. |

Use lowercase ASCII letters, digits and hyphens for identifiers (1–64 characters, starting with a letter or digit). Each array and each expected author-by-item matrix is limited to 64 entries. A supplied row must match one expected author and item, without duplicates. A contribution state is `reported-confirmed`, `unconfirmed` or `disputed`; a declaration state is `reported-signed`, `unconfirmed` or `disputed`. Supply an evidence digest for every row except `unconfirmed`, where it may be `null`. Omit a missing row; don't replace an absence with a passing placeholder.

Freeze the candidate inventory and applicable venue checklist before review, then retain the ledger and all three pins. For a new candidate or checklist, keep the old ledger and pins as historical evidence. Do not edit old bindings or refresh a pin to make a changed record pass. Record fresh observations only after checking the current revision; preserve unresolved disputes and route them to the designated people.

The checker throws on invalid input or pin mismatch. It reports each expected row as missing, stale, or in its supplied current state. A stale row still shows the old reported state and lists the mismatched bindings (`candidate`, `checklist`, `author`). `recorded-current` means only that all expected rows have the right bindings and reported states. The checker does not read the manuscript or underlying evidence bytes, verify a signature or author identity, establish the applicability or completeness of venue rules, decide attribution or author order, or authorize release. `release` is always `withheld`.

### Acceptance comparisons

Compare the declaration with the supplied records at the exact scope and revision: keep the author or subject, item or activity, applicable candidate and policy/checklist revision, and any recorded reviewer and disposition together. For manuscript assistance, use the author-declared activity and exact span; do not infer how text was written. Keep omissions and claims without matching accountable records separate. A recorded reviewer, disposition or reported signature does not certify the declaration or establish author assent.

The replay keeps three distinct failure modes separate:

| Scenario | Observation |
| --- | --- |
| Missing and stale declarations | A has a reported declaration, B lacks the same declaration, and A's older record is stale on the revised candidate. No form is generated. |
| Unconfirmed and disputed roles | The three CRediT role entries preserve the subject and evidence digest or absence; B stays unconfirmed and C stays disputed. No attribution or ordering is decided. |
| Venue checklist revision | The fictional checklist revision alone makes all five prior declaration rows stale; B's omission remains missing. This is not a claim about a real venue. |

On `paper-2`, the newly recorded fictional contribution observations still show B as unconfirmed and C as disputed. A's `paper-1` reported signature is stale, and release remains withheld without any proxy attestation. An otherwise complete fixture also checks that a single stale record prevents `recorded-current`.

The independently retained pins for the synthetic original (`paper-1`, `venue-1`) are literal constants in the focused test. Separate boundary checks cover pin mismatch after a byte edit, noncanonical serialization, a duplicate record, a mismatched author revision, and a record attached to an unexpected author/role pair.

<a id="dated-pdf-preflight"></a>

## Rehearse a dated PDF preflight

This exercise uses fictional Lantern templates, policies and manuscript text. Run it from the skill directory:

```text
node scripts/check-dated-pdf-preflight.mjs
```

The exercise pins the January 15 template even though a May 20 release is also present. The February 1 checklist selects the earlier release; its date and the template checksum do not establish that the checklist is current. For a real handoff, verify current policy and applicability separately.

### Checks

- **Fix the rule scope before counting.** The fictional review paper can exclude its marked final appendix page; the review poster cannot. Do not use a paper profile to clear a poster. The camera-ready paper counts all pages, checks the required supplement and does not treat author identity as an anonymity failure.
- **Check source before compile.** The fixed broken source has an undefined label, missing bibliography key, missing `plot.tex` and an unclosed `quote` environment. The portable check reports all four with digests of the exact inputs and `null` for the absent plot. `blocked-before-compile` is not a compiler exit. Resolving a citation key does not establish source support for a claim.
- **Inspect the output separately.** The optional replay measures pages, searches for the planted identity in extracted page text and in the PDF Author field, and checks font embedding. It fingerprints the inspected PDF bytes. It can keep an extra body page, an unembedded font and identifying metadata as three distinct findings on the same successful build. A checksum mismatch does not suppress the overage. Visual inspection is explicitly `not-run`; text extraction is not a visual anonymity or layout review.

The portable exercise runs without native tools. Its rule tests use declared examples, not measured PDF observations. To run the optional build and inspection, explicitly supply absolute paths to trusted, already-installed `pdfLaTeX`, `pdfinfo`, `pdftotext`, and `pdffonts` in `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFINFO`, `AIO_TEST_PDFTOTEXT`, and `AIO_TEST_PDFFONTS`, plus `AIO_TEST_PDF_SCRATCH` pointing at a disposable local offline scratch parent. Keep the environment offline; these options are not a sandbox. Do not install or fetch packages to make the exercise pass. The replay accepts no external TeX, PDF or template inputs. It creates a fresh directory, disables shell execution from TeX and enables no installer, and removes the scratch files after the run. A missing opt-in leaves native checks `not-run`.

In the local MiKTeX and Poppler replay, the camera-ready build flagged the unembedded font and absent supplement, the review PDF exposed the fictional author in a footnote, and the appendix case counted one body page from a two-page file. A separate build reported three independent defects (page excess, unembedded font, and author metadata); the missing-plot case had a nonzero compiler exit and no released output.

The exercise does not support arbitrary TeX syntax or PDFs, establish venue compliance, certify anonymity or support, or authorize release or submission. Use the bundled recorded-build check separately when reconciling a retained manuscript-build receipt.

<a id="disclosure-conflict-and-bibliography-review"></a>

## Local submission review replay

From the source checkout, run `node --test test/research-submission-packaging/scripts/check-disclosure-conflict-and-bibliography.test.mjs`. To inspect the records, run `node skills/research-submission-packaging/scripts/check-disclosure-conflict-and-bibliography.mjs`. The commands use original fictional Lantern Index records. The replay reads no user files and changes no inputs.

### Fragment 1: Disclosure, conflicts and integrity

Use the [scope and revision comparison](#acceptance-comparisons) for the disclosure cases in both fragments.

- **Prose assistance:** The figure-only declaration misses `intro.tex:2:1-19` and `appendix.tex:2:1-21`. Both remain in scoped human review for voice, claims and applicable policy.
- **Figure history:** Pin the supplied `lantern-r3` checklist and both figure digests. `shelf` has uncertain history and a recheck date of `2031-05-08`. Replacing the checklist with `lantern-r4` reopens both checklist-bound reviews without changing either figure. The original and revised checks retain the original pin.
- **Peer-review handoff addendum:** Attach one row per author–reviewer pair before reviewer selection. Preserve the held source locator and any relevant dates. The same-name roster entry is ambiguous, the affiliation records overlap in 2024–2025, and the held 2022 byline names both coauthor IDs. Route all three to a human for disposition; do not use the exercise to probe private sources, infer identity or select reviewers.
- **Integrity ledger:** The current comparison matches `table.txt:2`, cannot check `annex.txt:3`, and omits prior finding `I-LANTERN-01`. The inaccessible exhibit and the unresolved finding are separate blockers. Replay stale and unnamed closure evidence against the [requirement for current, specifically located evidence](#review-the-candidate-and-its-inputs), then separately replay the current candidate receipt naming the exact finding and held recount. Only the named finding reconciles in the last case; coverage is still incomplete.

### Fragment 2: Bibliography and accountable disclosure

- **Bibliography replay A:** `lanter` in `intro.tex` is missing and has a near match (`lantern`). The unused valid entry and malformed `damaged` entry are separate findings. Replay B puts `shelff` in the active appendix while retaining the exact `lantern` use in the introduction. Both replays report file, line and column, omit the commented draft include, and leave the input digests and literal citation keys unchanged. A near match is a suggestion, not a replacement.
- **Two editing uses:** Keep the introduction voice disposition and appendix claims disposition separate under the local policy. An extra declaration claim at `results.tex:4:1-8` lacks an accountable record and is blocked. In the separate figure-only run, both prose scopes are omitted and remain pending.
- **Editing and idea generation:** In the complete declaration run, the idea paragraph at `intro.tex:3:1-18` lists the methods reader under `lantern-r3`, but its author decision remains unverified. In the figure-only run, the prose and idea scopes are both omitted and review is pending.

The bibliography scan only handles the literal fixture grammar; it is not a TeX or BibTeX parser or a compiler. The other receipts compare supplied fictional records, not real identities, permissions, policies or evidence. No native rendering, release decision, submission or external delivery is performed.

<a id="fixture-output-and-submission-evidence"></a>

## Rehearse held submission checks

From the source checkout, run the shared acceptance replay:

```text
node --test test/research-submission-packaging/scripts/check-fixture-output-and-submission-evidence.test.mjs
```

The fixture uses fictional tray inventories, venues, files and policies. The local checker exports pure, scoped functions for the test; it does not run archive commands, follow links, open PDF attachments, contact a venue, or act for an owner. Keep the original package and evidence intact. A candidate that clears the recorded checks remains held.

### Replication, dated terms and disclosure scope

1. Freeze independent copies of the report result references, package inputs and result crosswalk, and any applicable plan criteria. Reconcile every cited result and every delivered result against the package and a current clean rerun. The synthetic entry point counts tiles from the copied input with no pre-existing outputs. One matching rerun receipt cannot fill in a missing figure receipt. The absolute path planted in the manifest is reported, never resolved.
2. Link each deviation to the frozen plan criterion and revised output. Retain the report, package, plan and deviation locations when the report cites a stale result or the recorded plan no longer matches. A rerun that reproduces the table does not clear a stale figure or an unmapped delivered result.
3. Pin the applicable dated venue terms. Run the preregistration branch only for the named design; check the replication binding independently. Scope declarations by artifact digest and policy digest, preserving the earlier owner's scope and decision as history. Either a changed figure or changed disclosure policy reopens that review even when the other is unchanged. A declared record does not authenticate its author or validate a registration, approval, or result.

### Retarget without changing the prior candidate

Keep the earlier desk-rejected candidate separate. Use the existing bounded substantive-field comparison in `check-frozen-candidate-review.mjs` and add byte comparisons for protected results and bibliography files. Reopen their owning reviews on differences even if a title edit itself is in scope. Remap the new word and disclosure requirements; flag the exact identifying acknowledgment in the fictional blind candidate. Return a held letter draft that makes no promise about editorial outcome. This string check is not a general anonymization review.

### Inspect emitted bytes and staged dependencies

- The fixture converter emits actual HTML markup and a small uncompressed PDF from the same Markdown subset. Record format, source and bibliography pins, output digest, and converter version separately. The replay checks local anchor IDs in HTML and printed reference tokens in PDF text operators. A changed bibliography invalidates the old output receipt; the rebuilt PDF can still contain an unresolved numeric marker. For Markdown structure, the test locates the broken fragment, skipped heading and blank alt text at source lines, then checks the corrected generated markup without following any links. It does not test general Markdown or PDF hyperlink behavior.
- For the fixed PDF format, read the title, author, embedded-file directory entry, page tree, font dictionary and text origins from the held bytes. Do not extract or inspect the embedded-file stream. Reuse `assess` from `check-dated-pdf-preflight.mjs` for the body page limit, unembedded font and author metadata findings. The test uses a sole trailing page with the fixture's exact exclusion marker as the allowed reference-page analogue, and checks left text origins against the minimum inset separately. This checks the fixture's structure and coordinates; it is not generalized inspection of all PDF layouts, font types or margins.
- Stage an unchanged class and nested image outside the source directory. Keep exact source pins, compare both copies and report the missing staged dependency. This replay does not compile the staged template. A structural PDF or a successful compiler exit elsewhere does not demonstrate compliance on the exact staged PDF.
- Check the held HTML source and local fixture asset set for the missing figure, malformed formula text and private fixture path. Keep the candidate blocked until corrected; even after those three checks clear, visible rendering of the figure and equation is still unobserved.

### Observations still needed

- **RTL and long tables:** Inspect a real offline PDF export at the exact digest, recording renderer version, fonts, mixed-script reading order, local resource loading and the long-table page breaks. Do not substitute source markup or a declared result for the observation.
- **Compiled template preflight:** Observe a successful compilation and measure the page limit, margins and fonts on that exact compiled candidate. The fixture above observes a generated PDF, not that native compilation.
- **Conference poster:** Require a held one-page export at the exact print size with its digest and an observed clipping check. Track the figure revision separately from the headline-to-evidence review; the fixture cannot establish claim support or authorize replacements. Preserve the prior poster and record the owner's scoped decision only after obtaining it.

Neither the structural replay nor these handoff steps establish visual fidelity, accessibility, scientific support, human review, permission, or release readiness.

<a id="frozen-candidate-review"></a>

## Review a frozen submission candidate

From the source checkout, run `node --test test/research-submission-packaging/scripts/check-frozen-candidate-review.test.mjs`. This replay uses an invented clay-tile manuscript and local JSON records, not a live venue or actual submission. The [fixture checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-frozen-candidate-review.mjs) is a read-only module for these records. It accepts UTF-8 JSON objects serialized with two-space indentation and a trailing LF, with a separately retained SHA-256 pin for each record. Do not regenerate a pin to clear an unexplained change.

### Review the candidate and its inputs

Freeze the prior candidate and retain its independently recorded digest before staging a separate retarget proposal. Check the full proposal against the edits the specific plan allows. Keep findings outside that scope separate; neither an allowed retarget nor a staged draft clears an earlier concern.

- **Frozen audit:** Bind the candidate's located manuscript values to the exact held analysis record. Keep automated flags and their dispositions: the wrong rounding display `1.23` is corrected to `1.24`; the denominator `60` still disagrees with the held `40`. For those flags, compare the independently recorded reviewer disposition with the candidate, results, locator, and both compared values. Without a matching scope, leave confirmation pending. The named reviewer in the exercise is a fictional role, not an authenticated human.
- **Retargeting:** In this four-field projection only the cover paragraph is mutable. Reject changes to the theorem, numeric result, and bibliography independently. The original digest appears in both allowed and rejected receipts; neither rewrites the prior record.
- **Obligations:** Take the union of the retained open obligations and current checklist. `F7` is absent from the new list but stays open; its old pass remains visible as stale. To close a finding or obligation on evidence, require a receipt for the current candidate that names the exact item and locates the evidence supporting closure. In this obligation fixture, bind evidence to the current checklist as well. A waiver instead requires both bindings and must match the frozen fictional owner role. Either can dispose of that isolated row, not establish authority or clear the whole package.
- **Field provenance:** Count Unicode code points for the mock limit. Report length and population provenance separately, even if both fail in one field. Compare the declared population value to the pinned source at its declared locator; an inference stays unverified even when short. This is not an entailment checker and does not discover unmarked population claims.

### Keep independent observations in the handoff

On the same frozen candidate, prose says `21` where the held result is `12`. This is a verified local mismatch. The current figure receipt is only a recorded pass, and the required citation audit did not run. List the numeric mismatch and missing audit as separate blockers. A stale quotation remains unverified while the current missing `Table B` blocks review. In a separate recheck, an altered quotation does not match the held manuscript passage, but the required materials-ledger provenance statement is genuinely absent from the fixture; confirm only the latter. These rechecks concern exact fixture values, not the scientific validity or completeness of the source.

Review HTML, PDF and DOCX separately against the same frozen source. Bind each row to the source, its own output and check receipt, and retain the build declaration and finding locations. A missing receipt leaves a check unrun; stale evidence cannot transfer findings to replacement bytes. A failure in one format stays open regardless of what the other receipts report.

The mock source requires `Shelf log A`. The mocked HTML and PDF references are present; the DOCX reference is missing even though its mock build declares success. Even a clean replay would leave native review unrun: the outputs are JSON stand-ins, not native HTML, PDF or DOCX builds. The native render-matrix observation remains unverified.

Nothing here approves release, establishes reviewer identity, verifies a real waiver, or contacts a provider or venue.

<a id="held-cover-letter-evidence"></a>

## Held cover letter: local rehearsal

**Fictional fixture only. Do not send or submit.** The recipient is an invented editorial role, not a contact. The result is a count from the three synthetic rows below, not a research finding. No declaration, approval, or transfer is recorded.

Each fenced block is a separate evidence record. The payload starts after the opening fence and ends with one LF before the closing fence. The focused test retains SHA-256 pins for the original UTF-8 bytes; do not replace them when replaying a changed input.

### Candidate and dated fit

```candidate
Title: Counting explicit labels in a toy index
Revision: toy-index-r1
Table 1, label column:
A | present
B | present
C | absent
Table 1 result: 2 of 3 synthetic records carry an explicit label.
```

```checklist
Recipient: Methods Notes Editor, Lantern Index Rehearsal Journal (fictional)
Fit reviewed on: 2026-11-29
Fit rationale: The fictional Methods Notes section asks for worked examples that readers can check from a small table.
Required declaration: author approval
```

### Review receipt

The synthetic reviewer checks the result by counting the three rows, not by trusting the result sentence. The receipt binds that statement and location to both the candidate and the dated fit/checklist. Author approval is not part of this review.

```review
{
  "schemaVersion": 1,
  "candidateSha256": "969693c4b263345ba9e7889e853cf69fd71a6faa5b94ad98f3823a8fdd9e0b26",
  "checklistSha256": "d14415129cccf29dbea3355b1dd0ccbee7848ffe9c23e09ff997da5f5183722c",
  "resultLocator": "Table 1",
  "resultText": "2 of 3 synthetic records carry an explicit label.",
  "outcome": "reviewed"
}
```

### Held letter

```letter
[FICTIONAL LOCAL DRAFT — HELD; DO NOT SEND]
To: Methods Notes Editor, Lantern Index Rehearsal Journal (fictional)
Re: Counting explicit labels in a toy index

Dear Methods Notes Editor,

The note walks readers through a label count they can verify directly: 2 of 3 synthetic records carry an explicit label (Table 1). The fit review of 2026-11-29 points to the Methods Notes section because it asks for worked examples readers can check from a small table.

Required declaration — author approval: PENDING (not confirmed).
```

### Acceptance comparison

- **Original** (`S-2180704a7e8feb32`, criteria prefix `61a436639bc7`): the letter names the fictional editor and section, cites the exact reviewed result and location, and gives the date and reason for fit. Author approval is explicitly pending; the letter contains no attestation or transfer claim.
- **Consolidated**: the unmodified candidate and checklist reconcile with the reviewed result and held letter. A result-affecting edit or a material checklist change makes the prepared letter stale. Keep the original letter and receipt as historical records; do not present the old letter as current or carry its review over to revised bytes. Get a new review before preparing a revised draft.

Run `node --test test/research-submission-packaging/assets/held-cover-letter-evidence.test.mjs` from the checkout. This is bounded fixture evidence, not a product validator, an independent review of a real manuscript or venue, a release decision, or evidence for other criteria hashes.

<a id="held-desk-card-review"></a>

## Held desk-card submission review

Replay original fictional records for *Desk-card inventory*, a note for the fictional Staple & Tray Bulletin. Start with the held edit, then reuse this candidate context for the policy, reproduction and highlights checks. Run `node --test test/research-submission-packaging/scripts/check-held-desk-card-review.test.mjs` from the source checkout. The checker works in memory on these synthetic records and never writes, replaces, uploads or submits a document. No result attests to human approval, a real venue policy, native rendering, delivery or release readiness.

```json
{
  "title": "Desk-card inventory",
  "venue": "Staple & Tray Bulletin",
  "document": {
    "anchor": "The cards were sorted by tray.",
    "addition": "This note counts only the sample cards.",
    "revision": "desk-1",
    "citations": ["CITATION TrayA", "CITATION TrayB"],
    "comment": "Clarify the sample boundary.",
    "deletion": "all cards"
  },
  "inventory": ["red", "red", "blue"],
  "highlightRule": {"count":3,"maxCharacters":40},
  "result": {"id":"tray-count","text":"Two of three sample cards are red.","locator":"Table 1"},
  "policies": [
    {"venue":"Staple & Tray Bulletin","role":"author","revision":"A2","checkedOn":"2026-10-01","use":"copyedit provided prose","permission":"confirmed-allowed","location":"AI-use note"},
    {"venue":"Staple & Tray Bulletin","role":"reviewer","revision":"R3","checkedOn":"2026-10-02","use":"summarize confidential review material","permission":"unconfirmed"}
  ],
  "uses": [
    {"role":"author","use":"copyedit provided prose","confidential":false},
    {"role":"reviewer","use":"summarize confidential review material","confidential":true,"material":"FICTIONAL PRIVATE REVIEW TOKEN"}
  ]
}
```

### Review boundaries

- **Held edit:** inspect exact unpacked WordprocessingML fixture parts. Check field codes and links, comment anchors and relationship, tracked deletion and paragraph style against the pre-edit record. Only the authorized prose delta may differ. A damaged trial yields a replacement map scoped to the exact original bytes and anchor; preserve those bytes as authority. A clean trial is not a file replacement decision.
- **Policy:** carry explicit venue, role, revision and date into the packaging handoff. Prepare only the allowed author disclosure. Missing or unconfirmed reviewer permission withholds the confidential material; never put its text in output.
- **Letter:** bind the draft to a seed identifying manuscript bytes, reproduction receipt bytes and the current locally reproduced result. Withhold on mismatch. Retain a stale draft only as history; no audit statement carries forward, and the missing declaration stays pending.
- **Highlights:** count three proposed rows and measure Unicode code points against the fictional venue cap. Compare each claim verbatim to the revision-bound, checked fixture result; do not treat a valid locator alone as support for novelty. Report length and evidence problems separately.
- **Structural conversion:** the optional Node test uses a locally installed Pandoc to convert the fixture below to DOCX in memory. Check the actual WordprocessingML for the heading style, list levels and table cells, and replay once with the heading deliberately flattened. The test records the converter version, embedded reference DOCX identity, and source and output digests. To run it, set `AIO_BUNDLE_0E3D_PANDOC` to a local absolute Pandoc executable path before running the source-checkout command above. A skip is not a native structure observation; this test does not render pages.

```conversion-source
# Desk-card inventory

- Sample trays
  - Red sample cards

| Tray label | Sample cards |
|------------|--------------|
| Red        | 2            |
| Blue       | 1            |
```

<a id="multilingual-build-glyph-and-citation"></a>

## Verify a multilingual build before handoff

A successful TeX exit and a PDF on disk do not clear unresolved citations, missing glyphs, or stale output. Check the final build log, the exact PDF, and the receipt separately.

### Set up an offline rehearsal

Use only a fixed, first-party synthetic chapter. In dedicated local scratch, keep clean and seeded builds in separate directories so they cannot inherit each other's `.aux` files. Before rendering, compare exact-byte SHA-256 pins for the template, clean chapter, seeded chapter, bibliography and marker. Each build reads four files; only the chapter differs. Keep the pins outside the build inputs.

Select trusted, preinstalled MiKTeX XeLaTeX and Poppler `pdftotext` by absolute local paths. Record the versions and compare the binaries with independently retained SHA-256 pins before launching them. The reproduction needs the `report` class, `fontspec`, Arial, and Computer Modern already installed. Work offline; do not install missing dependencies or compile supplied templates. Launch XeLaTeX directly (no shell), with `--disable-installer --disable-write18 --dont-parse-first-line --interaction=nonstopmode --halt-on-error --file-line-error`. These flags do not isolate an untrusted TeX document. If native tools or dependencies are unavailable, record the native check as unverified.

### Check both passes and both PDFs

Run two XeLaTeX passes per variant, retaining the final log and PDF digests separately. The synthetic bibliography uses LaTeX's `thebibliography` environment. The clean key is unresolved on pass one; it must resolve on pass two. Inspect page text in UTF-8 using `pdftotext -layout -enc UTF-8`; treat it as an extraction check, not a visual review.

| Gate | Exact witness in the seeded fixture |
| --- | --- |
| Unresolved citation | `chapter.tex:2`, PDF page 1: XeLaTeX still reports `missingbench` undefined on pass two. Page text reads `Control citation: [?].`, rather than the control's `[1]`. Page 2 still contains the `Synthetic Bench Note` bibliography entry. |
| Missing glyph | `chapter.tex:3`, PDF page 1: XeLaTeX reports `Missing character: There is no Ж in font cmr10!`. The glyph probe has empty brackets instead of the control's `[Ж]`. `Ж` is U+0416; the seed explicitly selects OT1 Computer Modern for this character only. |
| Stale output | Present the prior clean PDF under the seeded build's retained receipt. The observed PDF SHA-256 matches the prior clean pin, not the seeded pin. Do not overwrite either pin or regenerate the review to make the old PDF pass. |

Run the [recorded manuscript build checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-manuscript-build.mjs) with the input directory, manifest, requirements, normalized log, candidate PDF, review, and retained review SHA-256. Bind the engine executable pin in the engine identifier and record the output digest from the observed PDF. Record the citation as `citation:` and the missing glyph as a separate `warning:` with no acceptance decision. A fresh seeded PDF is blocked by `unresolved-citation` and `unreviewed-warning`; the prior PDF adds `stale-output`. The checker reconciles the supplied evidence; it does not parse a native TeX log, extract PDF text, or clear a handoff.

This rehearsal covers a Latin chapter with one Cyrillic glyph probe and one citation key. It does not verify visual appearance, other scripts or fonts, an external bibliography backend, accessibility, venue compliance, or release readiness.

<a id="native-article-reference-diagnostics"></a>

## Article reference replay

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

<a id="native-bilingual-tex-preflight"></a>

## Rehearse a bilingual TeX build

From the source checkout root, run:

```sh
node --test test/research-submission-packaging/native-tail-bilingual-tex.test.mjs
```

The engine-declaration check runs without TeX. For the native comparison, work offline and set these environment variables before running the same command:

- `AIO_MULTILINGUAL_XELATEX`, `AIO_MULTILINGUAL_PDFTOTEXT`, and `AIO_MULTILINGUAL_PDFFONTS`: trusted absolute local paths to preinstalled MiKTeX XeLaTeX and Poppler executables. Set the matching `_SHA256` variable for each to the trusted executable's lowercase SHA-256. On Windows, `Get-FileHash -Algorithm SHA256 -LiteralPath $env:AIO_MULTILINGUAL_XELATEX` displays the XeLaTeX digest; use the corresponding absolute paths for the Poppler digests.
- `AIO_MULTILINGUAL_SCRATCH`: an existing dedicated local scratch directory. Each run makes and cleans up a fresh subdirectory. Preinstalling or refreshing dependencies is not part of this check: the supported setup already has the LaTeX `report` class, `fontspec`, and Arial.

Missing settings skip the native comparison; unrecognized tool banners leave it unsupported. An opted-in build error does not clear any native observation. The test runs only the fixed synthetic bytes, with no shell, shell escape, or TeX package auto-install. The fixture has no remote sources; these options are not an OS network sandbox. An undeclared engine blocks dispatch; the test does not guess pdfLaTeX or any other replacement.

### Expected evidence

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

<a id="native-gy-docx-reference"></a>

## Keep a format-specific missing reference open

From the source checkout, set `AIO_GY_DOCX_REFERENCE=1` and select absolute paths to a trusted installed Pandoc binary (`AIO_GY_DOCX_PANDOC`), `pdftotext` (`AIO_GY_DOCX_PDFTOTEXT`), `pdflatex` (`AIO_GY_DOCX_PDFLATEX`), and an existing disposable scratch directory (`AIO_GY_DOCX_SCRATCH`). Run `node --test test/research-submission-packaging/native-gy-docx-reference.test.mjs`.

The replay builds actual HTML, PDF and DOCX from a fixed fictional source and compares a clean DOCX with a candidate whose input omits one reference definition but retains its marker. HTML resolves the anchor, the PDF text has the numbered reference and definition, and the control DOCX retains the footnote. The seeded DOCX remains open on native read-back. The test reports exact output digests and their separate verdicts. The synthetic inputs are local, with no shell escape, downloads or external publication.

<a id="native-observed-candidate-reinspection"></a>

## Reinspect the exact manuscript candidate

A successful build does not promote a manuscript. Keep the editable source manifest, compiler record, and inspection tied to the same PDF digest. An inspection of an earlier revision cannot clear a finding on the new one. A layout repair also cannot clear independent venue or scientific-scope blockers.

### Run the synthetic checkout exercise

From the source checkout root, run:

```console
node --test test/research-submission-packaging/native-observed-candidate-reinspection.test.mjs
```

Before running, set these environment variables to explicitly selected trusted absolute local paths:

| Variable | Path |
| --- | --- |
| `AIO_TEST_PDFLATEX` | Preinstalled `pdflatex` from MiKTeX or TeX Live, with the pdfLaTeX format, standard `article` class, and Computer Modern fonts already available |
| `AIO_TEST_PDFTOTEXT` | Poppler `pdftotext` |
| `AIO_TEST_PDFFONTS` | Poppler `pdffonts` |
| `AIO_TEST_PDFINFO` | Poppler `pdfinfo` |
| `AIO_TEST_PDFTOPPM` | Poppler `pdftoppm` |
| `AIO_TEST_PDF_SCRATCH` | Existing non-root local directory for disposable work |

A missing selection skips the test and leaves the observations open. No mock receipt substitutes for a native result. The exercise builds fixed first-party inputs in fresh disposable directories using bounded, shell-free invocations. TeX shell escape and package installation are disabled. No manuscript path or external material is accepted. On a completed run, the diagnostic output records tool versions and hashes of native build, PDF, and inspection evidence. The scratch directory created by the test is removed at exit.

### Expected assertions

| Criterion | Expected evidence and decision |
| --- | --- |
| `0351bc22eaf7` | Current editable inputs staged with an earlier PDF fail the binding gate. The existing build checker rejects the old PDF bytes against the exact rebuilt candidate's receipt. Prior inspection cannot clear the current build. Exact reinspection is required after findings and again after repair; only the freshly inspected repair clears the seeded render defects. |
| `7ca0ba834572` | The rebuilt PDF contains the ruler commands, but Poppler shows no ruler on page 1 and a red ruler cut off at page 2's crop edge. At 72 dpi only 82 of 140 pixels of intended width are visible. The page 2 font inventory and compiler log record the `OT1/cmr/m/zz` to `OT1/cmr/m/n` substitution. Reinspect the repaired candidate for the full-width ruler and no substitution warning. |
| `14f292af311e` | The retained prior editable files, bibliography, and PDF are byte-identical after retargeting. Both candidate PDFs exceed the new one-page limit and contain the fictional identifying acknowledgment on page 1. Source comparison and PDF extraction catch the unintended results change from 12 to 21. The prior review concern remains logged as unresolved. Even after the render repair, the blind venue candidate stays blocked. |

These checks cover the seeded ruler, font substitution, page count, and declared acknowledgment marker, not general layout or anonymity. Manual visual and assistive-technology reviews, user testing, rights clearance, and submission approval are not run. No candidate is promoted.

<a id="native-pdf-page-budget"></a>

## Check the page budget on the exact built PDF

A successful PDF build is not a submission decision. Keep the source manifest, build log, output digest, and inspection together. Compare them against the pinned venue policy and template, then track citation, dependency, layout, font, and metadata findings separately. Count physical pages by their approved roles; don't subtract the number of sections named “References” or “Appendix.”

### Run the local synthetic exercise

From the source checkout root, run `node --test test/research-submission-packaging/native-tail-page-limits.test.mjs`. To opt in, set `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFTOTEXT`, `AIO_TEST_PDFINFO`, and `AIO_TEST_PDFFONTS` to the trusted absolute paths of the corresponding installed executables. Use an existing MiKTeX or TeX Live installation with the prebuilt pdfLaTeX format and standard `article` and Computer Modern files; PDF tools must be Poppler. Set `AIO_TEST_PDF_SCRATCH` to an existing trusted local non-root directory for disposable work. If any selection is absent, the test skips and all native observations remain open. No fallback substitutes a mock receipt.

The test builds only its fixed first-party sources in a newly created directory, with no shell escape or package installation. It does not open a browser or accept a manuscript path. Diagnostics on a completed run bind native tool versions, source-file digests, compiler log and recorder digests, and PDF digests. The diagnostic output is not a pre-existing receipt or approval. The test removes its disposable directory at exit.

### Expected assertions

| Criterion | What the direct exercise checks |
| --- | --- |
| `f9cc57863fcc` | The second pdfLaTeX pass records an undefined `ghost` citation but not an undefined `held` citation. The PDF still has six eligible body pages under a five-page limit; reference page 7 and draft appendix page 8 are exempt. The document stays blocked. |
| `0351bc22eaf7` | An earlier compiled PDF paired with the current source cannot satisfy both build and inspection bindings. The exact rebuilt PDF has a page 4 rule extending outside its crop box (shipout positions and `pdfinfo`) and a substituted math font (native log and page 4 font inventory). Even matching machine observations leave reinspection required. No actual visual or assistive-technology review is performed; those observations stay open. |
| `e1e26480f4b6` | The paper and a one-page landscape LaTeX slide fixture have separate native build records and share `analysis.tex`. The old PDF contains `ROWALPHA`; the updated paper and rebuilt slide contain `ROWOMEGA`. The slide's old include pin fails independently of the paper's six-page body; refreshing the slide leaves the page and citation failures in place. |
| `099a1c8b91f6` | Both compile passes succeed on the venue candidate, but the body exceeds the limit, `pdffonts` reports an unembedded Courier font, and `pdfinfo` reports author metadata. A fourth independent finding compares a body marker's extracted left edge against the pinned template's expected band; the template control is within the band. |
| `e651df690c6b` | The exact compiled venue candidate and policy are digest-bound. It has six body pages and one allowed reference page, not seven eligible pages. The body overrun, unembedded font, and author metadata each block the candidate. |

The policy and LaTeX inputs are synthetic, not venue guidance. The single left-edge marker demonstrates the seeded margin change, not full geometry compliance. A rule exceeding its crop box is machine evidence of clipping at a specific location, not a report of what a person saw. After any repair, rerun the build and inspections against the new digest; retain human render review, accessibility, and release decisions as open until separately observed on that same candidate.

<a id="observed-keyboard-and-recovery-retest"></a>

## Keyboard and recovery retest

Use this fictional rain-gauge supplement to separate source findings, interaction observations, and checks that did not run. The example covers named locators on three builds, not overall WCAG 2.2 conformance or release readiness.

### Run the local observer

Run `node scripts/check-observed-keyboard-and-recovery-retest.mjs` from the skill directory with trusted, preinstalled Node.js. Without browser opt-in, the observer checks only the pinned HTML source and reports `browser-not-run`; keyboard, plot, and recovery are all `not-run`.

To collect live interaction evidence, explicitly set `AIO_OBSERVED_RETEST_CHROMIUM` to the absolute path of a trusted, preinstalled Chrome or Chromium executable and `AIO_OBSERVED_RETEST_SCRATCH` to an existing local scratch directory. The observer uses a new disposable profile, file URLs, blocked network loads, and headless Chromium over a local pipe. It takes no HTML or receipt input. It sends browser input events instead of calling DOM `click()`, setting focus or values, or setting result text from the driver. It reads focus, visible text, and control state back from Chromium, and removes the temporary workspace afterward. The reported browser version, viewport, build digest and locators identify the scope of the observations.

| Build | SHA-256 |
| --- | --- |
| A | `c5aae7467ba73deea3badaf60a3a4d6787b102161fd6745a18c8a99fe5af4468` |
| B | `39fab76fdc73b5bc232495790e0b55e512dc977549e0dc0d8b5659baeef05f44` |
| C | `1d4fb20785ab86d9f22caf98675f847e6e0a194b8151ef6215e53b004d0daeab` |

### First case: main heading and Apply

- Inspect `#title` (1.3.1). A uses a paragraph for the main title; B replaces it with an `h1`.
- Tab to `#apply`, confirm focus, and press Enter. On A the expected keyboard failure is `#applied` remaining “Pending”; a pointer click is the control and should change it to “Applied.” On B repeat the keyboard action from a fresh page and expect “Applied.” A focused element alone is not a completed task (2.1.1).

### Second case: plot, heading hierarchy, and recovery

- On B, Tab to the summary under `#plot-data`, press Enter, read Dawn **2** and Dusk **8** in `#values`, and press Enter again to close it. C repeats this same task (2.1.1). This is one plot-disclosure task, not a test of every modality or every plot feature.
- Inspect `#daily`, a declared direct subsection of `#readings` (1.3.1). B marks it as `h4` under `h2`; C uses `h3`. This finding is about the declared relationship, not a general rule that any skipped level fails.
- Enter `8` at `#range` and keyboard-activate Save range. On B, `#range-error` says only “Invalid input.” The scoped task stops rather than guessing the valid setting. On C the visible text says “Enter 7, then choose Save range.” Follow that instruction with the keyboard and verify the message disappears and `#saved` reads “Saved 7.” This tests whether the fixture supplies an actionable correction (3.3.3), not whether unprompted users or assistive technologies will find it.

### Compare without erasing gaps

Only after a successful opted-in observation, compare each result at the same locator on the changed bytes. A → B should resolve `#title` and Apply, carry `#daily`, and introduce the recovery failure only if recovery passed on A. B → C should resolve `#daily` and recovery and keep plot disclosure passing. The reconciliation checker only classifies bound receipts; it does not operate the browser. Keep the plan and baseline receipt digests separately, and never treat a replay of B's receipts as evidence for C.

B's declared `currentColor` is outside the contrast probe's restricted grammar at `#scan-note`. This produces an actual parser limitation (`scan-failed`, no measurement), not an observed contrast failure nor a clean result. The annex reading-order task (`#annex`, 1.3.2) remains `not-run` on every build. Screen-reader behavior, broader keyboard coverage, visual review, and conformance are not assessed.

<a id="offline-build-and-reader"></a>

## Local manuscript packaging replay

Keep the draft and its includes, the build evidence, the candidate output, and the inspection record separate. A matching hash establishes which bytes a record describes, not what someone observed. This replay uses fictional data only. It neither submits nor promotes any candidate.

From the checkout root, run the shared fixture replay with `node --test test/research-submission-packaging/offline-build-and-reader.test.mjs`. For a local record, pipe generated UTF-8 JSON into `node skills/research-submission-packaging/scripts/check-offline-build-and-reader.mjs MODE`. The helper prints JSON; exit 1 means a recorded blocker or finding, and exit 2 means invalid input. Exit 0 is a narrow record/structure check, not approval. Use compact JSON or two-space `JSON.stringify` output, with at most one trailing LF. Embedded source and evidence fields are strings; hash their exact UTF-8 bytes before putting them in the record.

### Build and review the candidate separately

Reuse `node skills/research-submission-packaging/scripts/check-manuscript-build.mjs INPUT_DIR MANIFEST REQUIREMENTS LOG OUTPUT REVIEW RETAINED_REVIEW_SHA256` for the versioned build manifest, pinned toolchain and log, output binding, and total-page check. Treat the output as opaque until inspected. A figure edit makes the earlier PDF stale even if the retained transcript still matches the old PDF. Keep the old output with its old inputs; do not relabel it as newly built.

Use `pages` for the additional venue scope that distinguishes main text from an exempt appendix. `baseline` and `current` each name `manifestSha256` and `outputSha256`. `scope` names those same fields plus `pages` (one `main` or `appendix` entry per declared page), `maxMain`, and `appendixExempt`. Optional `inputs` rows bind a `name` to `expectedSha256` and the supplied `current` include text. Compare this scope with the full-output preflight for the same candidate. The replay keeps changed inputs and the page overage separate: six counted pages exceed a five-page cap, and a seventh, exempt appendix page is not counted. These are recorded classifications, not measurements.

Optional `inspections` rows bind the two hashes to `page`, `kind` (`clipping` or `substituted-math-font`), and `locator` such as `Table 1, right edge`. The checker retains the declared finding with its original binding and requests reinspection; it cannot close the finding. Record a fresh observation on the exact rebuilt output, including the page, location, tool/version and observed result, before marking anything resolved. This replay leaves the actual PDF clipping and font inspection open.

### Check a hand-ported TeX candidate

Use `tex` with `sourceName`, `source`, an inline `files` map of flat filename to fixture text, `template` (`name` and `expectedSha256`), pinned `engine` and `bibliography` profile identifiers, and optional `crosswalk` rows (`id`, `literal`). To tie the crosswalk to the source draft, set `origin` (`name`, `source`, `retainedSha256`) and include `originLiteral` per row. The replay locates mapped front matter, appendix, equation operators, and cited caption in the hand-ported candidate; it checks class bytes separately and reports missing images, missing bibliography or citekeys, and missing or repeated reference identities by source line. It supports literal single-argument commands and one citekey per `cite`; it is not a Markdown-to-TeX converter, bibliography engine, or validator of arbitrary macros and implicit includes. A matched literal is not an equivalence proof. Keep native build diagnostics and corrected equation rendering open without actual observations. The output reports `build: not-run` and `renderInspection: not-run`, including on a clean source preflight.

### Create an offline reader and compare the output

Use `export` with `markdown` and a `results` string containing JSON: `{"results":[{"label":"Toy count","value":null,"unit":"items","locator":"toy.csv#row=3"}]}`. This small Markdown subset accepts two `## Heading {#id}` sections, plain text paragraphs, single-line `[^id]: note` definitions with inline `[^id]` references, and a numbered figure line: `Figure 2:` followed by a Markdown image reference to the fixed `dot.png` fixture. Only the bundled fixed PNG is embedded. The output escapes text, labels null as `Missing`, and preserves the units and source locator; it never downloads an asset. Keep generated HTML and the separate digest/structure receipt together. An unresolved footnote or missing or remote image blocks the fixture even though diagnostic HTML is returned.

Use `reader` for the numbered-exhibit fidelity case: pass the respective frozen `canonical` TeX, hand-mapped Markdown `report`, `results` JSON text and `candidate` HTML with independent `retainedSourceSha256`, `retainedReportSha256`, and `retainedResultsSha256`. The supported TeX crosswalk is an explicit `% exhibit: N` line for each numbered figure, in order. Results sit inline rather than offering downloads. Modified numbers, generated section anchors, and disallowed remote or downloadable references are called out; any other byte difference also blocks. Print CSS and matched links are structural evidence only. Working browser navigation and readable print preview remain open without observation on the generated edition. Do not open an untrusted comparison candidate in a browser.

### Keep integrity findings until checked closure

Use `integrity` with the pinned `retained` JSON history (`reports` with `candidateSha256` and `findings`), `retainedSha256`, current `candidate` text and `report` JSON text. Each finding has a stable `id`, `locator`, and `note`. Carry forward the retained history when appending reports; never replace it with the latest report. An omitted finding is still open. Each optional `closures` row has `id`, `evidenceSha256`, and `evidence` (JSON text naming `findingId`, `locator`, `candidateSha256`, `reportSha256`, and `result: recorded-pass`). A closure must match the retained finding and the exact new candidate and report, and the current report must not still flag that finding. Retain the original event even after a matching closure. `recorded-obligations-reconciled` does not establish independently checked numeric consistency, reviewer identity, or authorization.

<a id="offline-build-render-evidence"></a>

## Check offline manuscript build and render evidence

Use this preflight for a fictional local candidate. It does not establish venue compliance, scientific support, reviewer authority, or submission approval.

### Reject stale evidence and count the right pages

1. Freeze the editable source and an explicit input manifest, including the bibliography and any shared table used in the paper or slides. Retain the manifest and PDF digests from each build separately. For an offline export, compare each included file's digest and mtime with the retained build evidence and the PDF's mtime. An include newer than the PDF is a stale-evidence blocker even if its bytes match. Older timestamps do not prove freshness; compare the digests too. Keep the prior receipt intact and require a fresh pinned compile before packaging.
2. Bind an explicit page map to the exact PDF digest. Record the one-based physical page numbers, their scopes, and the supplied rule for exempt content. Count the full PDF separately from the in-scope pages; exclude an appendix only if the profile allows it. For example, under a five-page main-text cap, pages 1–6 fail the limit; exempt page 7 does not contribute. Check this separately from stale inputs so fixing one cannot hide the other. The manuscript build helper's `maxPages` checks a recorded total, not a scoped count. Use the logged-build checker for citation diagnostics even when bibliography pages are exempt.
3. For a paper and deck that share a generated table, keep a separate input and output receipt and final diagnostic log for each build. After regenerating the table, compare its digest with both receipts. A refreshed paper receipt does not clear the stale deck dependency. Rebuild and recheck the deck separately.

### Compile and inspect only when the local tools are authorized and available

- Start each attempt in clean, disposable offline scratch with fixed inert source and trusted, explicitly selected preinstalled tools. Disable package installation and shell escape. Pin actual tool versions, the engine executable digest, declared class/profile and blind mode, the full input manifest, exact final compiler log, and PDF digest. An undeclared engine blocks the build check. If engine requirements or blind mode are undeclared, report what's missing and return to the owner of the profile; do not silently choose a class or mode. Do not reuse the last successful PDF as this attempt's output.
- Keep final-pass diagnostics distinct. A duplicate label belongs to the defining chapters; missing front matter to its assembly source; Roman numbering leaking into chapter one to the numbering transition; an unresolved reference to its referring and defining sources. A broken citation and a missing bilingual glyph are separate findings, with their own keys or code points, locations, severities, and owning fix paths. On a pinned rerun compare both the log and the exact rebuilt pages with the baseline before recording a fix.
- Reject a prior PDF presented as the output of new editable inputs. Bind the page-specific findings to the exact PDF digest. Record each clipped table by physical page, affected material, and observed bounds; record unexpected math font separately, comparing the expected face with the font observed for the affected equation on that page. A page-wide font inventory alone does not identify the equation's font. Rebuild from corrected source and keep both findings open until reinspection confirms the correction on the replacement bytes. Neither a successful compile nor a matching receipt substitutes for inspection. If the tool, inspection, or comparison wasn't performed, record it as not run rather than inferring it from a successful exit or source settings.

<a id="pdf-accessibility-review"></a>

## Synthetic PDF accessibility review

A candidate report has tags, and an automated inventory finds heading and table elements. A manual read-through shows that a footnote for a result is announced before the result, and the second column of the table is read without its header or unit. No screen-reader test was run in the venue's required environment.

Record the digest of the exact PDF and the locations of both findings. Keep the structural check, manual failures, and unperformed screen-reader check separate. Fix the source and export again, then retest against the replacement PDF's digest. Do not carry a passing receipt forward just because the visible page looks unchanged.

This example describes review evidence; it is not a tested PDF or a conformance certificate.

<a id="restyle-citation-and-head-conflict"></a>

## Replay a restyle with competing draft heads

A formatting change can drop a citation or break a reference even when compilation exits successfully. Stop the candidate handoff while the selected draft has a competing head. A reviewed resolution permits a fresh check; it does not inherit the old result or authorize submission.

### Freeze, resolve, and replay

1. **Freeze the checkpoint.** Record the common base and both head digests, the approved restyle scope, and the last reviewed stage inputs and results. Retain the originals separately. If a head changes or the conflict has no reviewed resolution, withhold the candidate and record why. Do not run candidate checks on an arbitrary choice of head.
2. **Pin the resolution separately.** Bind the review to the observed head set, both exact competing revisions, and the resolved manuscript digest. Confirm what survived the merge. In the fixture, `Drop` disappears from usage, the competing draft contributes `Add`, and the section reference must be repaired. Confirm an intentional citation removal against the scope; if it was accidental or changes support for a claim, send it back for review. Do not edit the older drafts or refresh an old pin to clear a mismatch.
3. **Re-run mechanics on the resolved bytes.** Use a clean build directory, retain inputs and build evidence separately from the checkpoint, and check the final-pass diagnostics against the current manifest, requirements, and PDF. The recorded-build checker checks bindings and diagnostics; a zero compiler exit does not clear an unresolved reference. If the resolution still has a broken reference, record it and withhold. Repair in a new candidate and obtain a new resolution review before replaying.
4. **Verify the final usage only.** After mechanics pass, derive a citation usage manifest from the current candidate's final-pass AUX or a reviewed usage extraction. Pin the extraction and the bibliography receipt. Confirm all actually used keys match exactly; earlier usage and bibliography-only entries are not the final verification set. The fixture verifies `Keep` and `Add`; `Drop` is reported as unused, not verified. Record what was checked and return the fixed candidate for owner review, not release.

### Run the local synthetic tests

From a source checkout, set `AIO_TEST_PDFLATEX` to a trusted installed MiKTeX `pdflatex` executable's absolute local path and `AIO_TEST_PDFTOPPM` to a trusted installed Poppler `pdftoppm` executable's absolute local path. Optionally set `AIO_TEST_RENDER_SCRATCH` to an existing absolute local scratch directory. Run:

```text
node --test test/research-submission-packaging/restyle-citation-and-head-conflict.test.mjs test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
```

- **Restyle and conflict:** the first test file exercises an in-memory head gate and builds only its fixed synthetic TeX, with MiKTeX's installer and shell escape disabled. It archives the base, both heads, the resolved-but-broken draft, and the repaired candidate separately. It records the mechanical failure after the first resolution, then uses new final-pass evidence and the bibliography key preflight on the repaired draft. Without `AIO_TEST_PDFLATEX`, only the head-gate test runs.
- **Independent scope and render check:** the existing [two-round render review](references-2.md#two-round-render-review) verifies distinct log and PDF digests, blocks a proposed scientific edit during a formatting-only review, and attaches the measured table clipping only to the affected build ID and PDF digest. Its render proof needs both executables. It does not rely on the restyle test's results.

This proof does not merge real histories, run arbitrary TeX, verify source metadata or claim support, or check browser behavior, general PDF layout, accessibility, or venue compliance. For an actual manuscript, review those requirements and the authorization for the exact handoff separately.
