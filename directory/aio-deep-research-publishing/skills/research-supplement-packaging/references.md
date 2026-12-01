# research-supplement-packaging references

Worked examples and method guides for the research-supplement-packaging skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="derivative-output-provenance-review"></a>

## Review held supplement derivatives

Run the shared replay from the checkout:

```text
node --test test/research-supplement-packaging/scripts/check-derivative-output-provenance-review.test.mjs
```

The checker uses bounded, fictional fixtures. It does not stage a real package, open a native viewer, run a workbook engine, or publish. A clean receipt is not an approval.

### Pins, scope, and output fidelity

- **Image derivative:** Reserve output basenames before accepting replacements, including case-only collisions. The replay converts two differently sized RGBA PAM rasters into separate RGB PPM buffers. Record both SHA-256 digests, the before/after dimensions, and the dropped alpha channel. The source is never edited. This is a fixture conversion, not a general image converter or filesystem writer.
- **Accessibility inventory:** Compare relative paths and exact content pins. Route only new or changed, in-scope formats. Take temporary and scratch paths out of scope before routing by format, and distinguish unchanged from excluded or absent entries. This replay compares two supplied snapshots; the [native scoped revision replay](#native-scoped-revision-replay) discovers files first. Neither establishes accessibility.
- **Rendered findings:** Compare the pinned PDF's text operators against the ledger's expected rows. Keep zero and `Missing` separate. The receipt retains each finding's ID, expected section and page span; dropping a page leaves the note incomplete even though the resulting PDF is nonempty. A separate nonempty PDF contains only `Results`; its parsed text operators have no `Methods` rows. Reviewing it against the full ledger reports `missing-section` for `F-2` in `Methods` and assigns no page span to `F-2`. Reuse the checkout's bounded PDF writer and reader; no visual renderer is observed.
- **Workbook:** Fill an input in a separate SpreadsheetML copy, leaving the unrelated sheet and exact formula untouched. Reuse the toy workbook auditor to compare the cache to the independently computed value for its narrow supported grammar. Report `stale-cache` and leave actual recalculation `unverified`.

#### Native scoped revision replay

For criterion `b7a709d1d6cf`, build snapshots by discovering files under the synthetic submission scope and hashing eligible regular files. Record why each path is excluded. Do not descend into out-of-scope or temporary directories, and do not open excluded files for hashing. In the first comparison, only the changed Word file is routed; in the second, only the new workbook is routed. The receipts retain reasons for unchanged files, temporary entries, outside paths, and unsupported formats.

This local filesystem case uses the [native replay command and scratch opt-in](#native-format-metadata-replay) but does not require `pdftotext`. It checks routing, not document accessibility or approval.

### Draft and media checks

- **Dissemination:** Pin the held draft and exact source passages, including locators for population, interval, claim strength, and the key limitation as applicable. Compare each approved fixture sentence to the actual draft line; mark additional unmatched lines open. Keep the poster or plain-language post held, even when the configured comparisons match. Passage bindings are supplied by the fixture, not inferred evidence or scientific support.
- **Proposed recording cut:** Keep the source digest and original intervals. For a half-open cut `[start, end)`, shift wholly subsequent cues by the removed duration; keep preceding cues untouched. A qualifier intersecting the cut is flagged and omitted from the proposed cues pending review; a partially cut sentence is not silently rewritten. The replay uses locally generated silence with a separate transcript plan, not observed recording playback or an audio export.
- **Timed plan:** Check planned millisecond ranges, cue overlaps and caption gaps over narration, and whether a script passage and shot binding exist. Report proposed timestamps with review states. A reported keyboard problem is stored separately from these structural findings; keyboard operation and audio description remain `not-run`. The replay does not include a played clip or a native player observation; synchronization, actual shot fidelity and player behavior remain open.

### Replication and accessibility handoff

- Reuse the submission preflight for the display crosswalk and nonrelocatable paths. Pin a fictional dated checks profile and a README bound to the manifest. Keep documented restricted inputs separate from supplied files or expected results; they do not excuse a missing display, a path escape, or an unperformed clean rerun. The fixture profile is not a venue policy.
- For the toy PDF, preserve the original digest, add catalog language in a separate copy, and check that the cross-reference offsets and structural round trip still agree. The seeded order of drawn content differs from the planned order; this locates a structural concern but does not establish the reading order a human or assistive tool would encounter.
- `reviewFixtureDocument` checks the digest of the supplied bytes before routing by basename suffix. The replay supplies actual RTF document bytes and checks for `unsupported` with `observations: not-run`, the unchanged original digest, and no repair copy. It does not parse unsupported formats.
- PDF header association, XLSX table review, DOCX table headers, and presentation titles are unsupported in this supplied-fixture replay. See the separate [native format metadata replay](#native-format-metadata-replay) for those cases; manual reading-order review remains open. Each accessibility or submission retest fixture applies only to the formats and evidence it actually checks.

<a id="native-tail-supplement-formats"></a>

## Supplement format and revision checks

### Expected assertions

- [Native format metadata replay](#native-format-metadata-replay): prerequisites, format assertions, and open manual checks.
- [Native scoped revision replay](#native-scoped-revision-replay): synthetic file discovery, exclusions, and routing assertions.

<a id="supplement-accessibility-replays"></a>

## Review supplement accessibility before staging

Pin each original and reviewed copy by SHA-256. Keep findings, repair notes, and retest results with the digest of the exact file inspected. Staging checks bytes, not accessibility. Stage only the revision that was reviewed and approved separately.

### Workbook receipt

1. Record generic sheet names, merged headers, and groups whose meaning is conveyed only by fill color. Give sheet and cell addresses. In the example these are `Sheet1` and `Sheet2`, `Sheet2!A1:B1`, and `Sheet2!A2:A3`.
2. Create a new copy; don't save over the source. Add `Group`, `Dawn`, and `Dusk` at `Sheet2!C1:C3`. Compare every original cell by sheet, coordinate, type, and exact value, then rehash the original. The example's numeric values remain `7` and `11`; only the second worksheet package member (`xl/worksheets/sheet2.xml`) changes in the copy.
3. Resolve the internal links against both revisions and record the exact destinations. In the example, `Sheet1!A1 → Sheet2!B2` and `Sheet2!A1 → Sheet1!A1` resolve before and after the change. The broken-target control (`Sheet1!A1 → Sheet2!Z9`) fails; the same-fill control does not report color-only groups.
4. Leave live Excel keyboard and screen-reader checks open (`not-run`): resolving links in the package is a structural retest only. Keep both sheet-name findings and the merged-header finding open on the reviewed copy.

| Fixture | SHA-256 |
| --- | --- |
| `source.xlsx` | `81a7afcfe237050b2c4b717c0c1a044dcc90ec98d948917145b181a9997933e8` |
| `reviewed.xlsx` | `707fc40bae052c765401f36afb606d899860a5cdc0a3533267b24c8639c9e66d` |

### Submission document receipt

| Format | Observed in the example | Still open |
| --- | --- | --- |
| PDF | Catalog object `1 0 R` declares `en-US` but has no structure tree (high severity in this example). | Verify actual reading order and screen-reader use in a trusted viewer. Missing tags alone do not identify the actual reading order. |
| DOCX | `word/document.xml body/p[1]` uses bold for a pseudo-heading (medium). `word/document.xml body/p[3] wp:docPr[@id="1"]` has no alt description for a meaningful image (high). | Verify Word Navigation Pane behavior, screen-reader use, and alt-text quality. |
| Unsupported | Record the digest, mark the format `unsupported`, and mark observations `not-run`. | Assign a reviewer or replace it with a supported format and review the replacement. |

In Word, apply **Home > Styles > Heading 1** to the pseudo-heading. For the meaningful image, use the picture's **Alt Text** pane to describe its purpose; don't mark it decorative. Save a separate reviewed copy and rehash the original. In the example, follow-up XML inspection finds outline level `0` for `Trail counts` and the image's `descr` value `Marker identifying the north trail count station.` The metadata repair neither resolves the PDF finding nor completes any manual checks.

| Fixture | SHA-256 |
| --- | --- |
| `counts.pdf` | `c1faba98231745088d0f6ff125e4ba14e78321aafa833e04779d60071f94d510` |
| `counts.docx` | `60b1204db75e8f3edacfbc4bc7ab55f9e69b2c1cbe8cb8a94df1cc31639c4d0d` |
| `counts.xyz` | `9360f9d5ab53edcf33d36241f5e3da23e7bd3eb19f6a5e50773b3388a7cdc41f` |
| `counts-reviewed.docx` | `7db1d16b300ecf6b736bf042c31e61f58ad23a8701e878815bf3bd0297981fe1` |

### Replay the two receipts

From the repository checkout, set `FRAGMENT_08103_PYTHON` to the absolute path of a trusted, preinstalled Python 3 executable and `FRAGMENT_08103_SCRATCH` to an absolute disposable scratch directory. Run `node --test test/research-supplement-packaging/office-workbook-and-document-accessibility-review.test.mjs`. Without both opt-ins, the test is skipped. It generates small offline XLSX, DOCX, PDF, and unsupported specimens and deletes them afterward. The observer only reads its own specimens, including a fixed classic-xref PDF shape; it does not accept user documents or act as a general Office/PDF accessibility scanner.

#### Native format metadata replay

This separate replay uses the same copy-only review and digest procedure above, but checks different metadata on different specimens. Neither replay substitutes for the other.

From the checkout, set `AIO_OFFICE_SCRATCH` to the absolute path of an existing disposable scratch directory and run `node --test test/research-supplement-packaging/native-tail-supplement-formats.test.mjs`. Without the scratch opt-in, both the metadata and [scoped revision](#native-scoped-revision-replay) checks skip. For the combined PDF/XLSX case, also set `AIO_OFFICE_PDFTOTEXT` to the absolute path of a trusted, preinstalled `pdftotext` executable. Without it, that entire case skips and native PDF evidence stays open.

| Criterion | Fixture check |
| --- | --- |
| `df870ea5d34d` | Locate `PDF.TH.ASSOCIATION` at page 1, table 1, `TH 10 0 R` (MCID 0). Rescan a separate copy with column scope: the copy reports `metadata-present`, while the original still reports `unassociated-header`. Page 1 of both PDFs yields the same extracted tokens. `PDF.READING-ORDER` and `XLSX.TABLE.REVIEW` at `Counts!A1:A2` remain `manual-open`. |
| `f32b5b99b8c1` | Locate `DOCX.TABLE.HEADER` at table 1, row 1 and `PPTX.SLIDE.TITLE` at slide 1. Rescan separate copies with the header-row flag and title placeholder; keep the original findings and pins. DOCX and PPTX reading-order checks remain `manual-open`. The unsupported format reports `FORMAT.UNSUPPORTED` (`manual-open`), not a clean result. |

Each test creates and removes a fresh synthetic directory. The PDF command uses fixed arguments, no shell, a 15-second timeout and a 64 KiB output bound; text extraction does not establish semantic reading order. The stored ZIP and xref writer patterns are adapted from the checkout's `test/native-office-lineage.test.mjs`. The Office checks inspect only bounded, first-party XML parts. No Office app or service, browser, network, install, or real submission is involved. Sight, assistive technology, semantic reading order, and the manual workbook table review remain untested. These fixture criteria do not establish application behavior, standards conformance, or submission approval.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- Review supplement accessibility before staging: [workbook receipt](#workbook-receipt) and [submission document receipt](#submission-document-receipt)
- [Review held supplement derivatives](#derivative-output-provenance-review)
- Supplement format and revision checks: [native format metadata replay](#native-format-metadata-replay) and [native scoped revision replay](#native-scoped-revision-replay)
