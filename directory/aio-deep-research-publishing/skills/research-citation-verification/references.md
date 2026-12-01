# research-citation-verification references

Worked examples and method guides for the research-citation-verification skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="held-citation-metadata-and-provenance"></a>

## Held citation audit

Use these offline helpers when you have a frozen manuscript citation manifest and separately held lookup traces. From the checkout root, run `node --test test/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.test.mjs` for fictional examples. Import the three functions from `skills/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.mjs`. Keep the manuscript revision, provenance of the input records, exact held bytes or digests, and lookup scope alongside the output. Receipt IDs are references into that held evidence, not proof that it exists or came from an independent process.

### Compare held bibliographic metadata

Pass `auditHeldMetadata({ manifest, indexes, traces, claimedBlinded })` the complete declared list of cited keys, including any without a return. Each row contains `key`, `title`, ordered `authors` (full display strings), integer `year`, and the existing `passageSupport` label. Supply the required `indexes` even if one was unavailable. Each trace binds a `key`, `index`, and distinct `receipt` to a lookup outcome:

- `records`: `candidates` contains one or more `{ title, authors, year }` records. One candidate yields `match` or `conflict` and side-by-side deltas; multiple candidates yield `ambiguous` without choosing one.
- `no-match`: a held attempt returned no candidate; `candidates` is empty. This is not a claim of nonexistence.
- `unavailable`: the held record explains why the attempt could not be completed; `candidates` is empty. If no trace is supplied for a declared key and index, the checker reports `unverifiable` instead.

The comparison is exact and does not sort author arrays, reconcile aliases, or infer identity from title alone. `fullCoverage` is scoped to the declared manifest and indexes: every slot has a usable trace, even if the return conflicts, is ambiguous, or contains no match. `metadataCleared` is stricter: all required comparisons for that key match; it does not clear a citation for use. Passage support is carried forward unchanged. `claimedBlinded: true` yields `isolation-unverified`; offline comparison does not establish isolation. Supply normalized fields from a separate parser or transcription; the example test reuses a limited BibTeX replay for pinned literal records, not a general BibTeX or TeX parser.

### Keep unverified leads out of the metadata worklist

Pass `intakeHeldLeads({ leads, decisions })` rows with `id`, `discoveryReceipt`, `recordId`, `title`, `authors`, and `year`. Without a decision they remain `unverified-lead`. A held decision binds `leadId` to a distinct `reviewReceipt` and either `outcome: 'unresolved', record: null` or `outcome: 'matched'` with a held `record` containing `recordId`, `title`, `authors`, and `year`. Use independently matched evidence for the decision; a different receipt ID alone does not establish independence. This bounded route advances only a held match with exact record ID, title and ordered authors; it returns the held year and any year delta. Advancement sends the corrected record to a metadata worklist, not to a bibliography or publication.

### Preserve edition and translation provenance

Pass `recordHeldTranslation({ original, translation, inference })` an `editionId`, ISO `datedOn`, `language`, exact `locator`, and `revisionSha256` for each edition. The later translation references `originalEditionId`; the inference records its `statement`, `translationPhrase`, `translationEditionId`, and two caller-supplied flags, `dependsOnWording` and `ambiguousWording`. If both flags are true, the inference is `unresolved-translation-ambiguity`; otherwise it is `not-assessed`, never automatically supported. The helper does not evaluate translation quality or establish access, rights, permissions, or human review.

<a id="held-citation-occurrence-receipts-and-source-chains"></a>

## Held citation audit replay

From the checkout root, run `node --test test/research-citation-verification/scripts/check-citation-occurrence-receipts-and-source-chains.test.mjs`. The adjacent script module exports pure functions for caller-supplied local inputs. It does not read or rewrite manuscripts, access URLs, extract PDFs, or obtain review or submission approval.

### Occurrence receipt

1. Pass exact UTF-8 `Buffer`s (at most 64 KiB each) to `citationWorklist(draft, bibliography)`. Use a plain-text audit fixture: one `[@key]` per citation marker, one `[label](https://…)` or HTTP equivalent per link marker, and `Caption: ` at the beginning of caption lines. Use a single-line BibTeX entry per reference, with at most one nested brace level. This is not a general Markdown or BibTeX parser: do not use fenced code, inline code, escaped marks, grouped citations, wrapped links, HTML, or other document formats as inputs. `id` is the 1-based `line:column` of the marker (UTF-16 column). Keep unheld keys and unsupported marker forms separate from semantic outcomes.
2. Record a verdict per occurrence ID, not per reference. Prose and caption occurrences of the same key need independent verdicts. Pass `createCitationReceipt` the draft, bibliography, a `Map` from exact keys or URLs to local source buffers, and an array of `{id, outcome, ...detail}`. `supported` records a supplied `passage` and its zero-based UTF-16 `offset` in the decoded source. `quote-match` additionally requires the exact double-quoted text immediately before the draft marker. `no-supporting-passage` and `not-applicable` require a reason and held bytes; `inaccessible` requires a reason and no held bytes. These are recorded outcomes, not findings of live access, full-source absence, or semantic entailment. A literal quote match does not establish support beyond the quote.
3. Pass the current inputs and receipt to `checkCitationReceipt`. It recomputes exact-byte SHA-256 for the draft, bibliography and verdict-bound source copies. A stale receipt is not replayed. A current but incomplete receipt reports the missing IDs; structural findings stay separate from the recorded verdicts. Full occurrence coverage is not a favorable verdict: inaccessible or unsupported evidence still blocks the modeled submission review check. A non-blocking result is not approval to submit or publish.

Before proposing a Markdown citation replacement, create and check the receipt against the exact proposed draft bytes. Record the held passage and its offset for the proposed occurrence so the receipt binds it to the exact source bytes. A receipt for that occurrence alone does not clear other occurrences, establish entailment, or apply the edit.

The first fragment tests three occurrences of one key, independent caption and bibliography changes, and four links with three distinct recorded outcomes. The authorized-PDF criterion stays open: a normalized text example does not demonstrate PDF page extraction, an unreadable-page audit, or permission to inspect a real PDF. Do not claim complete PDF coverage from this routine.

### Source-chain and attachment review

- `reviewSourceChain({primary, secondary, draft})` accepts a supplied chain in that order. Each held stage carries `{bytes, passage, offset, populationLimit}`, with the same exact-passage offset convention. `populationLimit` is a supplied verbatim scope phrase or `null` (none annotated). The report pins each held passage and identifies the adjacent hop where the annotated phrase stops appearing. Review paraphrases for retained meaning separately. An omitted primary stage is `unavailable`; a secondary retelling cannot substitute for it. The function does not establish that the stages actually cite one another.
- `diffCitationAttachments(before, after, bibliography)` compares key counts per H3 path, using space-delimited ATX H1–H3 headings and distinct H3 paths. Keep comparison keys beneath H3s in both inputs. A changed count at a path reports the before or after heading line and the occurrence IDs at that location. Equal whole-draft counts do not mask a heading move; line drift within a path is not a move. Renamed paths appear as losses and gains, not inferred matches. Deltas describe section buckets, not a guessed pairing of individual occurrences. Both draft revisions and the shared bibliography are pinned; none is modified.

The second fragment independently checks both source-chain hops, both sides of an H3 move, an omitted caption verdict, and revision invalidation on a source-only change. All examples use fictional local evidence.

<a id="held-jurisdiction-identity"></a>

## Held jurisdiction identity

Offline, fictitious citation-audit fixture. The parties, courts, jurisdictions, reporter and identifiers are invented. This exercise records evidence identity and access only. It makes no claim about legal effect, precedent, current status or what anyone should do.

### Dated snapshot

As of **2025-03-01**, the snapshot includes two opinions with the same caption, reporter string and decision date. Their jurisdictions, courts and full citations differ. A metadata-only docket is associated with the Alder opinion, not the similarly cited Briar opinion. The docket number is a docket locator, not a reporter citation; the docket's date is its recorded entry date, not an opinion decision date.

```json
{"asOf":"2025-03-01","records":[{"id":"alder-op-17","caption":"Marl Finch v. Tern Quay","role":"majority-opinion","jurisdiction":"Alder","court":"Alder Court of Review","date":"2025-02-14","locator":"27 Fict. Rep. 61 (Alder Rev. 2025)","reporterCitation":"27 Fict. Rep. 61","access":"text-held"},{"id":"briar-op-17","caption":"Marl Finch v. Tern Quay","role":"majority-opinion","jurisdiction":"Briar","court":"Briar Court of Review","date":"2025-02-14","locator":"27 Fict. Rep. 61 (Briar Rev. 2025)","reporterCitation":"27 Fict. Rep. 61","access":"text-held"},{"id":"alder-dk-17","role":"docket-register","jurisdiction":"Alder","court":"Alder Court of Review","date":"2025-02-12","locator":"No. AR-25-017, entry 4","reporterCitation":null,"access":"metadata-only","linkedOpinionId":"alder-op-17"}]}
```

Both opinion records refer to the invented caption *Marl Finch v. Tern Quay*. `text-held` is a seeded access disposition for the simulated snapshot; this fixture contains metadata only, not opinion passages. `metadata-only` does not imply that docket contents were available or checked.

### Recheck the identity

From the repository root, run `node --test test/research-citation-verification/scripts/check-held-jurisdiction-identity.test.mjs`. The snapshot is the original UTF-8 bytes between the line break after the opening `json` fence and the line break before the closing fence. Neither fence nor its surrounding line endings is part of the snapshot. The test keeps the expected SHA-256 independently; it is not recomputed from parsed or reformatted JSON. The local helper checks the byte limit and digest before parsing, then matches the exact authority role, jurisdiction, court, locator and record date. It does not consult a provider or establish that a source is authoritative, current or sufficient to support a claim.

- **Original acceptance:** Preserve the separate opinions and linked docket, exact reporter text, scoped authority roles, record dates, access dispositions and dated snapshot. An identity match does not change access or authorize substantive use.
- **Consolidated acceptance:** Resolve each exact identity from the pinned snapshot. The shared reporter string alone does not select an opinion. Reject swapped jurisdictions, courts, citations, roles and dates, ambiguous matches, broken docket links, and changed bytes even when decoded content would be equivalent.

<a id="pdf-page-citation-occurrence-audit"></a>

## Native PDF citation occurrence audit

Criterion `9711bcd8b29c61ce5b2b7e8a9f88a61ab23999d9735ecde31a5d7f61b92fca1e` · group `S-30003522d77028d9`. These are expected assertions for a first-party synthetic fixture, not a recorded verification run.

### Run from the checkout root

Set these PowerShell variables to trusted **existing local** paths. Use an installed Poppler `pdftotext` executable and an existing disposable scratch parent, not a system or browser profile directory. The placeholders are not discovery commands.

```powershell
$env:AIO_NATIVE_CITATION_PDF = '1'
$env:AIO_TEST_PDFTOTEXT = 'C:\trusted-tools\poppler\bin\pdftotext.exe'
$env:AIO_NATIVE_CITATION_SCRATCH = 'C:\existing-disposable-scratch'
node --test test/research-citation-verification/scripts/check-pdf-page-citation-occurrence-audit.test.mjs
```

Without opt-in the test is skipped and the native observation stays open. The test uses a fresh subdirectory, passes fixed arguments without a shell, bounds execution time and output, and removes the scratch files on completion. It runs no installer, fetches nothing, and passes only its own generated PDFs to the converter. A missing tool, extraction error, or unsupported converter behavior does not count as evidence.

### Expected assertions

- **Original —** For an authorized PDF with one unreadable page, reconcile marked occurrences to held references, keep page coverage incomplete and separate structural failures from semantic findings. The fixture is created locally for this test. The original PDF yields text from physical pages 1 and 3 and no text from the image-only physical page 2. The two `[@tiles]` markers reconcile to the held bibliography; `[@unheld]` is a structural finding on page 3, not a semantic verdict. Resolving that finding and supplying all verdicts must still leave coverage incomplete because page 2 yielded no text.
- **Consolidated —** Require distinct prose and caption verdicts for one key and invalidate the receipt after either the caption or bibliography changes. The prose occurrence of `tiles` has a recorded `supported` verdict with an exact held passage; the caption occurrence of `tiles` has a separately supplied `no-supporting-passage` verdict. Omitting the caption verdict leaves its occurrence unresolved. Re-extracting the caption-only replacement PDF or replacing only the bibliography bytes independently makes the old receipt stale; no old semantic verdicts replay.

The local adapter takes exact PDF bytes plus a caller-held output slot for each physical page; it does not open PDFs or discover their page counts. It pins the PDF, raw per-page outputs, bibliography, and verdict-bound source bytes. Locations describe lines and columns in extracted text, not visual positions. The adapter reuses the held citation worklist and receipt checks for individual `[@key]` markers and `Caption: ` lines. The supplied semantic verdicts test recording and replay; text extraction and literal passage matching do not establish entailment.

Still open: handling of arbitrary or real manuscripts and authorization for them, OCR and recovery of unreadable content, unmarked citations and general PDF layout/reading order, human semantic or submission review, and actual visual or assistive-technology results. A successful no-text extraction does not establish that a page is blank or unreadable to a person.

<a id="static-revision-citation-review"></a>

## Static citation review for held revisions

Run the shared fictional fixture from the checkout root with `node --test test/research-citation-verification/static-revision-citation-review.test.mjs`. This is a local replay of recorded decisions, not a sign-off. No compiler, provider, or external lookup is used.

### Reconcile citation occurrences

Use `auditStaticCitations` from `skills/research-citation-verification/scripts/check-static-revision-citation-review.mjs`. Supply held UTF-8 `Buffer`s (at most 64 KiB each) for `tex` and `bibliography`. This is for normalized excerpts: ordinary text with literal `\cite{key1, key2}` markers and optionally a whole-line `\caption{…}` wrapper; no TeX comments, preamble, other macros, or includes. The existing owner worklist validates the distinct single-line BibTeX records. Unsupported syntax calls for a different review, not a clean bill of health.

- Read every key occurrence separately, with a 1-based line and UTF-16 column at the key. Missing keys are occurrence-specific; orphan entries are listed once per bibliography key unused in the supplied TeX excerpt. Do not infer whole-manuscript coverage from the excerpt.
- If reviewing parallel Markdown, supply `markdown` and explicit `pairs` (`{ markdownLine, texLine }`, one-to-one). Normalize to plain single-sentence lines with standalone `[@key]` markers. The helper compares key multisets only for the paired lines; it neither aligns drafts nor judges sentence equivalence. Review every intended pair on the current revisions. A relocated citation can create mismatches at both the old and new lines.
- Supply a separate `claimReview` (`{ draftSha256, rows: [{ line, sentence }] }`) for lines already identified as factual assertions. A row must quote the complete exact line. An annotated line with no marker is reported separately from missing/orphaned keys and mismatches. An unannotated sentence is unassessed; a marker is not support. Apply no citation quota.

### Review, then propose

`reviewRecordedRepair` compares an `approval` (`{ draftSha256, bibliographySha256, finding, recordId }`) to fresh structural findings. `finding` must identify the exact code, occurrence or bibliography ID, and reference. An earlier record never clears the current finding: a digest change calls for rechecking, and even a current approval does not apply a repair or prove reviewer authority.

For a proposed Markdown replacement or its passage evidence, follow the [occurrence receipt procedure](#occurrence-receipt). That procedure is separate from the TeX structural repair check above.

### Import recorded identity status without regenerating references

`importIdentityDecision` takes the held `bibliography`, a `sidecar` (`{ bibliographySha256, rows: [{ key, status }] }`), and one held `decision` (`{ bibliographySha256, key, from, to, recordId }`). Supply one row per key: `checked`, `ambiguous`, or `offline`. A recorded decision can move the named `ambiguous` or `offline` row to `checked` when the digest and prior state match. The returned sidecar preserves the other rows and the bibliography digest; the function does not write bibliography bytes. `checked` imports a recorded identity outcome, not proof of identity or passage support.

### Scope left open

The replay uses only fictional normalized text, not an authorized PDF with an unreadable page. PDF occurrence extraction and incomplete page coverage remain untested. A native review would need the exact authorized PDF, page-level extraction and coverage evidence, and separate structural and semantic dispositions for inspected occurrences. The replay does not establish actual human approval or actual identity verification.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Held citation audit](#held-citation-metadata-and-provenance)
- [Held citation audit replay](#held-citation-occurrence-receipts-and-source-chains)
- [Static citation review for held revisions](#static-revision-citation-review)
- [Native PDF citation occurrence audit](#pdf-page-citation-occurrence-audit)
