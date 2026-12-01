# research-evidence-extraction references

Worked examples and method guides for the research-evidence-extraction skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="permitted-corpus-exact-lookup"></a>

## Permitted corpus exact lookup

Run this offline fixture from the `research-evidence-extraction` skill directory with Node.js 22 or later:

```sh
node scripts/check-permitted-corpus-exact-lookup.mjs
```

The script builds two in-memory revisions of the same fictional corpus and prints a JSON receipt for each, followed by a comparison. It accepts no input files. Only two documents contribute text: `LANTERN-MAP` page 2 and `LANTERN-NOTES` under the `Route` heading. SHA-256 pins cover the exact UTF-8 passage text, with no normalization or added newline. If a pinned passage changes unexpectedly, the replay stops without issuing a receipt.

`LANTERN-RESTRICTED` appears only as an excluded identifier: the fixture has no payload for it and skips it before requesting text. A separate simulated extraction of `LANTERN-MAP` page 3 fails. The receipt keeps the failed locator separate from the successful page, the permission exclusion, and the ranked hits. A miss cannot rule out a hit on the failed page.

The query `paper lanterns` uses case-sensitive literal matching. Rank passages by the number of non-overlapping matches, breaking ties by document ID. Each hit records its exact passage, locator, text digest, and zero-based UTF-16 match starts.

| Index | Rank 1 | Rank 2 |
| --- | --- | --- |
| Baseline | `LANTERN-MAP`, page 2 (2 matches) | `LANTERN-NOTES`, `Route` (1 match) |
| Changed | `LANTERN-NOTES`, `Route` (3 matches) | `LANTERN-MAP`, page 2 (2 matches) |

Only the pinned `Route` passage changes. The index revision hashes the ranking method and ordered indexed IDs, locators, and text digests. The revised index has valid ranks of its own, but the receipt marks the old rank comparison `stale` with reason `index-revision-changed`. The rank reversal is not a change in relevance on a fixed index.

This replay does not parse files, authorize access to real sources, assess coverage, or establish that a hit supports a claim.

### Scoped passage and citation checks

Check the caller's trusted collection allowlist before inspecting item metadata or requesting any payload. For a saved catalog/index binding, require the current source and page revisions, then verify the exact passage digest before searching. Keep `unindexed`, `stale`, `unavailable` and `searched` distinct. This replay returns the first case-sensitive literal match per passage with UTF-16 offsets; it is not the ranked match-count fixture above. Same-title external metadata does not replace an indexed record.

For opposing notes, retain both exact quotes, their versioned locators and pins. Compare the answer against the **typed reading attached to its exact citation**, not against the rank or an agreeing but uncited note. A reversed citation stays reversed. The typed reading is supplied by the caller; this check does not infer a reading, decide entailment, authorize acquisition or transfer, or establish corpus completeness.

<a id="progressive-held-paper-reading"></a>

## Read one held paper at the depth the question needs

Use this replay after identifying a paper version and retaining authorized local records for it. Keep metadata, the heading index, and exact passages separate; an identity question should not load the index or the text. The replay does not search, download, parse a full paper, or infer that a passage supports a claim.

### Prepare the held records

Record the paper ID and version first. Pin the exact bytes of its metadata and heading index separately with SHA-256. Verify each heading and passage locator against that version before recording it. Do not silently rebuild pins from replacement copies during replay.

| Record | UTF-8 contents | Pin |
| --- | --- | --- |
| `metadata` | JSON object: `schemaVersion: 1`, `paperId`, `version`, `title` | `paper.metadataSha256` |
| `heading-index` | JSON object: `schemaVersion: 1`, `paperId`, `version`, `sections` | `paper.headingsSha256` |
| `exact-passage` | Exact text of one retained passage, including whitespace | `passageSha256` in that section's index entry |

Each `sections` entry has a unique `sectionId`, a verbatim `heading`, a one-based physical `page` number, a one-based `paragraph` number within that heading on that page, and `passageSha256`. The index describes the held selections; it is not a claim of complete paper coverage. The replay checks the pins and the recorded paper/version binding, not whether somebody transcribed the original page correctly. Use at most 16 sections, with limits of 4 KiB of metadata, 16 KiB of heading index, and 4,000 bytes per passage.

### Run two questions against the same pin

Import [`readHeldPaper`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-extraction/scripts/check-progressive-held-paper-reading.mjs) into local Node code. Supply a synchronous `read({ paperId, version, level, sectionId })` that returns a `Uint8Array` (or `Buffer`) for that exact record, or `null` if unavailable. Only passage routes have a `sectionId`. Read lazily, enforce size limits when obtaining the bytes, and never configure this reader to search for another copy. A digest mismatch or invalid record is an error, not an unknown result.

```js
const identity = readHeldPaper({ paper, read, question: {
  id: 'q1', kind: 'identity', query: 'What is the title of this held version?',
} });
const evidence = readHeldPaper({ paper, read, question: {
  id: 'q2', kind: 'passages', query: 'What did Methods report and what can we verify about Limitations?',
  sectionIds: ['methods', 'limitations'],
} });
```

For a synthetic copy of *Synthetic Tile Count* pinned to `v2`, the first receipt stops at `metadata` with `identity-confirmed`. The second reads `metadata` → `heading-index` → `exact-passage` for `methods`. It records `2. Methods`, physical page 3, paragraph 2, and the exact text `We counted 12 blue tiles on the second pass.` followed by a newline. The located passage is `not-reviewed` for claim support.

If `limitations` is not in the held `v2` index, record `unknown` (`section-not-in-held-index`) and stop with `requested-evidence-unresolved`. This does not establish that the full paper has no such section. A held `v1` containing Limitations is not a substitute. If `v2` lists a heading but its passage is unavailable, keep the `v2` locator and record `held-passage-unavailable`, without inventing an excerpt. Retain each question's ordered trace alongside its receipt so a reviewer can see why reading stopped.

For a supplied answer to multiple subquestions, keep an exact selected quote, locator, and inspected scope for each independently. A copied answer still requires a relevance decision; leave an unsupported subquestion unknown in that scope rather than inventing a locator or treating it as absent.

### Two-audience evidence briefs

Use one held paper and independently pinned ordered page handoff in both views. Bind the handoff to the original digest and `pageCount`; each row has a physical `page`, `status`, `text`, `textSha256`, and one-based `headingLines`. Keep duplicate headings at their own page/line anchors. A `no-text-extracted` slot has empty held text and no heading locators; both views warn that it was unreadable. Keep `quote` and `experiment-limit` as exact lines, and `inference` and `question` as supplied annotations with `{ page, line }` or an unresolved marker. Only the deeper view adds supplied context. If supplied, the implementation excerpt has its own pinned bytes, caller-declared path and revision, `firstLine`, and `count`; both views retain that anchor or show `not available`. Neither view checks the native page tree, runs the code, or validates an inference.

### Chapter locators

Keep author assertions at their exact section locators. `text: null` leaves a section unresolved; a declared conflict pair is an analyst-inference edge, not a settled conflict. Separately, for a held edition declare inclusive printed-page windows, list held and unavailable pages in each chapter, and cite only located text. A chapter takeaway based on held excerpts does not cover an uncovered printed page. Use the [literal claim chart](references.md#literal-claim-chart) for claim lines, not as a chapter locator.

### Scoped multisource briefs

Record direct observations with their locators; put a supplied tentative interpretation in a separate field. Count a denominator only when its recorded topic matches the question. External verification stays `not-run`. The chapter-map and brief snapshots use compact UTF-8 JSON with an independent digest and a 32 KiB limit. In these snapshots, zero-based end-exclusive offsets are JavaScript UTF-16: relative to the JSON field for a field locator, or to the entire held text field for a `line N` locator. Do not substitute the code-point convention of other evidence records.

### Line-level field ledger

For `readingLedger`, pin `{ sourceId, version, sha256, text }` and provide each paper's `availability` (`full-text` or `abstract-only`) and explicit field locators `{ line, quote }`. Use exact one-based LF or CRLF lines without separators. Keep unlocated fields and unsupported abstract-only assumptions pending. A match verifies the selected bytes, not the field assignment. It does not traverse or establish page coverage.

### Page coverage and resume

Keep the original and page-text pins separate, and retain every page disposition and any supplied section-export locator. Set an explicit reviewed cut for each window, not a keyword-based cut. Do not read denied or unavailable items. Resume without duplicating notes; quarantine prior notes if the original pin changes, and keep pending, unreadable, and excluded slots distinct.

For `readingSession`, use the same held revision and ordered physical-page inventory; `resumeAt` marks the first unread or unavailable slot. Carry fields, premises, and translations with their original selections; unknown fields stay pending and translations do not replace source evidence. `foundationBrief` consumes ordered same-revision sessions. Only entries declared `reviewed` and of kind `premise` enter the premise view; retain open author interpretations separately. Completion refers only to the declared held full-copy inventory, not appraisal. Review labels and page boundaries in these replays are input declarations, not a native appendix observation or proof of human review.

<a id="query-linked-evidence-brief"></a>

## Query-linked evidence brief

Use `check-query-linked-evidence-brief.mjs` to hand off two attributed candidates from a frozen search record. The first candidate is attributed to a pinned snippet and has one citation to a separately pinned, checked guide selection. The second is attributed to undated metadata, has a separate failed fetch, and has no citation. A checked selection confirms which text was captured and selected, not whether the text entails the candidate assertion. This checker does not search, retry retrieval, or assess scientific support.

### Prepare the held input

Build a version 1 packet with [the packet script](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-extraction/scripts/mixed-source-evidence-packet.mjs). Use exactly four records:

| Record | Required state | Role in the brief |
| --- | --- | --- |
| Guide | `checked`, `official-documentation`, real `publishedOn` date, pinned text span | Only citation; includes literal selected text and its locator |
| First hit | `snippet-only`, pinned text span | Attribution only, never a citation |
| Second hit | `metadata-only`, `publishedOn: null`, `held: null` | Attribution only; fact and date remain unverified |
| Second fetch | `failed`, `publishedOn: null`, `held: null` | Separate failed attempt; provides no evidence |

For each record include `metadata` with `title`, `sourceRef`, `queryId`, `capturedOn`, and `publishedOn`, with dates written as `YYYY-MM-DD` and unknown publication dates kept as `null`. Assign a distinct `decisionKey` to every record. Within each pair use the same `sourceId`, `sourceRef`, and exact `queryId`; across the two pairs use different query IDs. Give the guide and snippet different snapshot paths and independent SHA-256 pins. Text spans use zero-based Unicode code-point offsets with an exclusive end; pins cover the entire original file bytes, not the selected text.

Provide version 1 declarations as one compact `JSON.stringify` line, with no BOM or trailing newline. `assertion` is declared attribution text, not a new extraction or a claim that the checker verified. Example with synthetic IDs:

```json
{"schemaVersion":1,"snippetFact":{"factId":"desk","queryId":"q-Desk","assertion":"The snippet records a 09:00 opening.","hitKey":"desk-hit","guideKey":"desk-guide"},"metadataFact":{"factId":"annex","queryId":"q-Annex","assertion":"The listing suggests a 10:00 opening.","hitKey":"annex-hit","failedFetchKey":"annex-fetch"}}
```

### Replay the handoff

From a checkout, with a POSIX shell and Node.js:

```sh
scripts=skills/research-evidence-extraction/scripts
node "$scripts/mixed-source-evidence-packet.mjs" manifest.json > packet.json &&
  node -e 'const fs = require("node:fs"); process.stdout.write(Buffer.concat([fs.readFileSync("declarations.json"), Buffer.from("\n"), fs.readFileSync("packet.json")]))' > brief-input.bin &&
  node "$scripts/check-query-linked-evidence-brief.mjs" "$PACKET_SHA256" "$DECLARATIONS_SHA256" < brief-input.bin
```

Set the two variables from separately recorded trusted pins: the packet hash covers verbatim packet stdout including its final LF, and the declaration hash covers only the compact JSON bytes. The LF separator is not part of either pin. The checker trusts that the packet came from a reviewed local replay; it checks the pinned receipt, not the underlying files. To check current held files, regenerate the packet and compare it with the original pin. The digest does not authenticate a new packet or make a self-pinned assertion trustworthy.

A successful run writes JSON with two attributed facts and exactly one citation. Missing dates remain `null`; a recorded capture date is not a publication date. Wrong pins, malformed framing or JSON, extra fields, wrong query joins, and a missing or stale required snapshot exit nonzero without a partial brief. Input is capped at 64 KiB total and 8 KiB for declarations. This is a two-candidate handoff, not a general evidence or claim audit.

<a id="reading-note-and-transcript-attribution-replay"></a>

## Held notes, transcript citations, and annotation handoff

Use `../scripts/check-reading-note-and-transcript-attribution.mjs` as a local ES module. It transforms bounded records supplied by the caller and does not fetch sources or write files.

### Find source-linked notes

Pass `buildNoteIndex(papers, notes)` a paper registry with stable `id` and `verifiedAliases: [{ kind, value }]`. Declare only previously checked DOI or repository aliases. DOI prefixes and case are normalized; repository identifiers are case-sensitive. An alias claimed by two paper IDs is rejected. The index does not independently verify source identity.

Each note has `id`, `reference: { kind, value }`, `text`, `tags`, `population`, and optionally `supersededBy` naming a current replacement for the same paper and population. `lookup({ tag, population, reference })` combines the supplied filters and returns current records only. `duplicateOf` points to the first current note in input order with identical text under the same paper ID; a duplicate remains visible, and similar text is not treated as exact. `history()` retains the obsolete rows and their explicit replacement links.

### Attribute selected transcript claims

Pass `attributeTranscript(turns, selections, evidence)` explicit transcript turns (`id`, `time` in `HH:MM:SS.mmm`, `speaker`, `text`) and selected verbatim claims (`turnId`, `quote`, optional `evidenceId`). Quotes must identify a unique span in the named turn. Each result keeps the original turn time, speaker and quote, plus the UTF-16 offset into the turn. Time is the supplied turn timestamp, not a separately inferred word timestamp. Evidence records are held locators (`id`, `sha256`, `locator`). No evidence ID yields `unverified`; a resolved ID yields `evidence-linked`, which records lineage, not factual verification. This does not discover claims or transcribe audio.

### Refresh the generated portion of a reading note

`renderNote({ noteId, citationKey, itemKey, pdfSha256, annotations, manual })` creates portable v1 UTF-8 Markdown. An HTML comment holds stable identity metadata, a fenced JSON block holds generated annotations, and the researcher edits only the Markdown after the block. `readNote(markdown)` reverses this encoding without normalizing the manual text. Preserve the generated delimiters and do not normalize line endings when reading or saving the note.

Pass `refreshNote(markdown, item)` a held Zotero-shaped object with matching `key` and `pdfSha256`, plus `annotations` containing `key`, `annotationText`, zero-based `pageIndex` and `annotationPageLabel`. The output keeps the note ID, citation key, and manual suffix. Annotation keys update existing rows in place. A corrected locator records its previous anchor as `superseded`. The current anchor retains the one-based physical page and separate printed label. Page links use `./pdf/<sha256>.pdf#page=<physical-page>`; place the exact held PDF at the content-addressed path when packaging a note. The helper constructs links; it does not read PDFs or attest that a file is present. Missing page data is reported as `missing-page-anchor` and does not overwrite or certify a prior held locator. Keep the diagnostic with the import if the source needs follow-up. Replaying the same correction does not add an annotation or history row. Use a separate note/review for a different PDF pin.

The fixture checks local export and reimport only. It does not exercise native Zotero, Obsidian, or PDF viewers, or grant permission to acquire or disclose sources.

### Bibliography backlinks and export observations

Keep an inventory keyed by `citationKey` with `current` or `superseded` status and declared backlink destinations. A new current entry supplies `noteId`, `itemKey` and the held PDF pin. Superseded entries cannot create new notes; distinguish an explicitly superseded destination from an unknown one. Return retained Markdown byte-for-byte and backlinks as a separate inventory, not links inferred from prose.

For a targeted annotation successor, reuse the [held-note codec](#refresh-the-generated-portion-of-a-reading-note) and its import shape. Require the same item and PDF pin, one annotation and its locator, `previousRevision`, `revision`, and `tags`. Reject a stale predecessor or missing locator. Update only that generated annotation; retain prior revisions and the superseded anchor, and leave the manual UTF-8 suffix and other annotations unchanged.

Group export worklist rows by `noteId` but retain each export's `id`, `revision`, `rowId`, and locator. An optional source ID is recorded, not verified. A missing source ID in one observation stays unresolved even if another export identifies a source. The local round trip, targeted refresh, and worklist do not establish native vault or application behavior.

<a id="reviewed-study-matrix-and-passage-lookup"></a>

## Reviewed study rows and scoped passage lookup

Use the bundled `scripts/check-reviewed-study-matrix-and-passage-lookup.mjs` module with trusted local records. It exports three independent functions. They neither fetch sources nor establish claim support. Offsets count Unicode code points from zero, with an exclusive end; PDF page indices start at one.

**`intakeClaims(claims, packet, currentPages)`.** Run the bundled mixed-source packet helper on held, authorized page-text derivatives first. Pass its output directly, not a provider-supplied receipt. Each incoming claim names a packet `decisionKey`, `sourceId`, physical `page`, `revision` (the exact page-text SHA-256), `start`, `end`, and `quote`. `currentPages` is a separate trusted list of `{sourceId, page, textSha256}`. Only the exact checked match at that current page and span is admitted. A legacy row, truncated capture, or missing full text stays blocked with a distinct reason. The synthetic `Sample: 12 wooden tiles.` is returned verbatim, not used to infer missing results.

**`reviewedMatrix(columns, papers)`.** For each authorized toy PDF, supply a `sourceId`, direct native extraction `receipt`, and `review` with `sourceSha256`, `page`, `textSha256`, and `fields` mapping requested labels to `populated`, `illegible`, or `absent`. Use only after reviewing the original layout and matching the exact derivative. The module reads single-line `Label: value` fields on one reviewed native-text page per paper and reports page and span for each populated cell. In the replay one paper has a visibly obscured outcome slot; the other omits the population field. Explicit layout review distinguishes these cases; an empty text layer is not proof of absence. This does not perform OCR or infer arbitrary PDF table structure.

**`groundPassage({collections, manifest, query, load})`.** The caller supplies the trusted approved collection list and a held manifest with `collection`, `documentId`, `revision`, `current`, `page`, and `textSha256`. Pass a local loader for that inventory. The function never calls it for an excluded collection or stale revision; approved current passages must match their pins. The first literal match in manifest order carries its originating query, document revision, page, span and digest. No match has `passage: null`, not an invented citation or a statement about the excluded material. This is a bounded exact lookup, not a search across providers or a general access-control service.

The repository replay uses first-party toy inputs and runs offline in disposable scratch. Native PDF observations require opting in with absolute paths to trusted installed tools (`AIO_TEST_PDFINFO`, `AIO_TEST_PDFTOTEXT`) and an absolute scratch parent (`AIO_TEST_PDF_SCRATCH`). Without both tools the PDF cases skip; without scratch no fixture files are created.

### Included study ID coverage

Pass normalized rows with `studyId` and screening reports with `reportId` and `decision`. An included report must name a `studyId`; fold repeated included reports into distinct expected study IDs. Excluded reports contribute none. Missing, unexpected and duplicate study rows block coverage. `ids-matched` confirms only the expected ID set, not field accuracy, completed extraction or permission to hand off.

<a id="revision-pinned-evidence-receipts"></a>

## Receipts for held evidence

Use these local receipt patterns after acquisition. The evidence-extraction skill already covers byte-checked text excerpts, whole-figure captures, permission-scoped literal lookup, and native PDF page exports. Keep those checks at intake. This handoff adds typed decisions that those artifacts alone cannot express: identity ambiguity, region and time alignment, adverse treatment, field availability, an answer reversing a cited reading, and resumable page coverage.

In the checkout root, replay the single fictional fixture with Node.js 22 or later:

```sh
node --test test/research-evidence-extraction/revision-pinned-evidence-receipts.test.mjs
```

The helper functions consume prepared records or a caller-supplied local reader. They issue no requests and write no files. The fixture uses classroom materials and made-up administrative rules. Its declared access, observations and rules are test inputs, not proof of authority, human review, file conversion, media inspection, legal applicability or scientific support.

| Receipt | Keep together | Keep separate |
| --- | --- | --- |
| Reference identity | Exact local ID, source and release, property endpoint ID and definition, units, locator, observation type and source date | Deduplicate IDs, not dated rows or endpoint definitions. An alias can name two candidates. No match, missing property and unavailable source are distinct. A cached availability assertion is not current confirmation. |
| Media locators | Narration and frame time ranges on the same source revision; physical page, region and caption revision for a figure | Store commentary and visual observations separately from the comparison. Opposing directions on the same topic are contested; an uninspected or missing visual is unresolved. Keep unmatched panels. Nothing is published. |
| Dated policy sources | Jurisdiction, queried date, pinned provision revision and effective interval; adverse records linked to that exact revision | Keep effective text, adverse treatment and inaccessible records in separate lists. Incomplete coverage is not a basis for applicability, and the ledger does not give advice. |
| Study fields | Source revision, physical page, page-text digest, exact quote and Unicode code-point offsets (end exclusive) | Withhold values from unversioned, truncated and abstract-only inputs. A scoped `not-reported-in-reviewed-span` requires a declared reading and verified locator; it is not a finding about the rest of the document. Locating an excerpt does not assess support. |
| Opposing corpus notes | Both versioned locators, exact quotes and their pinned text; check an answer against the typed reading for its exact citation | Skip denied payloads before reading. An agreeing uncited note cannot rescue a reversed citation. The typed reading is caller-supplied, not inferred from the quote or a ranking. |
| Held document coverage | Keep the original digest and page-text digests separately. Retain every item and page disposition, section locator for a supplied section export, and the limits of the review | Enter a page cut only at a reviewed boundary, not on a keyword hit. Retain pending, unreadable and excluded pages separately. Resume without duplicating page notes; quarantine prior notes when the original pin changes. Never read denied or unavailable items. |

Supply independently recorded pins and already scoped local data when applying the patterns. Page numbers are one-based physical locators; time ranges are milliseconds with an exclusive end. A figure region is `[x, y, width, height]` in the held export’s coordinate space. ISO dates are compared as calendar dates. `coverageLedger` takes one explicit window per held item and uses the previous receipt for resume; its reader is responsible for checking the original digest before returning page text. It does not parse or edit PDFs or XML. Do not treat a ledger built from a limited window as full-document coverage.

<a id="scoped-evidence-and-locator-receipts"></a>

## Receipts for held evidence

Use these checks on material already held and permitted for the task. The accompanying ES module (`scripts/check-scoped-evidence-and-locator-receipts.mjs`, relative to the skill directory) transforms in-memory records. It does not open files, call services, determine permissions, or verify that a claim follows from a located passage. The examples use fictional school and administrative records.

### Gate local passages before reading

Use the existing permitted-corpus exact lookup for pinned literal matching and rank comparisons. When a held index may lag the current catalog, pass `retrieveHeld` a scoped collection allowlist, catalog, index snapshot, and local read callback. Each index binding names collection, item, source revision, page, page revision, and passage SHA-256. Check scope before inspecting item metadata and check both revisions before reading the passage. Verify the digest before searching the text. The receipt keeps `unindexed`, `stale`, `unavailable`, and `searched` distinct. A search reports the first case-sensitive literal match per passage with UTF-16 offsets; it does not claim corpus completeness. Supplied external metadata remains separate even when titles coincide. No external retrieval or transfer is performed by the helper.

### Measure disagreement only on held reference samples

Start with the skill's document-to-page handoff. Pass an ordered page inventory to `heldOcr`, including the expected pages that have no transcription. For each available sample keep the page and region, language, raw transcription, separate reference revision and text, and any correction. Use an independent reference sample, not the correction produced from the transcription. Compute disagreement per language as summed Unicode-code-point edit distance divided by summed reference characters; a zero denominator leaves the rate unknown. Do not normalize away accents or score corrected text instead of raw text. Resume at the first unavailable page in the supplied order. Undocumented regions stay unavailable; partial samples do not make a page fully read. The fixture checks held strings, not scan extraction or OCR performance.

### Separate document history from a decision

For `datedLedger`, use verified, zero-padded `YYYY-MM-DD` dates. Select a unique provision in the requested jurisdiction using an inclusive effective start and exclusive end. Keep the provision and amendment locator, dated opinion treatment, and inaccessible docket separate. A previously controlling decision is not currently binding merely because it appears in the ledger; a persuasive decision cannot fill a coverage gap. Leave applicability to qualified review.

For a staged disclosure, reuse numbered feature locators and the owner skill's exact-span convention. `limitationMatrix` checks a supplied candidate link against the held source, revision, locator, SHA-256 and zero-based, end-exclusive Unicode-code-point offsets. Keep unresolved limitations as rows with no passage. A located excerpt records the proposed link, not a legal conclusion. Neither workflow files or publishes anything.

### Keep distinct locators for conflicting observations

Reuse the held transcript citation pattern for quotations and timing. In `locatorReceipt`, record separate versioned locators for slide assets and notes, figure panels and captions, or transcript and frame intervals (milliseconds, end exclusive). Keep unresolved states (`missing`, `uninspected`, `unmatched`) separate and do not give them an observed value. Compare only explicitly paired, commensurable observations. Attach a caption-only limit to the comparison and state the narrower takeaway separately from the retained observations. Keep commentary distinct from commentary-independent inference. This interface consumes manual locator records; it does not render, parse, or inspect a deck, PDF, or recording.

### Open scope

- Human association and variant-specific reconciliation remain open: the permitted administrative fixtures do not evidence those domain contracts.
- Native PDF outline and region search remains open: the existing native page-text handoff does not resolve PDF outlines or bind hits to both visible columns. A manual locator table would not demonstrate that behavior.

### Checkout replay

From the repository root, run `node --test test/research-evidence-extraction/scripts/check-scoped-evidence-and-locator-receipts.test.mjs`. The check exercises held record handling only. It does not establish real access permissions, human or scientific findings, or a searchable PDF outline and layout index.

<a id="scoped-held-source-routing"></a>

## Routing questions to held sources

Use this procedure when the material is already held locally and you need to preserve which question each record belongs to. Choose the routes before replay. A DOI question can point to a held scholarly export; an institution-policy question can point to a held page. Keep their exact query IDs distinct, and record failures under the query that encountered them. No step searches, fetches, retries, decides what route to take, or verifies what a claim means.

### Record and replay

1. Keep the original question or query text alongside its exact `queryId` in your local notes. In a [mixed-source packet manifest](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-extraction/scripts/mixed-source-evidence-packet.mjs), give each excerpt or failed attempt its own `decisionKey`. Keep `sourceId`, `sourceRef`, and `capturedOn` with the record. Record `publishedOn` separately; use `null` when it is not known. For each available excerpt, pin the entire held file's bytes and record its exact locator. Text spans are zero-based Unicode code-point offsets with an exclusive end.
2. Replay the full manifest locally and keep the resulting packet as the inventory. Only a `checked` record with `status: "available"` supplies an excerpt. A pinned snippet is still attribution only. Keep unavailable and failed records separate from successful captures, with their limitations and without citations.
3. To hand off two attributed candidates, make a second manifest containing just the checked page, its snippet, the metadata-only hit, and its failed fetch. Keep the four records and snapshot bytes unchanged. Replay that manifest and follow the [query-linked evidence brief](#query-linked-evidence-brief) for declaration shape, framing, and invocation. Give the verbatim four-record packet and compact declarations independent, previously recorded SHA-256 pins. Keep the full packet with the brief: the brief emits one checked citation and does not carry the other excerpts or resolve conflicts. A fresh pin over changed input does not establish what was originally reviewed.

### What to preserve

| Held input | Required record |
| --- | --- |
| DOI and policy questions | Keep the scholarly export and policy excerpt under their respective query IDs, with exact references, capture dates, and a separate failure record for each branch. |
| Institution fields | Capture the name and founding date under different locators, even when they share one snapshot pin. Keep a field with no checked selection unknown. |
| Two supplied pages and one unavailable page | Keep both checked page selections and retain the unavailable record. Cite the known page's exact held excerpt, not the snippet that led to it. |
| Dated versions disagree | Keep both selections under the recorded source reference with their own dates, locators, and pins. Attribute each version separately; do not select a winner. A question with only an inaccessible link remains unresolved. |
| Mixed questions | Keep scholarly and general query records separate. Reuse the exact authorized snapshot without changing its pin or locator, and leave an unavailable branch incomplete. |

A checked excerpt identifies the recorded words, not whether the snippet or candidate is true. If the snippet and excerpt disagree, report the disagreement rather than treating the citation as confirmation. A missing publication date is not filled from capture time.

From the repository checkout root, run the local synthetic exercise and the underlying contract tests (Node.js; no network or additional dependencies):

```sh
node --test test/research-evidence-extraction/scoped-held-source-routing.test.mjs test/research-evidence-extraction/scripts/mixed-source-evidence-packet.test.mjs test/research-evidence-extraction/query-linked-evidence-brief.test.mjs
```

<a id="structured-evidence-proposal-and-region-replay"></a>

## Replay structured evidence checks

From the repository root, run `node --test test/research-evidence-extraction/scripts/check-bioc-byte-spans.test.mjs`. The tests include the fictional inputs and call the [local replay helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-extraction/scripts/check-structured-evidence-receipts.mjs) directly. Filter on `F-265` or `F-b76` with Node's `--test-name-pattern` option. Original and consolidated checks have separate test names.

### Proposals and document structure

- Pass `inspectProposal` a JSON proposal (`field`, numeric `value`, `unit`, optional `condition`, and `locator`) and the held text (`id`, `text`). A locator names the source and its UTF-8 SHA-256; `start` and `end` are zero-based Unicode code-point offsets, end exclusive. The replay only verifies a whole literal line in the fixture's `field: value unit.` or `field: value unit at condition.` format. Malformed JSON, invalid field types, missing units and unsupported assertions have separate states. This is not an entailment or general schema check.
- Pass `replayProposals` up to two eligible attempts in order; if the array contains more, it ignores all entries after the second. A syntactically repaired but unsupported retry does not become evidence.
- Pass `checkpointStructure` ordered, pre-labelled sections and a split index. Serialize the checkpoint; pass it with the same sections to `resumeStructure`. The pin binds the serialized section array. Resume verifies the pin and pre-split locators before linking typed `reference`, `caption` and `table` elements by ID. Locators identify section, ID, element kind and a span within the element. A caption is not a table: `caption-only` leaves the reference unresolved.

### Regions, section offsets and comparison cells

- `inspectRegions` checks the synthetic image's bytes against a manifest pin and returns the supplied region ID and `[x, y, width, height]` box with each transcription. It compares pre-supplied strings for missing Unicode minus signs and numeric subscripts. The `?` in the first region denotes a blurred word pending visual review; a separate unchanged region is retained. This replay does not render the SVG, perform OCR, or provide a review decision.
- `mapBioCSpan` operates on a local synthetic BioC JSON document. It checks `document.id` against the requested PMID label and requires a single matching `infons.section_type`. In this fixture, passage offsets and requested absolute intervals are UTF-8 byte offsets; the returned locator also records section-relative Unicode code-point offsets. A missing section or a byte position inside a character stays unresolved. This does not establish provider availability or a universal BioC offset convention.
- `compareField` compares the specified field across documents using their supplied proposal lists. A sole matched candidate keeps its source locator; an ambiguous cell keeps candidate locators but no selected value. An empty candidate input yields a null `not-found` cell for this replay, not a negative finding about the underlying document. Reviewer states are for handoff and do not represent completed human review.

The helper accepts only the declared fixture shapes for these checks. No model, provider, live data, native file parser or permission decision is part of this replay.

<a id="structured-pdf-derivative-handoff"></a>

## Structured PDF evidence handoff

Use `scripts/check-held-structured-pdf-and-release-receipts.mjs` when you already hold a permitted PDF, an independent physical inventory, and one or more structured derivatives. Keep the PDF and each JSON artifact separately SHA-256-pinned. Use the existing page handoff for held-page text and excerpts, and the existing layout replay for checking native table rows against the source. Those paths do not produce this structured comparison receipt. The TeX bridge reuses the existing bounded archive inventory rather than compiling TeX.

- Supply each artifact as `{id, version, bytes, sha256}`. Supply the reference and derivatives as UTF-8 JSON pinned separately from the PDF, with `sourceId`, `sourceSha256`, and a `pages` array. The reference also supplies `headings` (`section`, `physical`, `region`) and `references` (`key`, `parts` with `physical` and `region`). A duplicate section mapping keeps both physical anchors and is `ambiguous`. A cross-page reference retains each part rather than inventing a contiguous span.
- Record one-based physical pages, independent printed labels (or `null`), dimensions, and rotation. Boxes are `[x, y, width, height]` in top-left, unrotated page coordinates. Order the region list by reading order. Give each region a page-local ID and kind. A table cell adds `table`, `row`, and `column`; continue row numbering across a page break without losing the physical locator. Record text and method separately; OCR requires a numeric confidence, and text not available is `null` with no method. Use `image-observation-supplied` only when the independent inventory contains such a declaration, not merely because text was absent. The fixture seeds this declaration; it does not make an independent observation.
- Inspect each derivative and each page disposition. A dropped minus, possible column substitution, missing cell, changed reading order, or low-confidence OCR is routed to source review, not silently corrected. A matching reference region is only a match to the supplied declaration. Text on an unexamined region stays unreviewed, and image-only pages cannot graduate to full coverage in this handoff. An OCR candidate remains distinguishable from reference text, even when confidence is high. Rejected derivatives stay in the receipt rather than disappearing from the batch.
- To link a PDF equation or figure, hold a same-version TeX archive and a separate pinned link declaration binding both artifact IDs and digests. Supply `anchors` with `kind`, `label`, `member`, `line`, `physical`, and `region`. The link needs a TeX equation or caption at the declared line and a PDF locator of the corresponding kind. A version mismatch rejects the link; agreement is not proof that the TeX produced the PDF.

`associationHandoff` is separate from the PDF logic. Give it a pinned JSON release with `release` and `records`; each row carries a stable record, factor and condition ID, evidence type and outcome. A reported negative is an observed record status; source-data-missing is not a negative. No causal conclusion is returned. The fixture uses fictional ordinary disease records, not live data, and establishes nothing about a public database or an actual association.

From the checkout root, replay the shared fixture with `node --test test/research-evidence-extraction/held-structured-pdf-and-release-receipts.test.mjs`. It covers the structured local path, including digest and revision rejection, distinct page dispositions, and a scan with no OCR evidence. It does not run a PDF parser, rendering, inspection, OCR, editing, a service, or an authority check. Actual reviewed regions, independent image observations, reviewer-observed order, and separately authorized OCR need their own evidence; the seeded records do not establish them.

<a id="structured-study-field-and-estimate-replay"></a>

## Replay structured study evidence

Use the [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-extraction/scripts/check-structured-study-field-and-estimate-replay.mjs) to replay field selections from an already reviewed structured derivative. The fixture uses fictional papers about sorting wooden shapes. Run from the repository root:

```sh
node --test test/research-evidence-extraction/structured-study-field-and-estimate-replay.test.mjs
```

### Prepare the derivative

Supply each function with `artifact: { bytes, sha256 }` (either directly or in the per-study input listed below). `bytes` is a UTF-8 JSON `Buffer` of at most 64 KiB; `sha256` is the independently recorded digest of those exact bytes. Record `schemaVersion: 1`, `id`, `revision`, `depth` (`full-text` or `abstract-only`), and up to 32 `sections`. Each section has an `id` unique in the derivative, `experiment`, `kind` (`abstract`, `methods`, or `results`), one-based physical `page`, printed `label`, and up to 32 keyed `fields`. Abstract-only derivatives can contain only abstract sections. Each returned field carries the derivative digest, source and revision, and page, label, section ID, section kind, and field key.

| State | When to record it |
| --- | --- |
| `reported` | A reviewed source states the value. Include `value` and, for numeric values where relevant, `unit`. |
| `unreported` | The reviewer checked the relevant full text and did not find the field. |
| `unavailable` | The reviewer could not inspect the part needed to resolve the field. For an abstract-only record, a missing methods detail is depth-limited, not evidence that the full text omits it. |
| `not-applicable` | The reviewer determined the field does not apply. |

Do not include a value or unit for the last three states. For a missing field, use the locator of the reviewed context where the limitation was recorded; it is not a citation to a value. An unlisted field is an error, not a missingness decision.

For the separate page-text field receipt, require source revision, physical page, exact page-text digest and quote, with zero-based Unicode code-point offsets and exclusive end. Withhold values from unversioned, truncated or abstract-only inputs in that receipt. `not-reported-in-reviewed-span` requires a declared reading and a verified locator within that span; it does not describe the full document or assess support.

### Select or compare records

- `extractFields(artifact, requests)` selects exact `{ experiment, section, field }` references and returns JSON-serializable records without changing their states. `indexEvidence` puts only reported fields in `bank` and missing fields in `gaps`. `normalizeLength(field)` retains the located report and adds a separate millimeter value and factor for `mm` or `cm` only.
- `extractEstimate(artifact, { experiment, section, comparator })` follows the results section's `comparisonSection` to a methods section in the same experiment. It checks the requested comparator against the reported one and returns the located comparator, estimate, and variance fields.
- `extractOutcomes(artifact, requests)` uses `{ experiment, section, kind }` and checks `kind` against the results section's `outcomeKind`. Each result keeps its located `followUp` plus the fields for that kind: binary (`arm`, `events`, `denominator`), continuous (`arm`, `n`, `mean`, `sd`), or time-to-event (`contrast`, `hazardRatio`). Missing denominators stay missing; no outcome statistics are calculated.
- `compareSplitUnits(inputs)` takes `{ artifact, experiment, methods }` per study and blocks direct comparison on differing or missing `splitUnit` values. Matching split units are not a general comparability decision. `collectEstimates(inputs)` also requires `results` per study and the results-to-methods link. It keeps each located `measure`, `estimate`, `method`, and comparison `population`; it neither pools nor picks a preferred value.
- For the shared-table check, the fixture uses the [existing table checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-extraction/scripts/check-held-study-snapshot-and-media-receipts.mjs) on the same pinned derivative. It checks experiment identity before returning any state at the requested table row.
- For a distinct nonmedical imaging definition comparison, retain both locators with sample set, modality, task, evidence stage, and metric name, definition, units, split and page labels. Withhold comparison if a compared label or definition differs. Matching labels do not establish equivalence; a benchmark does not establish deployment evidence.

The checker validates selected relationships in held derivatives. It does not establish permissions, verify the derivative against a native paper, decide whether a claim follows, or review how a study was conducted.

### Reported and calculated estimates

Keep reported and calculated estimates separate even for the same outcome. Retain revision, group direction, measure, scale and report locator. For a derived success-proportion ratio, link each count and denominator definition to its own cell: with group A successes/other `a,b` and group B successes/other `c,d`, record `(a/(a+b))/(c/(c+d))` and the exact inputs. A zero or invalid denominator gives no ratio or invented continuity correction. Disputed denominators leave calculations provisional and excluded from pooling. The collector above does not calculate, pick, or pool estimates. Even an eligible estimate does not authorize pooling.

### Design fields and pilot recoding

Freeze the pilot codebook, applicability decisions and each located value. Keep the prior receipt and change reason; rerun only affected fields on both pilot records. Assignment studies retain arm-specific baselines and denominators; observational studies retain cohort size without inventing arms. Abstract-only depth can leave a required field unavailable, and conflicting located counts stay unresolved. A located zero is not missing. Keep labels, report counts and indicators distinct with their units, scope and locators. Counts without denominators do not establish rates; incompatible populations, periods or units do not support pooling. These fictional decisions establish no clinical or registry conclusion.

### Literal proposals and comparison cells

Check proposals only against the whole exact fixture line: `field: value unit.` or `field: value unit at condition.`. Require the source ID and UTF-8 digest and a zero-based, end-exclusive Unicode code-point span. Malformed JSON, wrong field types, missing units and unsupported assertions are separate states. Try at most the first two eligible proposals in order; repaired syntax alone does not establish support.

For comparison cells, select a sole matched candidate with its locator. An ambiguous cell retains candidate locators and no selected value. An empty candidate list yields a null `not-found` cell, not absence from the document. The same literal check serves both cases; neither is general entailment or completed reviewer adjudication.

<a id="timed-transcript-and-frame-evidence-brief"></a>

## Timed evidence brief

Use `timedEvidenceBrief` to hand off a held transcript as a range-linked recap, a separate critique, and a list of visual claims checked against supplied fixture evidence. The checker works on local in-memory records. It does not obtain media, generate captions, infer timing, determine permission, or claim a person reviewed anything.

- **Transcript:** Supply the held UTF-8 WebVTT bytes, SHA-256, ID and revision. This uses the existing local caption normalizer and accepts at most 32 ordered, non-overlapping cues. Supply the expected duration in integer milliseconds. Each cue locator takes its time bounds from the pinned edition; all intervals are half-open `[startMs, endMs)`. Set `quoteCue` to export one exact cue text with that locator. The default exports no transcript text.
- **Recap and critique:** Supply bounded notes by cue number. Recap summaries are caller-authored and can only attach to located cues. Critique notes are kept separately as interpretations. An interval with no cue is missing, not silent. `[inaudible]` remains unresolved. Repeated cue text (after whitespace normalization) marks the later interval unresolved and links both locators in the critique. The first cue is located, not independently confirmed. The checker does not generate or validate the meaning of the authored notes.
- **Visual claims:** A caption-only input cannot establish a visual cut. The existing synthetic frame verifier can instead verify a specific bright pixel in supplied 2×2 grayscale frame bytes. The frame record must match the declared media ID and revision. A successful locator preserves the artifact and frame hashes, coordinates, and the single-millisecond locator for the supplied timestamp. This establishes neither a transition nor any observation beyond the supplied bytes. The media-to-transcript association and timing are caller declarations, not verified against native media.

From the checkout root, replay the shared fictional fixture with `node --test test/research-evidence-extraction/scripts/check-timed-transcript-and-frame-evidence-brief.test.mjs`. The fixture checks the exact quote and a changed-byte rejection, separate recap and critique, duplicate and missing intervals, the caption-only rejection, and positive, negative, and stale-edition frame cases. Human review and native media timing remain outside this replay.

### Supplied caption and transcript intake

Check permission for the exact media and export separately. Pin the export and retain its identity and revision alongside the media revision, declared conversion revision and playlist membership (nullable). Keep timing origin (caption or recognition export) and any declared capability separate. Use half-open integer-millisecond ranges and retain expected and reported intervals and exact export locators. Keep a separately versioned translation beside the original; preserve mistiming, low confidence and literal inaudible markers, and mark unavailable when there is no permitted output.

The local caption normalizer accepts a narrow WebVTT subset: header, optional `Language: …`, and single-line cues with `HH:MM:SS.mmm` and optional `<v Speaker>…</v>`. Supply `null` if no file was held. Preserve narrator labels when supplied, absent metadata as absent, and touching versus overlapping intervals. A normalization receipt is distinct from the brief's ordered, non-overlapping input requirement. Neither checks actual media timing, recognition, or translation fidelity.

### Paired media and figure locators

For each explicit pair keep the versioned slide and notes, narration and frame ranges on the same source revision, or physical-page figure panel, region and caption revision. Use the held export's top-left box dimensions where that coordinate space is declared; do not translate locations between revisions. Keep commentary, observation, comparison, and commentary-independent inference separate. Compare only paired, commensurable observations; opposing directions on the same topic are contested. Retain missing, uninspected and unmatched observations without values, including unmatched panels. A caption-only inference carries that limitation and is not inspection or publication approval.

### Openings and supplied frame checks

For an opening comparison retain each revision's declared opening interval and ordered, non-overlapping cues in relative half-open milliseconds. Compare durations only when both have timing. Repeated cue text within a revision (ignoring whitespace differences) is a review flag, not visual evidence. An untimed transcript has a null interval and its text is not exported. For a claimed pixel use the synthetic predicate described above at the exact timestamp; a caption cannot substitute for a frame. The receipt does not export frame bytes or establish native decoding, human review, or deployment evidence.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay evidence receipts from held derivatives](references.md#held-study-snapshot-and-media-receipts)
- [Reviewed study rows and scoped passage lookup](#reviewed-study-matrix-and-passage-lookup)
- [Held notes, transcript citations, and annotation handoff](#reading-note-and-transcript-attribution-replay)
- [Held-source traceability replay](references.md#held-source-traceability-replay)
- [Local normalization handoff](references.md#held-office-caption-and-formula-derivatives)
- [Replay held paper and translation evidence](references.md#held-paper-and-translation-replay)
- [Replay structured evidence checks](#structured-evidence-proposal-and-region-replay)
- [Replay structured study evidence](#structured-study-field-and-estimate-replay)
- [Replay held annotation and extraction handoffs](references.md#held-annotation-and-extraction-handoffs)
- [Replay local evidence locators](references.md#held-tex-inventory-and-line-receipts)
- [native draft normalization](references.md#native-draft-normalization)
- [native office lineage](references.md#native-office-lineage)
- [Hand off partial local evidence without filling gaps](references.md#partial-held-evidence-handoffs)
- [Receipts for held evidence](#revision-pinned-evidence-receipts)
- [Reconcile held extraction records](references.md#held-record-versions-and-effects)
- [Receipts for held evidence](#scoped-evidence-and-locator-receipts)
- [Reconcile held evidence without filling gaps](references.md#held-evidence-reconciliation)
- [Build a held-source reading and evidence ledger](references.md#held-document-and-reading-receipts)
- [Structured PDF evidence handoff](#structured-pdf-derivative-handoff)
- [Timed evidence brief](#timed-transcript-and-frame-evidence-brief)
- [Check a reviewed PDF appendix boundary](references.md#native-reviewed-appendix-boundary)
- [native gy audio uncertainty](references.md#native-gy-audio-uncertainty)
- [Held evidence receipts](references.md#held-timeline-identity-and-export-receipts)
- [Native PDF outline and page-region search](references.md#native-observed-pdf-outline)

### Held evidence methods

Use these guides for the method; keep the fixture paths above for their original synthetic examples and checkout replays.

- [Held document and derivative handoffs](references.md#held-draft-intake), [progressive paper reading](#two-audience-evidence-briefs), and [scoped claim locators](references.md#scoped-claim-and-reference-trace)
- [Held record provenance](references.md#archival-copies-and-editions) and [transcription receipts](references.md#translation-alignment)
- [Supplied timed evidence](#supplied-caption-and-transcript-intake) and [permission-scoped passage and citation checks](#scoped-passage-and-citation-checks)
- [Structured study replay](#prepare-the-derivative), [included study ID coverage](#included-study-id-coverage), and [annotation export observations](#bibliography-backlinks-and-export-observations)
- [Numbered organizer locators](references.md#expected-trace) for the shared locator convention only; the [candidate-passage fixture](#separate-document-history-from-a-decision) is a separate checker.
