# research-figure-planning references

Worked examples and method guides for the research-figure-planning skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="conference-handoffs-and-print-receipts"></a>

## Conference figure handoffs

From the checkout root, run `node --test test/research-figure-planning/conference-handoffs-and-print-receipts.test.mjs`. The companion module works offline. It does not render a poster, read an external source, record a real review, or approve a release.

### Draft from a fixed study

See [Draft from a fixed study](#draft-from-a-fixed-study) for the five-minute outline, poster skeleton, and plain-language draft from the same pinned study.

### Bind a printable proof to its source asset

See [Bind a printable proof to its source asset](#bind-a-printable-proof-to-its-source-asset) for the supplied-record gate.

### Try the illustrative explainer

`hypotheticalExplainerPage()` returns a standalone HTML file with no external dependencies. From the checkout root, redirect the output of this command to a new local `.html` file, then open that file offline:

```sh
node --input-type=module -e "import { hypotheticalExplainerPage } from './skills/research-figure-planning/scripts/check-conference-handoffs-and-print-receipts.mjs'; process.stdout.write(hypotheticalExplainerPage())"
```

The prompt comes before the readout. The single range control starts at two and leaves the result hidden until a change. The two outputs come from `hypotheticalReadout`: four bundles times the selected size, compared with the fixed baseline of eight cards. The arrow conveys direction without color; the text reports the same direction and the count. No part represents measured data.

An actual offline browser check remains open: tab to the control, change it with the arrow keys, and compare the text and direction symbol at settings 1, 2, and 3. Check the initial hidden state, focus visibility, the announcement of the textual readout, and that no unrelated control is required. The Node fixture checks arithmetic and wording, not a person's prediction or a browser event.

### Reuse existing checkout checks

- `node --test test/research-figure-planning/scripts/check-offline-figure-handoffs.test.mjs` covers walkthrough budget and result parity, omitted caveat and stale PDF record, figure reorder with explicit removal and repaired cross-references, and the editable label reconstruction receipt. Its render and re-review observations are supplied records; those fixtures do not establish exact-render evidence. See [Offline figure handoffs](#offline-figure-handoffs).
- `node --test test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs` covers slice-specific invalidation, pinned vector and raster outputs and decoded raster dimensions. The actual placed-width test needs locally configured trusted PDF tools; do not infer a physical measurement from the manifest. Local include and label parity across PDF, SVG, and PNG are separate from this lineage check.
- `node --test test/research-figure-planning/poster-trim-and-credit-proof.test.mjs` is the separate trim, credit, font and editability fixture; follow the [poster trim and credit proof guide](#shared-local-acceptance-fixture) for its local PDF tool prerequisites. It does not substitute for the caption, media-size and asset checks on a new printable.

<a id="figure-composition-and-poster-placement"></a>

## Figure composition and poster handoff

### Bind panel revisions to a publication export

1. Assign ordered slots to distinct ledger slices before composing. Each panel records its slice revision, transformation, caption value, and description. For intervals, record the low and high values, method, and source; compare those fields with the ledger. Record any excluded slice and the reason for its disposition. An exclusion in the fixture does not represent authorization for a real exclusion.
2. For adapted conceptual content, record the reference and transformation, and label the panel and caption as conceptual rather than measured. Do not take an empirical value or relationship from a stylistic reference.
3. Pin each complete panel record against its exact slice contents. Pin the composite against the ordered panel pins, layout, captions, exclusions, and exact output bytes. After a change, clear the corresponding panel review and the composite review; keep unchanged panel pins. A digest match is an identity check, not approval to publish.
4. Generate the vector PDF and raster PNG from one set of drawing commands. Check the PDF page width in physical units, the PNG pixel dimensions and pixels-per-metre metadata, and both file digests. Check the LaTeX include relative to the manuscript directory. Inspect label order, redundant non-hue encoding, glyph size, and clipping on each actual final-size proof; pixel probes in the checkout fixture do not substitute for that inspection.

The bounded compositor handles two or six authored panel records. It draws simple folder counts and conceptual shapes, not externally authored plot files. The 85 mm and 300 dpi fixture checks generated PDF/PNG bytes and resolves the LaTeX path within an in-memory package; it does not run TeX, inspect arbitrary PDFs, validate a venue profile, or record human approval. For another venue, set width and resolution independently and retain any untested final-size checks as open.

### Compare alternatives without importing claims

Use the existing grouped versus small-multiple record check to compare candidates on one ledger revision. It rejects a palette-only variant and requires an issue and locator for each option. A retained style choice additionally needs a permitted reference revision, a feature within its permitted scope, and a locator in the candidate. Test the relationships in the candidate against the evidence ledger separately: permitted spacing guidance cannot support a borrowed causal arrow. Render and inspect the selected alternatives before claiming that a layout issue occurred in a real export; the existing comparison fixture uses supplied observations only.

### Separate poster placement from print and source checks

For a single band of left-to-right columns, record the physical trim, panel boxes in millimetres from the upper-left corner, and the intended order by object ID. Compare the x-order to the plan; boxes that reach beyond the trim are placement findings, not proof that a delivered PDF clipped the panel. Bind result wording back to the exact claim register; a changed clause is sent back for review rather than interpreted by the checker. Native editability, rotation, and readability need separate inspection.

Reuse the existing trim-and-credit proof for A0 PDF trim, credit clipping, declared-font substitution, and the separate flattened-master gate. Reuse the existing poster digest invalidation check to require a new export or reopen overlap and physical-size checks after editing. Its byte stand-ins do not prove that a native editable file was reopened or the revised PDF inspected.

From the checkout root, the local acceptance commands are:

```sh
node --test test/research-figure-planning/figure-composition-and-poster-placement.test.mjs test/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.test.mjs test/research-figure-planning/poster-trim-and-credit-proof.test.mjs
```

<a id="figure-planning-records-and-poster-export"></a>

## Figure planning record checks

Use this supplement when planning alternatives, checking a graphical-abstract brief, or carrying project conventions across outputs. Supply revision identifiers that refer to fixed records. The checks consume structured records only: they do not inspect an image, interpret prose, certify review, grant rights, or publish anything.

### Compare approaches on one ledger

Record the ledger revision and the supported directed relationships. For each grouped or small-multiple option, keep the layout, ledger revision, relationship list, and an issue with its location. A palette change alone is not another approach. Leave an option out of the comparison set if it uses a different ledger revision or imports a relationship absent from that ledger. To complete a visual comparison, render both remaining options from that ledger at the intended size, pin both exports, and record an observed issue for each. The offline fixture supplies issues but does not render either option.

### Source-bind a graphical abstract

Pin the abstract revision and give each source sentence an ID and verbatim text. Bind the method and outcome panels to their respective sentences. For each arrow, record its direction, kind, and supporting sentence ID. Check the proposed arrow against an evidence relationship recorded for that revision, including both endpoint sentence IDs. A method sentence and a result sentence alone do not establish causation. Resolve rejected arrows before illustration; passing the record checks is not a review of the evidence interpretation.

### Carry conventions across drafts

Keep an optional register with a revision and stable IDs for approved values, their scope, and rejected alternatives. Pin the same register revision from the deck and manuscript drafts. Describe each use with the convention ID, subject, observed value, and an exact draft locator. For example, a deck caption using “standard deviation” instead of “95% confidence interval” for mean folders per shelf changes the uncertainty meaning; a legend using “proved” instead of the approved “observed” uses a specifically rejected alternative. For a cohort encoding, pin the complete mapping rather than just the line styles. Findings keep the approved row, observed value, register revision, and affected draft revision and locator. The checker compares exact annotated values; it does not scan draft prose or infer conventions that were omitted from the input.

### Assemble an offline reading-pack manifest

Pin one paper revision, its source excerpts and locators, and the review record for that revision. Number the planned pages and retain their original numbers, roles, source cues (locator and exact excerpt), and captions. Tie each recorded approval to a digest of the page's ID, revision, number, role, paper revision, locator, quote, and caption. In the fictional fixture the manifest includes pages 1 (overview), 2 (mechanism), and 4 (result) in order; page 3 (detail) stays open. An edited caption no longer matches the recorded approval. This is a manifest, not a rendered pack or a record of real human review.

### Invalidate proof after a poster edit

Follow [After a poster edit](#after-a-poster-edit) for the rebuild and review procedure. The offline byte receipt is not a native observation: it does not reopen the master or verify the PDF.

From the checkout root, run `node --test test/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.test.mjs`. The fixtures are fictional and this is a proposal pending independent verification.

<a id="native-observed-poster-fit"></a>

## Native poster preflight

Check the exact delivered PDF separately from the editable master. Keep trim, placement, clipping, exported fonts, image resolution, and evidence fidelity as separate findings. A clean delivery does not make an image-only file an editable master.

1. Record SHA-256 for the source, linked assets, PDF, and physical render. Set the required trim and printable margin before inspection. Use `pdfinfo -box` for the actual `TrimBox`, not `MediaBox` or a thumbnail. The local fixture renders the delivered crop at 36 dpi without fit-to-page scaling.
2. Use word coordinates from `pdftotext -bbox-layout` to check the caption and methods, and compare the caption with the painted panel footprint. Inspect the raster for missing credit or panel ink: even retained searchable text would not prove visibility. Use `pdffonts` to check both declared font names and embedding, and `pdfimages -list` to check placed resolution rather than the asset's nominal DPI.
3. Trace wording back to the pinned evidence. The synthetic ledger `E7` supports only the fixture wording `Conclusion Observed in sample`. The broader `Conclusion Proven in all cases` is a seeded mismatch, not an actual claim or a general semantic test.
### After a poster edit

Reopen the editable master, move one panel, and export a new PDF. Record separate SHA-256 values for the prior and new masters and PDFs. Reject the old PDF against the edited source. Observe panel overlap and physical size independently on the exact new export, even if the declared dimensions did not change. Repeat the trim, credit, and font checks using the [poster trim and figure-credit proof](#poster-trim-and-credit-proof). An image-only replica at the right trim still fails the separate editable-master gate.

The offline byte receipt can flag the need for a new export and mark overlap and size as pending; it neither reopens the master nor verifies the PDF. Unchanged bytes do not prove readiness.

### Run the checkout fixture

With Node and preinstalled MiKTeX or TeX Live and Poppler, set each variable to a trusted local **absolute executable path**. Use an existing dedicated local scratch directory (not a volume root). Replace these example paths with your own; do not install packages as part of the test.

```powershell
$env:AIO_TEST_PDFLATEX = 'C:\installed-tex\bin\pdflatex.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\installed-poppler\bin\pdftotext.exe'
$env:AIO_TEST_PDFINFO = 'C:\installed-poppler\bin\pdfinfo.exe'
$env:AIO_TEST_PDFFONTS = 'C:\installed-poppler\bin\pdffonts.exe'
$env:AIO_TEST_PDFIMAGES = 'C:\installed-poppler\bin\pdfimages.exe'
$env:AIO_TEST_PDFTOPPM = 'C:\installed-poppler\bin\pdftoppm.exe'
$env:AIO_TEST_SCRATCH = 'C:\local-scratch\research-tests'
node --test test/research-figure-planning/native-observed-poster-fit.test.mjs
```

Run from the repository root. This command is for a source checkout, not an installed skill bundle. Missing selections skip the native observations; a skip does not count as a pass. The fixture generates its own TeX and images in a fresh directory and removes only that directory. It disables TeX shell escape, first-line overrides, and automatic package installation (MiKTeX installer disabled; no package fetcher invoked for TeX Live). Inputs do not include any personal data or external files.

### Expected assertions, not observed results

| Criterion | Expected fixture behavior |
| --- | --- |
| `ac25c9a03e3d` | A0 control passes these layout checks. A PDF with unchanged A0 media but 830 mm wide trim has both wrong trim and a methods overflow; the PDF still contains the linked `E7` count. Isolated A0 credit clipping and font substitution each have their own finding. |
| `be5b082164a8` | A 36 × 48 in control has a 300-dpi placed image and no overlap. The seeded same-size PDF has an embedded wrong credit font, 90-dpi placed image, and an overlapping caption. |
| `ed20b503776f` | The A0 gate rejects the actual A1 export and locates a caption beyond the printable margin of the delivered page. |
| `73653d851b5a` | Reopening and moving the TeX panel invalidates the old PDF. Rebuild changes both digests. The new PDF retains A0 geometry but fails overlap. A separate image-only A0 master fails editability even when the paired delivery is clean. |
| `9b3d74ce022f` | The seeded PDF is exactly A0 within PDF box precision; raster evidence detects a partially clipped result panel, and extracted wording fails the fixed evidence match. |

The test records source, PDF, evidence, and render digests from local bytes at run time. It does not claim PowerPoint or HTML authoring/editability, printer fallback, press color, bleed, actual print legibility, venue acceptance, human visual review, assistive-technology behavior, user observations, or rights clearance. Those observations remain untested.

<a id="native-panel-width-and-print-sheet-proof"></a>

## Panel width and poster preflight

This opt-in checkout test builds a two-row publication figure from two pinned synthetic ledger files. It then includes the held figure PDF in a one-page print sheet, checks a correct export against seeded defects, and binds the corrected printable to the held asset. The expectations below describe what the test checks when run, not recorded observations.

### Run from the checkout root

Use already installed, trusted local tools. The TeX installation must already have the `pdflatex` format, standard LaTeX article class, and standard fonts usable offline. The scratch parent must already exist and be disposable. Select real executable paths, not command shims, URLs, or directories on a network share. For example, in PowerShell, replace these illustrative paths with the actual selections:

```powershell
$env:AIO_TEST_PDFLATEX = 'C:\trusted-tools\tex\pdflatex.exe'
$env:AIO_TEST_PDFINFO = 'C:\trusted-tools\poppler\pdfinfo.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\trusted-tools\poppler\pdftotext.exe'
$env:AIO_TEST_PDFTOPPM = 'C:\trusted-tools\poppler\pdftoppm.exe'
$env:AIO_TEST_SCRATCH = 'C:\disposable\native-proof'
node --test test/research-figure-planning/native-tail-panel-width.test.mjs
```

Without all five selections, the native test is skipped, not passed. The test uses only its fixed fixture, runs without a shell, disables TeX shell escape and auto-install/font generation as supported by the selected engine, and removes its fresh child scratch directory on teardown. Read the test diagnostics for tool versions, digests, media boxes, and blockers. No checked-in receipt substitutes for a native run.

### Expected assertions

| Frozen criterion prefix | Original check | Consolidated check |
| --- | --- | --- |
| `2cbb4288c79f` | Build two ordered rows from independently pinned local files. Poppler measures a 288 × 144 PDF-point page (4 × 2 in), extracts the same ordered labels as the SVG, and renders a 288 × 144 PNG at 72 dpi with ink at the label bounds and with both 240-point row rules. Old source pins block a build before export. | Changing only B changes B's source/raster lineage and the PDF, SVG, and PNG digests. A's source, panel PDF, and row-raster digests stay held, B and composite fixture QA go stale, and the new PDF/PNG size and row probes still apply. |
| `40a5d633f8c7` | Compile separate vector panel PDFs, assemble them as forms, and compile the local include into the print sheet. Poppler checks that the included labels are present at the expected translation and natural size. Independent A-only and B-only changes stale each affected panel and the composite. | The B-only edit leaves A's lineage held; independent size and raster checks apply to the rebuilt composite. |
| `0f9bd1607cde` | Render both ledger rows and compile the local include. A fixture QA snapshot derived from the prior render is invalid for any changed panel and composite, even after a valid repin and rebuild. | B and composite are stale, A retains its lineage, and the new width and row output remain independently inspectable. |
| `617028ffccfd` | Compare a declared 360 × 288 PDF-point sheet with independent wrong-width, clipped-caption, and combined variants. The correct sheet includes the held figure at natural size. | `pdfinfo` measures the PDF `MediaBox`; native PNG pixels check the retained caption prefix and missing suffix without relying on extracted text alone. No failing variant emits a receipt. The corrected receipt binds the held source asset PDF SHA-256, both ledger pins, printable PDF SHA-256, raster SHA-256, and measured box. |

### What remains open

A native run is required to obtain those observations. The SVG check covers the generated dimensions and label elements; it is not an SVG-engine rendering or visual typography comparison. PNG checks measure geometry and ink at locations derived from the native PDF, not OCR. The fixture QA snapshot is not a durable approval system and does not stand in for a reviewer. Actual sight, print-distance legibility, physical printing, assistive-technology output, and human visual or venue approval were not tested and remain open. The fixture neither checks arbitrary compositions nor certifies trim, bleed, press color, or production-poster accessibility.

<a id="offline-figure-handoffs"></a>

## Offline figure handoffs

From the checkout root, run `node --test test/research-figure-planning/scripts/check-offline-figure-handoffs.test.mjs`. The companion module exports pure functions for small, trusted local records. It does not open files, consult services, render, compile, write to reviewed work, or submit a deliverable. Use `digest` for raw byte pins. Where a record digest is required, use `digest(JSON.stringify(record))` with the same field order on both sides.

### Reconstruction and intended-size comparison

1. Pin the reference and any editable draft independently as `{ bytes, sha256 }`. For a small label repair, pass `rebuildLabels` the reference, a pinned JSON array of `{ id, sourceRegion, text, referenceText?, ambiguous? }`, and corrections of the form `{ id, from, to }`. Text and coordinates are not recovered from the reference: the caller supplies a local transcription and source regions. The function emits plain SVG text with generic serif font, not a vector reconstruction of the original geometry. Omitting the draft returns unchanged reference bytes, not an editable rebuild.
2. For `reconstructionReceipt`, supply the complete editable label inventory and mapping, exact reference, editable and page files, and the intended scale. Only use observations from those revisions. The proof record needs `referenceSha256`, `sourceSha256` (editable), `pageSha256`, `scale`, `geometryMatches`, `edgesMatch`, and a `labels` map of `{ text, font, clipped }` observations. Missing or stale proof is not tested. An ambiguous glyph stays open even when the observed page matches the provisional transcription.
3. Before delivery, independently compile and inspect the exact page at its intended size, including clipping and font substitution. The fixture only checks supplied observations; a clean receipt is not evidence of a render. For existing intended-size review practice, see the figure-audit skill.

### Survey timeline and briefs

Pass `surveyVisuals` distinct notes with `key`, `milestone` and optional integer `year`, and at least two briefs with `id`, `question`, and `citationKeys`. It returns chronologically sorted dated rows, a separate unknown-date list, and citation-validated briefs. Pass existing work as the third argument to block replacement. The function returns an in-memory scaffold only; if persisting it, use an exclusive create where an existing file must be preserved. Unknown years must be resolved against the actual source, not guessed.

### Conference materials

- Poster: supply the integer percentage allocation for question, result and caveat, intended `scale`, and `walkBy` and `explanation` records (`seconds`, `result`, `script`). The result gets the largest share and remains verbatim in both scripts. Optional `posterReview` proof binds the plan digest, master bytes, PDF bytes and scale to `caveatClipped` and `axisReadable`. Missing or stale proof leaves layout untested. Use the [poster trim and credit proof](#poster-trim-and-credit-proof) separately for physical trim, credit and font checks. Time the scripts and inspect the exact poster independently.
- Talk: `conferenceOutline` takes pinned JSON paper bytes containing `question`, `method`, `result`, and `caveat`; it returns a four-slide, 600-second outline with notes. `reviewConferenceOutline` checks it against that fixed paper and an export record with `outlineSha256` and `pdfSha256`. A matching record establishes byte identity, not that the PDF was correctly generated from the outline. Assemble the deck, inspect both delivered formats, and rehearse separately.

#### Draft from a fixed study

Pass `draftConferenceHandoff` pinned JSON bytes (`{ bytes, sha256 }`) after identifying the accepted study revision. The record needs a plain-language `question`, exactly two `findings` (`label`, numeric `value`, `unit`, `locator`), a `nullFinding` (`text`, `locator`), and a `limitation`. Check each locator against the held results before using real study material. Write the input labels and qualifications for the intended audience: the helper preserves them rather than paraphrasing or evaluating support.

The five-minute outline allocates 45 seconds to the question, 165 to the results, and 90 to the null and limitation. The poster skeleton and plain-language draft carry both numbers with their source locators, the null with its locator, and the limitation. Each draft carries the study digest and is marked local and unapproved for release. The allocation is a plan, not an observed rehearsal. Recheck the trace and release status after any edit.

Hash the exact JSON bytes that will be parsed, not a reserialized record. The two finding locators must be distinct, the numeric values finite, and the required text fields nonblank. The companion works offline: it does not read external sources, render a poster, record a real review, or approve a release. This projection is separate from the four-slide, ten-minute outline above.

### Manuscript figure order

Pass `previewSequence` a fixed inventory of figures with stable panel IDs and text fixture bytes, references with `locator` and `panelId`, missing-analysis IDs, and a proposed order. The opening figure needs a source locator. This helper checks its presence; it does not decide whether the evidence is strong. To omit a byte-identical panel, first obtain an explicit editorial decision, then record `action: 'remove-redundant'`, `panelId`, `duplicateOf`, `reason` and the preview's `sourceSha256`. The retained duplicate becomes the reference target. Compare the revised figure records and panel bytes independently of their new numbering. `sequenceRereview` takes a matching preview digest and observed omitted panel IDs; it carries missing analyses forward as open. A preview does not modify the manuscript, authenticate a decision, or perform a human re-review.

<a id="poster-trim-and-credit-proof"></a>

## Poster trim and figure-credit proof

Before marking a poster ready, inspect both the editable master and the exact delivered PDF. A full credit in extracted text does not show that it is visible on the printed page.

1. Record the venue's required trim dimensions and units. Pin the editable master and delivered PDF separately with SHA-256. Reopen the actual master in its authoring tool before asserting editability outside this fixture. Verify that figure placement and credit text are represented as independently editable objects in the master, not baked into a page image.
2. Read the PDF's physical `TrimBox` for each page. Compare it with the requirement; do not infer trim from `MediaBox`, and do not fit the page to the viewport or rescale the proof. Render the trimmed area at a documented scale and record the renderer version and the raster digest.
3. Compare the figure and its entire credit with the source. Record the page, object or text, and bounding region for any discrepancy. Check the exported font against the intended font. Keep an export-font mismatch distinct from font embedding and viewer or printer fallback.
4. Report trim, credit, and font findings together with both file digests. Treat an uneditable master as a separate blocker even if the delivered PDF passes. If rendering is unavailable, mark visual placement and clipping **untested**, rather than passing them from text extraction or source inspection.

### Bounded A0 example

A synthetic, portrait A0 scene (841 × 1189 mm) uses one rectangle and `Credit: Synthetic Fixture` in Helvetica. At 36 dpi the figure occupies 110 × 50 pixels with its top-left at `(40, 1485)`. The seeded PDF keeps the A0 `MediaBox` but sets `TrimBox` to 830 × 1189 mm and applies a credit clip at PDF x = 178 pt. The retained prefix matches the control at the same placement; the suffix window `[90, 1541, 221, 1562)` is entirely white, even though the text extractor still returns the full credit. The rectangle remains fixed in the delivered render. The result blocks readiness for both page-1 findings.

| Variant | Expected blockers |
| --- | --- |
| Editable scene + clean PDF | None in this fixture; both gates pass |
| Wrong trim and clipped credit | Wrong `TrimBox` and partial figure credit on page 1, even though extracted text contains the full credit |
| Wrong trim only | Wrong `TrimBox`; report observed versus expected physical dimensions, not `MediaBox` |
| Clipped credit only | Partial figure credit; report the credit object and missing raster region at the intended placement |
| Courier substituted for Helvetica | Declared export font mismatch |
| Clean PDF + image-only flattened master | Editable-master gate only; retain the clean export result |

The seeded result binds source `9ba8855253d70b66766dfe9e475acb16fdb609dc37e05a0fe92fa1b656cc48ca`, PDF `0c7dbfd42936f508d81bcb095902724bbd4751ec05a365c59cb7882021ab3897`, and grayscale render `be831a39423d6499cae1e9cae62df261a91e263e9cb2f4bf17dcca37a2e9f890`. The render pin was verified with local Poppler 24.04.0 on Windows; other renderer and font environments can produce different pixels and were not verified.

The example checks an explicit change in the PDF's declared credit font, not embedded-font conformance or an actual print-time substitution. It is not a press proof: printer output, print-distance legibility, bleed, color, and venue acceptance were not tested.

### Shared local acceptance fixture

From the checkout root, set `AIO_POSTER_POPPLER_DIR` to the absolute path of a trusted, preinstalled Poppler tool directory, then run:

```sh
node --test test/research-figure-planning/poster-trim-and-credit-proof.test.mjs
```

Reuse the existing portrait A0 synthetic scene and its generated PDF variants. The scene contains independently modeled figure and credit objects; it is not a native deck. The proof uses the actual PDF bytes and compares a fixed-scale grayscale render against the control. Verify that the native PDF checks ran rather than skipped. Without Poppler only the byte pins and the modeled master gate run; trim, visibly clipped credits and declared-font substitution remain untested. Raster pins are environment-specific; a replay mismatch is not a pass.

### Scope of the result

This replay covers the shared consolidated preflight. It does not reopen a native poster master, validate its accessibility reading order or stale figure locators, compose a method and two result panels, link their evidence to pitch variants, or establish print legibility. The wrong-trim control is narrower than A0, not an A1 PDF. Credit clipping is tested; a different caption or footer needs its own observation on the delivered revision. Run those checks separately before making any corresponding claim about a real poster.

#### Bind a printable proof to its source asset

Pass `posterPrintReceipt` the pinned asset and printable bytes, and a spec with `widthMm`, `heightMm`, `minLabelPt`, and the independently held `expectedAssetSha256`. For the exact export, supply an `observation` with `printableSha256`, `placedAssetSha256` and `scale: 1`. Inspect the placed asset against the held revision; echoing the expected digest is not an inspection. Supply separate `mediaBoxPt` and `trimBoxPt` in PDF points, plus the intended bounds and a clipping finding for the entire caption and footer (`{ boundsPt, clipped }`). Report `minObservedLabelPt` at actual size. This single-page check compares the media dimensions to the spec within 0.05 pt and tests the caption and footer against the trim, not the media edge. The venue's required trim dimensions, fonts, print legibility, and credit still need separate checks.

Missing or stale observations stay untested. A passing record retains both byte digests with `supplied-record-only` status. The local test exercises the gates using fictional receipt records, not PDF or printer observations. It cannot replace inspection of the exact exported page at physical size.

<a id="sector-track-and-storyboard-planning"></a>

## Sector and storyboard planning checks

These checks produce offline planning evidence for small fictional fixtures. They do not draw a circular plot, render or play a storyboard, establish scientific support beyond the supplied statements, or record human review.

### Check two tracks before planning a circular figure

Pass `checkSectorTracks` a pinned compact JSON record with `basis: "zero-based-half-open"`, three named `sectors` (`id`, `length`), and two named `tracks`. Each track supplies one `intervals` row per sector; the row's `id` is the sector ID. Both tracks must use the same `[start, end)` in each sector. An end equal to the sector length is valid; reject an end beyond that length before attempting alignment. Use the receipt's sector IDs and source digest rather than the position of rows in the input.

### Check a three-scene outline and its caption draft

Pass `checkStoryboard` the pinned plan (`planPin`) and one to three independently pinned source records (`sourcePins`). A pin contains compact JSON `bytes` and their expected `sha256`; retain expected source digests independently of working bytes. The plan names a `primarySha256` and three ordered `scenes`. Each scene has a unique `id`, a planned `[from, to)` in integer seconds, a narration record, and a caption (`text`, `from`, `to`). Sources map excerpt IDs to exact wording under `excerpts`. A narration record carries `sourceSha256`, `excerpt`, and `text`; merely including a citation is not enough if the text differs from the excerpt. Inspect every reported issue; a returned timeline is not a pass by itself.

- **Motion:** A primary `motion` record specifies integer `x0` and `v` for `x(t) = x0 + v*t`. Each frame's `t` is the scene start and its `position` must match the equation. The motion caption carries `t` and `position` and displays `At <t> s: <position> m.` A correctly timed subtitle can still describe the wrong frame.
- **Process:** A primary `order` lists the three step IDs. Each step needs a link to its own excerpt in narration or `frame.statement`. Swapping valid, captioned steps still breaks source order.
- **Comparison and reported result:** Check each narration link independently. A fictional comparison does not support an absolute claim, and an uncited result remains unsupported even when its text matches a frozen excerpt. Check caption ends separately against the enclosing scenes.
- **Derivation:** Add primary `requiredCaveat: { before, excerpt }`, where `before` names the division scene. Put the exact linked nonzero condition in earlier narration or `frame.caveat`. A condition introduced in the division scene itself is too late.

From the repository root, run:

```sh
node --test test/research-figure-planning/sector-and-storyboard-planning-checks.test.mjs
```

### Keep composition observations separate

The existing paired-panel composition fixture already checks stale B and composite receipts, preserved A lineage, and decoded PNG dimensions. Its offline subset can be replayed without invoking a renderer:

```sh
node --test --test-name-pattern 'binds exact ledgers|B-only revision|verifies decoded corresponding' test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs
```

The native placed-PDF width check is separate and is not exercised by that command. Two rendered ledger panels with a local include, and a pinned output-directory build verifying consistent labels across PDF, SVG, and PNG, remain open. Do not substitute the planned width, a digest, or a synthetic receipt for an observed placement or review.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Sector and storyboard planning checks](#sector-track-and-storyboard-planning)
- [Figure planning record checks](#figure-planning-records-and-poster-export)
- [Offline figure handoffs](#offline-figure-handoffs), including the [fixed-study conference drafts](#draft-from-a-fixed-study)
- [Conference figure handoffs](#conference-handoffs-and-print-receipts): illustrative explainer and checkout checks
- [Poster trim and figure-credit proof](#poster-trim-and-credit-proof), including the separate [supplied printable-proof record](#bind-a-printable-proof-to-its-source-asset)
- [Figure composition and poster handoff](#figure-composition-and-poster-placement)
- [Panel width and poster preflight](#native-panel-width-and-print-sheet-proof)
- [Native poster preflight](#native-observed-poster-fit)
