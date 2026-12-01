# research-bibliography-management references

Worked examples and method guides for the research-bibliography-management skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="authority-freshness-and-interchange-replay"></a>

## Replay held bibliography decisions

These local checks use fictional inputs. They do not verify a real identity, resolve an affiliation, sync a collection, or perform a new review. An evidence locator or decision is a supplied observation, not proof that the underlying source was authenticated. Keep the inputs and the byte pins alongside any receipts.

From the source checkout, run both sets of fixture checks with Node 22 or newer:

```sh
node --test test/research-bibliography-management/scripts/check-authority-freshness-and-interchange-replay.test.mjs
```

### Authority crosswalk

Import `replayAuthority(bytes, sha256)` from `scripts/check-authority-freshness-and-interchange-replay.mjs`. The helper takes bytes rather than paths. Use compact UTF-8 JSON as serialized by `JSON.stringify`, plus one LF, up to 64 KiB. The exact top-level members are `schemaVersion: 1`, `persons` (`{id,name}`), and `claims`. Use stable `fixture:` person and subject IDs. Each claim has `kind`, `subject`, literal `raw` text, `month` (`YYYY-MM` for `affiliation`, otherwise `null`), `candidates`, and `decision`. A candidate has `id` and `evidence`, an array of `fixture:source#anchor` locators. Candidate IDs are fixture ROR IDs (`fixture-ror:`) for `organization` and `affiliation`, fixture ORCIDs (`fixture-orcid:`) for `orcid`, and declared person IDs for `work`.

- Keep a parent and hospital as separate candidate IDs; a raw abbreviation can name both without accepting either.
- Supply `null` for no decision. A fixture decision `{id,evidence,record}` must identify an exact candidate and one of that candidate's evidence locators, plus a separate decision locator. Competing evidenced candidates in the same claim block the decision; the same ORCID cannot be bound to two people.
- Distinguish `recorded-match`, `source-supported` without a recorded decision, `conflict`, `unresolved` candidates without evidence, and `absent` candidates. Keep original labels, dates, candidate IDs, and locators in all observations. `exportLinks` contains only exact work-to-person bindings with a supplied decision. The helper neither infers links from names or titles nor renders an export file.

### Collection freshness

Use `reviewExportFreshness(exportBytes, exportSha256, currentBytes, currentSha256)` on two pinned compact JSON snapshots. Each records `schemaVersion: 1`, the same `collectionId` (`fixture:`), increasing integer `revision`, `settings`, and up to 512 `items` of `{itemId,citationKey}`. The supported recorded settings are `format` (`bibtex` or `ris`), `includeNotes`, and `useJournalAbbreviations` (booleans). These are fixture fields, not a reference manager's full configuration schema.

Membership compares item IDs rather than citation keys or row order. A newly added item can reuse the departed item's key without hiding the membership change. The report lists settings and surviving-item key changes separately; collision groups identify both exact and case-folded key collisions without changing stored spelling. No re-export is triggered.

### Interchange and static key parity

Before handing off the paired BibTeX and RIS drafts, run `reviewInterchangeParticles(bytes, sha256)` on the exact compact worklist bytes. The particle check looks only for `non-dropping-particle` on `bibtex.authors` in the pair's family/given subset. `withhold-pair` identifies the affected record, key, author position, and literal value. Do not delete or fold the particle into another field to make the checks pass. `no-particle-findings` is not general export readiness. Use the existing export and round-trip checks for both formats to inspect field fidelity and the common key crosswalk. A returned author field missing literal text is a mismatch, not a replacement for the held record.

For a tiny fixed draft of plain UTF-8 prose and inline `\cite{Key, OtherKey}` only, `recordStaticDraftCitations(bytes, sha256)` produces a version 1 usage manifest and the exact draft digest. It refuses comments, other TeX commands, and nested or malformed citations. For a general manuscript, supply a separately reviewed usage manifest instead. Pass the pinned manifest and the successful pinned BibTeX round-trip receipt to the existing `citation-key-preflight.mjs manifest` command. It distinguishes blocking missing citations from informational unused bibliography entries. Replay the exact BibTeX with the accent and case protection intact; neither key parity nor field fidelity checks compiler behavior or claim support.

<a id="bibliography-append-preview"></a>

## Preview a bibliography append

Run the preview against a held bibliography and an incoming reviewed worklist. Supply the lowercase SHA-256 of each file from review time; a pin covers the file's exact bytes, not a reserialized copy.

```sh
node scripts/check-bibliography-append-preview.mjs existing.bib BIB_SHA256 incoming.json INCOMING_SHA256
```

The existing file must use the local reviewed `article`/`misc` BibTeX subset, with a title, author, year, and `Version:` note for each entry, and a journal for each article. The incoming file uses the version 1 [reviewed BibTeX worklist](SKILL.md#export-a-checked-bibtex-draft) shape. Include the source digest and locator for each emitted field, including `pages` when supplied. The checker also accepts optional `id`, `key`, and `type` provenance. Both inputs must be regular local UTF-8 files no larger than 256 KiB; the existing file can contain up to 512 entries and the incoming worklist 1–64 rows.

Read `decisions` in incoming row order:

- `skip-exact-duplicate`: the normalized DOI and literal version match, and the retained entry already represents each supplied incoming field. The decision keeps the full incoming row, including its original key, page range, and field provenance. No original is rewritten.
- `unresolved`: a different version, conflicting identifiers, multiple possible originals, PMID-only linkage, or incoming fields that would not survive a skip. Exact DOI/PMID links are checked as a group, so a conflict cannot be hidden by first matching one member. The receipt retains every affected incoming row; none enters the append proposals.
- `propose-append`: the receipt keeps the reviewed `record` untouched and gives the proposed literal key separately in `citationKey`. If the requested key is occupied, the checker tries `-2`, `-3`, and so on, truncating the stem only as needed to stay within 96 characters. It reserves existing and requested spellings case-insensitively when generating suffixes. `combinedKeys` lists the existing keys and the proposals; it does not include skipped or unresolved keys a second time.

Exit `0` means `preview-ready`; exit `1` means `preview-with-unresolved`, not permission to append. Exit `2` means a pin, input, or local check failed and no receipt was produced. The script checks both originals again before emitting JSON to stdout. It creates no files and does not emit a merged `.bib`, call a provider, authenticate source pointers, or decide whether records without matching identifiers describe the same work. Keep the receipt private if its input rows or source locators are private.

<a id="bibtex-repair"></a>

## Diagnose problems in a held BibTeX draft

Run from the repository root:

```sh
node skills/research-bibliography-management/scripts/check-bibtex-repair.mjs returned.bib
```

The checker reads one local file and prints a JSON report to stdout. It does not edit the input, generate repaired BibTeX, choose a replacement key, or merge entries. If you save the report, use a **different** filename; shell redirection to the input would overwrite it before Node starts.

| Exit | Meaning |
| --- | --- |
| `0` | `no-findings`: the supplied draft passed this limited syntax and key scan. |
| `1` | `needs-review`: the report lists findings. When `scanComplete` is false, the findings cover only the inspected prefix. |
| `2` | Input or usage refused; stderr explains why and there is no report. |

### Read the evidence

`bibtexSha256` identifies the exact bytes read, including their original line endings. Findings appear in source order. `field` is a supported BibTeX field name, `citationKey`, or `entry`. `at` gives a 1-based line and UTF-16 column in that file. A missing field brace points to the expected opening position or the unclosed value's opening brace; an extra brace points to the surplus delimiter. An unclosed entry also gives its `opening` position.

For example, this draft yields `malformed-braces` at the first `title` and `duplicate-literal-key` at the second `Lantern` header. The duplicate finding's `first` locator points to the first spelling. If the second header says `lantern`, it yields `citation-key-case-collision` instead: the two spellings are not literal duplicates.

```bibtex
@misc{Lantern,
  title = {{Paper lantern},
}
@misc{Lantern,
  title = {{Snow lantern}},
}
```

The scanner can continue after an error confined to a recognized field line or an isolated surplus closing brace. Entry recovery depends on separate line boundaries: if a header-like line appears before the current entry terminates, or an unrecognized line makes the boundary uncertain, the scan stops instead of guessing which entries follow. `entryCount` counts recognized headers, not valid or complete records. Review the located source lines in a copy and rerun the checker; keep the original and its report for comparison.

### Limits

- Use a regular local UTF-8 file without a BOM, up to 20 MiB, with LF or CRLF. The scanner stops at 512 recognized entries or before the next line after 2,048 findings have accumulated; a limit marker says when the remainder was not inspected.
- The reviewed format is `@article{Key,` or `@misc{Key,` on its own line, one field per line as `  field = {value},` (two leading spaces), and a standalone `}`. Empty lines are permitted between entries. Supported fields are `title`, `author`, `editor`, `year`, `note` (`Version: …`), `journal`, `volume`, `number`, `pages`, `doi`, and `pmid`. Values use the reviewed export's literal escapes, optional title protection braces, and `{Family}, {Given}` name lists. The scan does not check that all expected fields are present.
- Comments, directives such as `@string` and `@preamble`, quoted or bare values, concatenation, multiline values, parenthesized entries, other types and fields, and arbitrary TeX commands are unsupported. The scanner does not run TeX. Its brace evidence is relative to the reviewed line format, not a diagnosis of arbitrary BibTeX.
- A clean report does not show that this file came from the intended worklist or preserved its values. Use the [pinned BibTeX round trip](SKILL.md#check-a-local-bibtex-round-trip) for that comparison. Resolve DOI and version conflicts separately. Neither check authenticates metadata nor assesses whether a citation supports a claim.

<a id="bilingual-bibliography-preview"></a>

## Bilingual bibliography preview

From the repository root, run:

```sh
node skills/research-bibliography-management/scripts/check-bilingual-bibliography-preview.mjs
```

The checker verifies the SHA-256 of this file before reading the fixture and prints a JSON preview. It takes no arguments and makes no changes. The records below are invented Chinese import examples in a CNKI-style scenario, not a CNKI export or real citations. Their English titles and romanized names are supplied, reviewed fixture values; the checker does not generate or correct them.

Read `reviewedRecords` in import order and each `authors` array in byline order. `nameOrder` describes the order within each displayed name. The first two records contain distinct original-script names both supplied as “Li Ming”. Both records remain in the preview under separate exact identities; the collision is informational. The proposed overwrite targets the first record with the second record's data. Their identities differ, so `overwritePreview.status` is `blocked`, even though a romanized name matches. A successful checker run emits the preview, including that blocked proposal; it does not apply any update or export to a provider.

```json
{
  "schemaVersion": 1,
  "kind": "synthetic-cnki-style-bilingual-import",
  "records": [
    {
      "recordId": "fixture-row-01",
      "identity": "synthetic-work-A",
      "title": { "original": "纸桥的夜间测量", "translation": "Nighttime Measurements of a Paper Bridge" },
      "authors": [
        { "original": "李明", "transliteration": "Li Ming", "nameOrder": "family-given" },
        { "original": "陈岚", "transliteration": "Chen Lan", "nameOrder": "family-given" }
      ]
    },
    {
      "recordId": "fixture-row-02",
      "identity": "synthetic-work-B",
      "title": { "original": "盐纸的折痕图谱", "translation": "An Atlas of Creases in Salt Paper" },
      "authors": [
        { "original": "黎鸣", "transliteration": "Li Ming", "nameOrder": "family-given" },
        { "original": "白桐", "transliteration": "Bai Tong", "nameOrder": "family-given" }
      ]
    },
    {
      "recordId": "fixture-row-03",
      "identity": "synthetic-work-C",
      "title": { "original": "雨后木纹记录", "translation": "A Record of Wood Grain After Rain" },
      "authors": [
        { "original": "周宁", "transliteration": "Zhou Ning", "nameOrder": "family-given" }
      ]
    }
  ],
  "proposedOverwrite": { "targetRecordId": "fixture-row-01", "incomingRecordId": "fixture-row-02" }
}
```

<a id="citation-style-conversion"></a>

## Convert citations between styles

Convert from structured records, never by rewriting formatted references. Formatted text loses information (given names, issue numbers, DOIs) that a style may need.

### Procedure

1. **Start from the normalized records** (CSL-JSON, RIS, or BibTeX) kept by this skill, at an exact revision. If only formatted references exist, parse them into records first and mark parsed fields as unverified.
2. **Name the target style exactly**, with its edition or the venue's style file (for example APA 7th edition, Chicago author-date 17th edition, IEEE, Vancouver, MLA 9th edition, or a venue CSL file at a recorded version).
3. **Check required fields for that style** before formatting. Common gaps:

   | Style family | Often-missing fields |
   |---|---|
   | Author-date (APA, Chicago author-date) | Full publication date for preprints and web sources; DOI |
   | Numeric (IEEE, Vancouver) | Abbreviated journal titles; page ranges or article numbers |
   | Author-page (MLA) | Container titles; access dates for web sources |

4. **Format with a citation processor** and the named style file. Do not hand-format.
5. **Update in-text citations together with the reference list.** Author-date and numeric styles differ in in-text form and in list order; numeric styles also renumber by first citation.
6. **Verify the result**: every in-text citation resolves to one entry, every entry is cited, ordering follows the style, and identifiers (DOI, PMID, arXiv ID) survive the conversion.

### Record

Keep the source record revision, the target style and its version, fields added or corrected, and the verification results. Citation content checks (does the source support the sentence?) remain with `research-citation-verification`.

<a id="duplicate-membership-preview"></a>

## Preview duplicate collection memberships

Compare two separately held, normalized exports from the same library. The check proposes a single work with the union of both records' collection links, but never chooses a surviving item or changes either original. It does not read native export formats, contact a provider, follow collection links, or open attachments.

### Run the synthetic example

From the skill directory, save the following as `left.json` and `right.json` in a local scratch directory or the working directory. Each block is one UTF-8 line followed by a single LF, with no BOM. The identifiers are fabricated.

`left.json`:

```json
{"schemaVersion":1,"libraryKey":"synthetic-library","itemKey":"item-a","identity":{"doi":"10.0000/example-work","version":{"kind":"version-of-record","revision":1}},"citationKey":"example2025","exportOutcome":{"status":"exported","citationKey":"exampleOld"},"collectionKeys":["methods"],"attachments":[{"attachmentKey":"pdf-a","status":"listed"}]}
```

`right.json`:

```json
{"schemaVersion":1,"libraryKey":"synthetic-library","itemKey":"item-b","identity":{"doi":"10.0000/example-work","version":{"kind":"version-of-record","revision":1}},"citationKey":"example2025","exportOutcome":{"status":"failed"},"collectionKeys":["reading"],"attachments":[{"attachmentKey":"pdf-b","status":"missing"}]}
```

```sh
node scripts/check-duplicate-membership-preview.mjs left.json 27021874f71afd1e5e95e2c6ab2b4cc600517cddc617fa4246f22ccf40bc6161 right.json 787988e4524e2cc738f18ef4267388376f4f8c6ab4588f6082944135696f8db8
```

Expect `proposal-only`, one `proposedWork`, and two links: `methods` from `item-a` and `reading` from `item-b`. The receipt separately flags a stale key for `item-a`, the reported missing attachment `pdf-b`, and `item-b`'s failed export. A `listed` attachment is only an entry in the supplied record, not evidence that a file exists. The recorded failure does not remove the known collection link or establish that the export succeeded.

### Review the receipt

- Supply an independent lowercase SHA-256 pin for each exact reviewed file. Changes to whitespace, line endings, or encoding invalidate the pin. Use trusted local regular files (not remote or network-mounted paths), at most 32 KiB each. JSON must use strict UTF-8 without BOM and have no duplicate members or extra fields. Collection and attachment lists each accept at most 64 unique keys; keys are case-sensitive opaque tokens of at most 96 ASCII letters, digits, dots, underscores, or hyphens, starting with a letter or digit.
- A proposal requires distinct item keys in the same library, the same canonical bare lowercase DOI (restricted ASCII subset), and an exact version kind and positive safe integer revision written without a decimal point or exponent. Allowed kinds are `preprint`, `accepted-manuscript`, `version-of-record`, and `correction`. Use `null` for an undeclared DOI or version; do not guess one. A disagreement or missing identity returns `identity-unresolved`, keeps both input memberships visible, and produces no proposal. No fuzzy or title-only matching is attempted.
- `citationKey` is the expected key from the held record. `exportOutcome` records either `exported` with the observed `citationKey` or `failed` with no key. Attachment entries use `listed` or `missing` and contain no paths. The receipt pins each input and retains the source item keys for shared and unique links.
- Exit 0 means a receipt was generated, not that the findings were resolved or a merge is ready. Invalid input exits 1 with a diagnostic and no receipt. Resolve discrepancies with the owner of the source records before taking any separately authorized action. This preview validates neither live membership nor attachment contents and has no apply step.

From a source checkout root, run `node --test test/research-bibliography-management/scripts/check-duplicate-membership-preview.test.mjs` to replay the example, check the input bytes before and after the preview, and exercise conflict and rejection cases.

<a id="edition-specific-page-evidence"></a>

## Edition-specific page evidence

A shared work ID does not make editions interchangeable. Cite a page only for the edition whose copy was checked. Record an analog holding as a holding, not as retrieved full text or passage evidence.

### Replay the synthetic check

From the repository root, run the focused test with an explicitly selected local Node.js installation:

```sh
node --test test/research-bibliography-management/scripts/check-edition-specific-page-evidence.test.mjs
```

The test pins the exact UTF-8 bytes of a version 1 metadata snapshot (maximum 4,096 bytes). In the fixture, two synthetic ISBN-like edition IDs belong to `synthetic-work:cedar`:

- `synthetic-isbn:9780000000019`: Full text is recorded as retrieved. The page report is for physical page 7 (one-based), printed label `iii`.
- `synthetic-isbn:9780000000026`: The analog holding is recorded as `not-retrieved`. It has no page anchor, even though it belongs to the same work.

### When to attach an anchor

The checker takes the snapshot bytes, an independently recorded SHA-256 pin, and a request with an exact edition ID and physical page number. Attach the page report only when the requested edition is listed, has a full-text record, and matches both the report's edition ID and its source digest. The physical page must also match. Keep the printed label separate from the physical page, and keep the page-text digest separate from the source digest.

If the edition is unlisted, its text was not retrieved, or the report does not match the edition, source, or page, leave `pageEvidence` empty (`null`). Do not substitute another edition or present an unchecked page as verified. Invalid or unpinned input produces no result. A `retrieved` status describes the retrieval record; it does not mean the requested page was checked.

This is an offline metadata replay. The source and page-text digests in the fixture stand in for evidence; the replay does not open a document, verify a printed label or passage, query a catalog, or retrieve full text. For real material, verify the copy and page before recording the corresponding IDs, locators, and digests.

<a id="held-bibliography-evidence-preview"></a>

## Preview and reconcile held bibliography evidence

Use the [local helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-held-bibliography-evidence-preview.mjs) to build a review worklist without altering source files or a bibliography library. It accepts held data in memory and returns a preview or a selected structured record set. The source-checkout focused tests contain a fictional catalog, saved replies, and a generated two-page PDF. Run them from the repository root:

```sh
node --test test/research-bibliography-management/scripts/check-held-bibliography-evidence-preview.test.mjs
```

### Raw references and BibTeX

- `previewReferences({ text, locator, catalog, reviews })` accepts one citation per nonempty line: an optional `[key]`, `Family, Given. "Title"`, optional `In: Container;`, and a parenthesized year or pair such as `(2022 / 2023)`. Catalog entries supply `id`, `title`, `year`, and `locator`, plus optional `doi` and `publisher`. The helper compares normalized title and year, exposes candidates with catalog locators, and retains the literal line, input hash, and field spans. Spans are half-open UTF-16 offsets: row spans index `text`, and field spans index the literal row. `syntax-only` means a field was parsed, not that it was verified.
- Review decisions are keyed by one-based source line. `candidateId` selects an eligible candidate; competing years also require `resolvedYear` consistent with that candidate. Use `enrichmentCandidateId` to record a reviewed proposal while a year is still disputed; this does not resolve the row. The supplied citation key is never approval. Only accepted rows appear in `reviewedExport`, which is an in-memory record set, not a publication-ready bibliography.
- `previewBibtexMerge([{ locator, text }, { locator, text }])` combines two held exports into a worklist without deduplicating or renaming records. It preserves both complete inputs and hashes. Inspect review rows for title/year-only matches without DOI and reused keys that may identify distinct works. The helper handles a flat braced subset of `article`, `misc`, and `incollection`; macros, nested braces, and unsupported layouts fail rather than being repaired. Keep the originals and do not export pending records from this preview.

### Saved DOI replies and PDF preview

- `replayDoiLookups([{ doi, locator, text }, …])` reads locally saved JSON envelopes. Supply `httpStatus` and, on success, `body.status: "ok"` plus a `body.message` with a matching `DOI`. Held `funder` and `reference` arrays are replayed with source digests and JSON pointers. A present empty array is different from an omitted field. A failed lookup leaves references unknown. None of these results proves whether the work itself has references.
- `previewHeldPdf({ bytes, manifest, catalog, pageReviews })` requires a PDF `Buffer`, an exact SHA-256 pin, a source locator and a permission-record label. `pageReviews` maps one-based page numbers to the same line-review format as raw references. The helper extracts literal text from the fixture's LF-only ASCII PDF 1.4 layout with two pages and fixed uncompressed text streams. Results keep page and line locators for reviewed, ambiguous and unreadable citation rows. It returns a preview only and has no library-write interface. The supplied permission label is logged, not authenticated; establish permission separately before using a held file. Other layouts, images or OCR, native Zotero handoffs and live Crossref lookups are not supported by this helper.

<a id="held-bibliography-exception-replay"></a>

## Replay local bibliography exceptions

Use the [replay module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-held-bibliography-exception-replay.mjs) with held fictional records. It never reads a provider, opens vault paths, or runs TeX. From the source checkout root, run:

```sh
node --test test/research-bibliography-management/held-bibliography-exception-replay.test.mjs
```

### Preview a vault relocation

`previewVault(items, snapshot)` extends the [attachment preview](#note-creation-and-attachment-relocation-preview). Supply its item rows and a `Map` of held path labels to byte arrays. Include all UTF-8 notes in the inventory, even when they are not being moved or created. It scans for literal `[[incoming/dune.txt]]` and `[[archive/dune.txt]]` tokens; it is not a Markdown or Obsidian parser and does not interpret aliases, relative note names, anchors, or code blocks. A target is reported as `stale-wikilink` if already absent or if the preview proposes moving it away. Each finding gives the note label, 1-based line and UTF-16 column, and the SHA-256 of the note bytes. An occupied destination blocks the move, and a note already present is not overwritten. Invalid UTF-8 in the note inventory refuses link scanning rather than guessing.

Keep the proposal and its inverse together. The link finding is not a proposed note edit. When reviewing a later snapshot, supply the reflected attachment labels and note bytes; a move no longer appears once reflected, but a still-stale link remains visible. Neither replay authorizes or performs a file operation.

### Crosswalk held authority assertions

The three metadata replays below accept bytes, not filenames. Use compact UTF-8 JSON plus one LF (the bytes of `JSON.stringify(value) + '\n'`) and pin their exact SHA-256 at intake. Inputs over 32 KiB, changed pins, and inputs outside the stated fields are refused. Use fictional `synthetic:<token>` IDs (lowercase ASCII letters, digits or hyphens, 1–40 characters after the colon). The returned `snapshotSha256` identifies the snapshot; a pin does not authenticate its sources.

`reviewAuthority(bytes, sha256)` takes `{ entities, assertions, queries }`:

- Entity rows are `{ id, kind, name }`, with `kind` one of `person`, `university`, or `hospital`.
- Assertion rows are `{ source, locator, label, entityId, reason }`. A source and locator together identify one held assertion. Keep conflicting sources separate, even if the literal names are identical.
- Query rows are `{ id, label, anchor }`. Use `null` or an exact `{ source, locator, entityId }` pointing to an assertion for that label. A single candidate is accepted **within the snapshot** only when an anchor and a differently labeled source both assert the exact same mapping. Multiple candidate IDs always remain ambiguous. The receipt retains the source reasons instead of collapsing names or inferring a match for an unlisted variant.

Do not convert a crosswalk into an authorship decision. Use the separate [same-name author binding replay](#same-name-author-work-binding) to retain conflicting dated affiliations and withhold exact work/person pairs without a held approval. The fixture tests withholding with no approvals; it does not simulate a reviewer approving a link.

### Separate edition identity from passage evidence

`reviewEditionHoldings(bytes, sha256, request)` takes snapshot `{ workId, catalog, editions, holdings }`. Edition rows `{ isbn, pages, locator }` describe two or more distinct editions of that work. `isbn` is `synthetic-isbn:` followed by 13 digits (not a real ISBN); `pages` is a reported page count, not a reviewed passage. Holding rows `{ isbn, locator }` list only the editions actually present in the frozen, named inventory. Supply `{ requestedIsbn, candidateIsbn, page }` as the request; page is a one-based integer from 1 to 10,000.

`unavailable-in-snapshot` is scoped to that inventory. The checker returns `edition-mismatch` rather than substituting the candidate ISBN, even when that candidate is held. The same ISBN still gives `page-not-verified`, not passage evidence. See the [edition-specific page replay](#edition-specific-page-evidence) for checking a separately held page report.

### Keep competing variant attributions

`reviewVariants(bytes, sha256)` takes `{ variants, queries }`. Each variant `{ id, title, attributions }` has its own ID and one or more `{ name, source, locator }` claims. Keep all source claims and do not merge variants on title alone. A query row is `{ id, scope, source, locator, outcome, variantIds, diagnostic }`. For `completed`, supply an array of known variant IDs (empty only for no match in that scope) and a `null` diagnostic. For `failed`, use `null` variant IDs and the recorded diagnostic. A failed query cannot be interpreted as a successful empty result.

### TeX diagnosis needs recorded build evidence

[Citation-key preflight](SKILL.md#preflight-citation-keys-against-a-held-bibliography) checks key presence, not backend/style compatibility. To assess that distinction, use the [TeX log review procedure](#keep-tex-backend-diagnosis-separate). Save the source/configuration, style, bibliography and complete recorded diagnostics for each frozen variant and record the SHA-256 of each exact input and log. An undefined-citation warning alone cannot distinguish an absent entry from an earlier backend error. This checkout exercise does not include the paired build evidence and neither runs a compile nor changes the configured backend.

<a id="held-collection-keys"></a>

## Check held collection keys

Use `check-held-collection-keys.mjs` to compare a held collection selection with a held Better BibTeX item-to-citation-key snapshot. The checker retains one work per exact item key, plus a separate link for each selected collection membership. It does not contact a provider, execute evidence, sync collections, or write either input.

### Prepare two local snapshots

Use one library and the same selected cohort in both snapshots. Save the selected item keys, expected citation keys, and collection memberships independently of the export. In a separate file, record the literal item-to-citation-key pairs from the held export, plus any explicit per-item failures from that export attempt. Do not infer pairs from titles, copy expected keys into missing export rows, or record an item as failed without an explicit failure record.

The checker accepts the following version 1 JSON shapes. The export shape is a local key-map record, **not** a native Better BibTeX JSON or `.bib` parser. If the held material does not establish an item-to-key pair, the checker cannot verify it.

Selected-item snapshot (synthetic):

```json
{
  "schemaVersion": 1,
  "collections": [
    {"collectionKey": "Draft", "items": [{"itemKey": "ItemA", "citationKey": "Atlas:2025"}]},
    {"collectionKey": "Reading", "items": [{"itemKey": "ItemA", "citationKey": "Atlas:2025"}]}
  ]
}
```

Export snapshot (synthetic):

```json
{
  "schemaVersion": 1,
  "entries": [{"itemKey": "ItemA", "citationKey": "Atlas:2025"}],
  "failures": []
}
```

From the repository root, pass the independently recorded lowercase SHA-256 digest for each file, replacing the two pin placeholders:

```sh
node skills/research-bibliography-management/scripts/check-held-collection-keys.mjs selected.json SELECTED_SHA256 export.json EXPORT_SHA256
```

Pins apply to exact file bytes, including whitespace and newline style. Use regular files on trusted local storage. Each input may be at most 1 MiB of UTF-8 JSON. The checker accepts at most 128 collections, 512 distinct selected items, 4,096 memberships, and 512 export outcomes. IDs are case-sensitive ASCII tokens up to 96 characters: item and collection keys start with a letter or digit and can also contain `.`, `_`, and `-`; citation keys start with a letter and can also contain digits, `:`, `_`, and `-`. Duplicate JSON members, repeated memberships, conflicting item mappings, and duplicate or case-colliding citation keys within a snapshot are rejected.

### Read the result

- Exit `0` (`passed`): exact item/key pairs match. The example has one `works` row, two `memberships` rows, and one `matched` row.
- Exit `1` (`blocked`): the checker writes a report with findings. `stale-export-key` means the same exact item key has a different citation key, including a case-only change. `failed-item` requires an explicit `failures` entry. `omitted-item` means the selected item appears in neither export list. An unselected entry or failure is reported separately; a matching citation key on a different item never matches.
- Exit `2`: inputs or pins are invalid; no JSON report is emitted.

A pass checks only the recorded selection and export crosswalk. It does not establish library completeness, validate a native export, or prove that a provider operation succeeded.

<a id="held-collection-retrieval"></a>

## Report held collection retrieval

Use `check-held-collection-retrieval.mjs` to see which requested items appear in a held retrieval attempt and which still need attention. It replays the [held collection key check](#held-collection-keys) on the same two local version 1 snapshots. It does not retrieve anything, contact a provider, write either snapshot, or establish collection or library coverage.

### Replay a three-item example

Save this synthetic selection as `selected.json`. `Local01` belongs to two collections but counts as one requested item.

```json
{
  "schemaVersion": 1,
  "collections": [
    {"collectionKey": "Review", "items": [
      {"itemKey": "Local01", "citationKey": "Reed:2031"},
      {"itemKey": "Local02", "citationKey": "Loom:2032"},
      {"itemKey": "Local03", "citationKey": "Flint:2033"}
    ]},
    {"collectionKey": "Followup", "items": [
      {"itemKey": "Local01", "citationKey": "Reed:2031"}
    ]}
  ]
}
```

Save the recorded outcomes as `export.json`. An item belongs in `failures` only if there is an explicit failure in the held evidence. If neither outcome list mentions an item, leave it out of both.

```json
{
  "schemaVersion": 1,
  "entries": [
    {"itemKey": "Local01", "citationKey": "Reed:2031"},
    {"itemKey": "Local02", "citationKey": "Loom:2032"}
  ],
  "failures": [{"itemKey": "Local03"}]
}
```

From the repository root, replace each pin placeholder with the independently recorded lowercase SHA-256 digest of that file's exact bytes:

```sh
node skills/research-bibliography-management/scripts/check-held-collection-retrieval.mjs selected.json SELECTED_SHA256 export.json EXPORT_SHA256
```

Use regular files on trusted local storage. The key checker enforces the same input limits and rejects duplicate or ambiguous keys. The reporter also bounds the replay to 15 seconds and 4 MiB per output stream.

### Read the report

The example emits `status: "partial"` with `counts: {"requested":3,"retrieved":2,"failed":1,"omitted":0}` and `pending: [{"itemKey":"Local03","reason":"failed"}]`. Removing the failure row instead puts `Local03` in `pending` with reason `omitted`. The pending list is only a report: no retry or state change happens.

Counts are for distinct exact item keys in the request. A stale citation key still counts as a retrieved item, but remains a crosswalk finding and is not in `matched`. Unrequested entries and failures remain findings but do not affect counts or generate pending requests. The report retains both exact-byte pins, the selected works and membership links, the exact matches, and the key checker's findings.

- Exit `0`, `recorded`: no findings in these snapshots. This is not a coverage verdict, even if all requested items were recorded as retrieved.
- Exit `1`, `partial`: at least one requested item was retrieved and at least one is still pending. `blocked`: findings exist but that mix is absent.
- Exit `2`: invalid inputs or pins, or the local replay could not complete. No JSON report is emitted.

<a id="held-doi-metadata-and-numeric-first-use"></a>

## Pinned citation and held DOI checks

Run the shared offline acceptance fixture from the checkout root:

```powershell
node --test test/research-bibliography-management/scripts/check-held-doi-metadata-and-numeric-first-use.test.mjs
```

The fixture uses fictional records. It neither resolves an identifier nor starts a renderer. It checks two independent parts of the bibliography workflow:

- [Numeric proof](references-2.md#numeric-proof)
- [Recorded metadata](#recorded-metadata-profiles-and-original-byte-limits)

### Existing citation-style replay

See [Existing citation-style replay](references-2.md#existing-citation-style-replay) for what this separate check observes and [Replay pinned citation styles](#pinned-csl-rendering-replay) for prerequisites.

<a id="held-identifier-export"></a>

## Export and replay a held DOI/PMID match

Use this offline check to turn one reviewed DOI/PMID alias match into one BibTeX entry. The [held identifier intake](#held-identifier-intake) checks the complete fixture first. The [reviewed bibliography selection](#reviewed-bibliography-selection) then exports or replays a one-row worklist. Other intake rows remain in the receipt; they are not exported or repaired.

From the skill directory, review the held fixture and pin its exact bytes. Use the exact `recordId` from `stableKeys` for the kept row, not its citation key or an alias ID. The group must have matched DOI and PMID requests, contain both observed identifiers, and contain no arXiv claim. If an arXiv version conflict is connected to the selected group, the whole group stays unresolved.

```sh
node scripts/check-held-identifier-intake.mjs held.json FIXTURE_SHA256
node scripts/check-held-identifier-export.mjs export held.json FIXTURE_SHA256 KEPT_ID
node scripts/check-held-identifier-export.mjs round-trip held.json FIXTURE_SHA256 KEPT_ID selected.bib BIBTEX_SHA256
```

1. On `selection-exported`, save the decoded `selection.bibtex` string as UTF-8, keeping its final newline. Keep the receipt and the original fixture. `intake.unresolvedIdentities` names the held rows and the reasons they were excluded. `intake.status` can be `blocked` even when the explicitly requested match exports successfully.
2. Check `sourceIds`, `fieldSources`, and `selection.keyMap`. `sourceIds` lists the kept row and its aliases; the key map has only the kept row. `fieldSources` points to the exact fixture reply for the key, type, and each emitted field. Title, authors, year, version and any journal come from the kept reply. DOI and PMID use observed canonical values from the kept reply or, if absent there, from an agreed alias. The version becomes a BibTeX `note`; missing metadata is not filled in.
3. Replay with the original fixture pin and a separate exact-byte pin for the candidate BibTeX. For the unchanged export, use `selection.bibtexSha256`. `worklistSha256` identifies the derived one-row worklist, not the full fixture. Replay checks the key and all emitted fields; it can accept a different field order in the supported syntax, but only when the candidate's bytes match its own pin. `intake.bibtexRepair.findings` distinguishes brace errors from duplicate citation keys. A well-formed candidate with changed fields fails in `selection.roundTripFindings` instead.

The source-checkout test (`node --test test/research-bibliography-management/scripts/check-held-identifier-export.test.mjs`) uses synthetic records, not citations. It exports and replays `ToyFold2028` for `mock-doi` and `mock-pmid`. The separate `held-doi` and `held-arxiv` rows share a DOI but disagree on the arXiv version; neither exports. The test pins the original fixture and the expected BibTeX independently and checks that neither input is modified.

Use regular files on a trusted local filesystem. The fixture and candidate are each capped at 1 MiB and must be UTF-8 without a BOM. The fixture must be valid version 1 intake JSON, with at most 128 records, at most eight JSON container levels, and no duplicate object keys, including escaped spellings. Exit `0` means the requested entry exported or replayed; `1` means selection or replay was blocked; `2` means an invocation, input, or local helper failed. No provider is contacted, and citation support is not assessed.

<a id="held-identifier-intake"></a>

## Check held identifier replies

Use this read-only check to reconcile a small, synthetic fixture of already recorded DOI, PMID and arXiv replies. It does not contact a provider, discover papers or check whether a paper supports a claim. It reports keys supplied in the fixture when the associated records pass intake; it does not invent keys or generate BibTeX.

```text
node skills/research-bibliography-management/scripts/check-held-identifier-intake.mjs FIXTURE.json FIXTURE_SHA256
node skills/research-bibliography-management/scripts/check-held-identifier-intake.mjs FIXTURE.json FIXTURE_SHA256 DRAFT.bib DRAFT_SHA256
```

Use SHA-256 digests of the exact reviewed bytes (64 lowercase hex digits). Use regular local files on a trusted local filesystem, not network shares or links. The fixture and optional BibTeX candidate are each limited to 1 MiB. The fixture must be UTF-8 without a BOM, with at most eight JSON container levels, no duplicate object members (including escaped spellings), and 1–128 records. Unknown fields in a record or reply are rejected.

### Fixture format

The checked-in test builds equivalent examples locally; these identifiers and metadata are illustrative, not citations.

```json
{
  "schemaVersion": 1,
  "records": [
    {
      "id": "mock-doi",
      "request": {"kind": "doi", "value": "https://doi.org/10.99999/TOY"},
      "reply": {
        "doi": "10.99999/toy",
        "key": "Toy2028",
        "type": "article",
        "title": "Optique {Σ}",
        "year": 2028,
        "version": "published",
        "authors": [{"family": "Pétale", "given": "Irène"}],
        "journal": "Toy Journal"
      }
    }
  ]
}
```

Each record has a unique local `id`, a `request` with a `kind` (`doi`, `pmid` or `arxiv`) and a string `value`, and a `reply` object or `null` for a missing reply. A reply may also contain other identifiers under `doi`, `pmid` or `arxiv`. Required metadata: `key`, `type` (`article` or `misc`), `title`, four-digit integer `year`, declared `version` (not `unspecified`), and `authors` (1–64 pairs of `family` and `given`). `journal` is required for an `article`. Do not pad missing fields with guessed values.

The check recognizes only selected identifier spellings: bare identifiers, kind prefixes and the DOI, PubMed or arXiv abstract URL forms. It does not URL-decode DOI suffixes or guess punctuation, translate one identifier kind into another, or follow links. A versioned arXiv request must match the exact returned version; a versionless arXiv identifier is held for review rather than resolved to the latest version.

### Reading the receipt

- `records` retains matched and unmatched rows, original spellings for valid identifiers and exact JSON pointers with the fixture digest for accepted fields. A missing field pointer identifies where the field was expected, not an observed value.
- `aliases` records rows grouped by exact matched identifiers and compatible metadata. An alias group may still have metadata or key findings. Identical titles alone do not establish an alias. A contradictory identifier or version anywhere in a connected group holds that group in `unresolvedIdentities`; it is not a merge decision.
- `findings` distinguishes unavailable or mismatched replies, missing or invalid fields, disagreed alias keys and keys that collide across owners after case folding. `stableKeys` includes only unaffected key assignments; it is not approval of the whole fixture. Entries are not rewritten or silently rekeyed.
- `bibtexRepair`, when requested, is the [local BibTeX diagnostic](#bibtex-repair), not a comparison of the complete candidate against the fixture. Its bounded syntax does not include arXiv `eprint` or `archivePrefix` fields. Where a named diagnostic can be mapped to one held row and one exact candidate key, its source pointer identifies the held field to inspect, not proof that the candidate was derived from it. Diagnostic findings do not change identity or key assignment. `citationSupport` is always `not-assessed`.

Exit `0` means no findings in the checked scope, `1` means the receipt contains findings or unresolved identities, and `2` means invalid or unreadable input or a diagnostic failure. Review the JSON before using any key; no file is changed by the check.

<a id="held-note-round-trip"></a>

## Check a held note round trip

Use `check-held-note-round-trip.mjs` to compare a pinned original note worklist against a pinned, already-returned worklist. It checks whether the return kept each note's text, exact page locator, and link to the same revision. A DOI is metadata, not a revision key: two revisions with the same DOI must remain separate.

### Prepare the worklists

Capture the original before interchange and the returned worklist independently from the held result. Keep the same stable local `revisionId` and `noteId` where the evidence establishes continuity. Do not derive revision IDs from DOIs, infer a locator from the publication's page range, or fill missing returned fields from the original. If a return cannot be mapped to a stable ID, this checker cannot establish continuity for that record. The worklists are local JSON records, not a native provider export format.

For example, this synthetic original has two notes on distinct revisions of a work with one DOI:

```json
{
  "schemaVersion": 1,
  "revisions": [
    {"revisionId": "kestrel-draft", "doi": "10.0000/synthetic-kestrel", "bibliographicPages": "40–52"},
    {"revisionId": "kestrel-revised", "doi": "10.0000/synthetic-kestrel", "bibliographicPages": "40–54"}
  ],
  "notes": [
    {"noteId": "margin-a", "revisionId": "kestrel-draft", "body": "Check the sample ledger.", "pageLocator": "p. 47"},
    {"noteId": "margin-b", "revisionId": "kestrel-revised", "body": "Check the revised heading.", "pageLocator": "pp. 49–50"}
  ]
}
```

The return uses the same shape and may reorder rows. `bibliographicPages` describes the revision as a whole and may be `null`; `pageLocator` points to the page or pages for a particular note. The original must contain at least one note, and every original note must have a locator. Record a lost returned locator by omitting `pageLocator` or setting it to `null`; neither passes. Values are compared as decoded JSON strings without trimming, DOI normalization, or page-range conversion. Notes must reference revisions in their own worklist.

### Run the check

From the repository root, pass independently recorded lowercase SHA-256 pins. Each pin covers the exact file bytes, including whitespace and line endings.

```sh
node skills/research-bibliography-management/scripts/check-held-note-round-trip.mjs original.json ORIGINAL_SHA256 returned.json RETURNED_SHA256
```

Use regular files on trusted local storage, not network-backed volumes or paths containing symlinks or junctions. Each UTF-8 JSON input is limited to 256 KiB, 256 revisions, 256 notes, and eight nested JSON containers. IDs are case-sensitive ASCII tokens of up to 64 characters (letters or digits first, then also `.`, `_`, `-`). DOI strings must be bare `10.` identifiers of at most 256 characters; each page field is limited to 128 characters and note text to 4,096, measured in UTF-16 code units. Unknown fields, duplicate JSON members (including equivalent escaped spellings), and duplicate revision or note IDs are invalid.

### Read the result

- Exit `0` (`passed`): all revision and note rows match by ID, regardless of row order.
- Exit `1` (`blocked`): a JSON report lists discrepancies by ID. `missing-page-locator` means the return lost the note-level locator, even if bibliographic pages are unchanged; `changed-page-locator` means it substituted different text. If a revision disappears and a surviving note now points to another retained revision with the same DOI, the report flags `missing-revision` and `merged-revision`. A missing revision without that evidence is still blocked, but not labeled a merge.
- Exit `2`: an input could not be read or failed pin or format validation; no JSON report is emitted.

The checker only reads the held files. It does not run an adapter, contact a provider, sync records, or assess whether note text supports a claim. A pass describes fidelity of the recorded worklists, not completeness of the export or correctness of its citations.

<a id="held-patent-lifecycle"></a>

## Check held patent lifecycle links

Use [`crosswalkHeldLifecycle`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-held-patent-lifecycle.mjs) on an already reviewed, decoded local worklist. Preserve the exact bytes and revision of the worklist separately so the returned JSON Pointer locators can be resolved against the same record order.

Supply a `records` array of 1–128 rows. Each row has a unique local `id`, a string `number` and one `kind`: `patent-application`, `patent-publication`, `patent-grant` or `trademark`. Supply `publicationId` only on an application with evidence for its publication link, and `grantId` only on a publication with evidence for its grant link. References must identify held records of the expected kind. Missing links stay missing, even when numbers match. Invalid fields, duplicate IDs and dangling or wrong-kind references throw instead of producing a partial result.

The result retains the records and lists each explicit typed link alongside its source-field locator. It neither queries a registry nor verifies legal status, ownership, completeness or the truth of supplied evidence. Run `node --test test/research-bibliography-management/scripts/check-held-patent-lifecycle.test.mjs` from a source checkout to replay the synthetic worklist.

<a id="held-provider-bibliography"></a>

## Check a synthetic held provider export

Use this check to map an already-held, synthetic bibliography export to the reviewed worklist, then export and replay the supported BibTeX fields locally. It does not contact a provider, fetch metadata, mutate a library, or infer a citation key. Do not use it as an importer for real provider exports.

```text
node skills/research-bibliography-management/scripts/check-held-provider-bibliography.mjs HELD_EXPORT.json HELD_EXPORT_SHA256
node --test test/research-bibliography-management/scripts/check-held-provider-bibliography.test.mjs
```

Provide the lowercase SHA-256 of the exact reviewed UTF-8 bytes, including whitespace and line endings. Use a regular file and a private temporary directory on a trusted local filesystem, not a network share or linked input. The script reads at most 128 KiB plus a one-byte size check, allows at most eight JSON container levels and 1–32 items, and rejects unknown fields, duplicate object keys (including escaped names), duplicate item IDs, malformed UTF-8, and a BOM. It does not edit the source file. Temporary worklist and BibTeX files are removed on exit from the check.

### Version 1 input

This is an invented format; the identifiers and metadata below are not citations.

```json
{
  "schemaVersion": 1,
  "kind": "synthetic-held-bibliography",
  "items": [
    {
      "itemId": "toy-prism",
      "reviewedKey": "PrismSketch2042",
      "metadata": {
        "entryType": "article",
        "displayTitle": "Paper prism {RGB} in café light",
        "issuedYear": 2042,
        "releaseVersion": "proof-1",
        "creators": [{"surname": "Flint", "forename": "Éda"}],
        "periodical": "Fictional Prism Notes",
        "doiText": "10.99999/toy-prism"
      }
    }
  ]
}
```

Use `article` or `misc`, an exact four-digit integer year, a version other than `unspecified`, and 1–16 creator name pairs. Editors, when supplied, follow the same name rules. Optional fields must be omitted rather than set to `null`; `periodical` is required for an article.

### Field lineage

Each provenance entry stores the source SHA-256 and a JSON pointer. In the table, source paths are relative to the item at `/items/<zero-based index>`; targets are relative to the corresponding worklist record. Name lists preserve order and map `surname` to `family` and `forename` to `given`. DOI text is kept exactly as supplied in the worklist; the existing identity and export tools normalize its spelling for matching and BibTeX. The title keeps its literal braces in the worklist, while the exporter escapes literal braces separately from BibTeX's enclosing braces.

| Source path | Worklist target | Provenance field |
| --- | --- | --- |
| `itemId` | `id` | `id` |
| `reviewedKey` | `bibtex.key` | `key` |
| `metadata/entryType` | `bibtex.type` | `type` |
| `metadata/displayTitle` | `title` | `title` |
| `metadata/issuedYear` | `year` | `year` |
| `metadata/releaseVersion` | `version` | `version` |
| `metadata/creators` | `bibtex.authors` | `author` |
| `metadata/editors` | `bibtex.editors` | `editor` |
| `metadata/periodical` | `bibtex.journal` | `journal` |
| `metadata/volumeLabel` | `bibtex.volume` | `volume` |
| `metadata/issueLabel` | `bibtex.number` | `number` |
| `metadata/pageRange` | `bibtex.pages` | `pages` |
| `metadata/doiText` | `doi` | `doi` |
| `metadata/pmidText` | `pmid` | `pmid` |

### Outcomes

- **`0`, `round-trip-preserved`:** Returns the mapped `worklist`, literal-safe `bibtex`, and the existing exporter's `receipt`. `worklistSha256` pins the generated worklist bytes (compact JSON, UTF-8, no trailing newline); the receipt pins those bytes and the replayed BibTeX bytes. Replay checks the local exporter’s supported field subset, not a separate provider import or TeX compiler.
- **`1`, `blocked`:** Returns findings and byte digests only. A shared DOI with different declared versions reports the affected item IDs as unresolved. The whole export is withheld, including unrelated rows: no resolved key, mapped worklist, BibTeX, or round-trip receipt. Same-version merges also block this check rather than dropping any held row. Citation keys that collide after case folding require review, not automatic rekeying.
- **`2`:** Malformed or unreadable input, a pin mismatch, or an internal check failure. No JSON result is emitted.

The check does not authenticate a provider or its evidence, establish citation support, or attest to third-party format compatibility.

<a id="native-bibliography-diagnostics"></a>

## Review native BibTeX diagnostics

Frozen packet `F-a46b6c46e970bc48`, group `S-0501b78eef774c29`, criterion `773b57e3f963b26efa62660ba34be51d0f106ba1cd46abe0147d2c732c79b356` only.

**Original:** For a pinned TeX/BibTeX fixture, distinguish wrong backend/style pairing from missing entry; record diagnostic and exact input revisions without silently switching backends.

**Consolidated:** Review recorded logs for two frozen variants of a small TeX/BibTeX fixture: one uses an incompatible configured backend/style pairing and the other has a genuinely undefined citation. Attribute the failures separately and pin input and log digests without changing the backend or claiming a new compile.

### Recorded observations

The fixtures reuse the held synthetic `refs.bib` from the submission-packaging rehearsal (`brokenInputs['refs.bib']`); only `held-key` is present. Each variant selects `\bibliographystyle{fixture}` and uses the same classic BibTeX executable. No biblatex, Biber, or alternate style was invoked to repair the incompatible build.

- **Wrong style format:** Classic BibTeX finds `fixture.bst`, but its bytes are a first-party biblatex `.bbx` style body placed in the `.bst` slot. The recorded parser diagnostic is `"\" can't start a style-file command---line 1 of file fixture.bst`, followed by the `\ProvidesFile{fixture.bbx}` source line. BibTeX exited 1 and produced an empty `.bbl`. The only requested key is present in `refs.bib`; no missing entry was diagnosed. The initial pdfLaTeX pass produced a one-page PDF but is not evidence of a successful bibliography stage. The failed pair was not rebuilt.
- **Missing entry:** The separately frozen variant uses a compatible first-party `.bst` and requests both `held-key` and `ghost-key`. BibTeX opens `refs.bib` and records `Warning--I didn't find a database entry for "ghost-key"`. It exited 0 and emitted `\bibitem{held-key}`, but no `ghost-key`. After two further passes with the same pdfLaTeX settings the held citation resolved and only `ghost-key` remained undefined. An exit of 0 is not proof that every citation resolved.

### Review or recapture

Run from the checkout root. With the three `AIO_BIB_DIAG_*` variables unset, this command reviews the two frozen BibTeX logs, compares raw SHA-256 pins against the fixture inputs and log bytes, and skips native capture. A replay pass does not claim a new compile.

```powershell
node --test test/research-bibliography-management/assets/native-bibliography-diagnostics.test.mjs
```

To explicitly opt into a fresh synthetic capture, set `AIO_BIB_DIAG_PDFLATEX` and `AIO_BIB_DIAG_BIBTEX` to the absolute paths of trusted installed MiKTeX executables and `AIO_BIB_DIAG_SCRATCH` to the absolute path of an existing local disposable scratch directory. Invoke the same checkout command with a trusted Node executable. An invalid setting when opted in, timeout, missing installed dependency, or diagnostic mismatch fails the test. The test does not auto-discover tools or install dependencies. The frozen receipt is not overwritten. Use the frozen receipt for replay of the historical bytes; a recapture need not reproduce time-dependent TeX logs or PDF hashes.

Capture used Windows, `MiKTeX-pdfTeX 4.27 (MiKTeX 26.5 NEXT)` and `MiKTeX-BibTeX 4.2 (MiKTeX 26.5 NEXT)` (processor log: `BibTeX, Version 0.99e`). Fixed child argument lists were:

```text
pdflatex --disable-installer --disable-write18 --dont-parse-first-line -interaction=nonstopmode -halt-on-error --version
bibtex --disable-installer --version
pdflatex --disable-installer --disable-write18 --dont-parse-first-line -interaction=nonstopmode -halt-on-error fixture.tex
bibtex --disable-installer fixture
```

Children run without a shell, with a 30-second timeout each. The only inherited child environment names are `SystemRoot`, `APPDATA`, `LOCALAPPDATA`, `USERPROFILE` and `PROGRAMDATA` if set; `TEMP`, `TMP` and `TMPDIR` point at the fresh scratch root. Builds start in separate empty directories under that root and are removed after capture.

### Frozen capture

`inputs` pins the three exact local source files. `outputs` pins the first TeX pass (`.aux` is itself the input to BibTeX), then the BibTeX outputs, all with SHA-256. `later` pins any subsequent TeX passes in order. Only the complete native `.blg` bytes are embedded, as base64 to preserve CRLF; other outputs are recorded digests and are not replayed. The diagnostic attribution uses the embedded log and pinned source bytes, not a fabricated receipt or a switch of backend. This is a local fixture result, not a ledger decision.

<!-- native-receipt -->
```json
{
  "wrong-style": {
    "backend": "classic BibTeX",
    "diagnosis": "incompatible-style-format",
    "inputs": {
      "fixture.tex": "2ab71b6400cd7804656640a78c32699a04554139406b6fb1539249dc1b7b1419",
      "refs.bib": "e0e196ef30b7eb33725a7ddc2ca912f3da53b7efe4e972407264a02ba5dda559",
      "fixture.bst": "ca5ce5441bb00c89166bdc48f3a37c93bf1063d0bb224de2184dc23d23c308e1"
    },
    "outputs": {
      "fixture.log": "3c87d21a7d1a86194578c9b30be4408596fa3bf2b8fd4b461b6587d8e149aa84",
      "fixture.pdf": "d51e9b1f63349a3221eaf9d9c3e89a40f3d14b236b1f0c5a32565d89fcaebfb0",
      "fixture.aux": "b7c55af85f89499ff9afbdd897bb66f88c7f5ff0c1fc274fa39d42080e947a4e",
      "fixture.blg": "18e6d3467c9414304a3a2840adc33dcaaec464527c5d85a2a29926910a544c05",
      "fixture.bbl": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    },
    "bibtexExit": 1,
    "later": [],
    "blgBase64": "VGhpcyBpcyBCaWJUZVgsIFZlcnNpb24gMC45OWUNCkNhcGFjaXR5OiBtYXhfc3RyaW5ncz0yMDAwMDAsIGhhc2hfc2l6ZT0yMDAwMDAsIGhhc2hfcHJpbWU9MTcwMDAzDQpUaGUgdG9wLWxldmVsIGF1eGlsaWFyeSBmaWxlOiBmaXh0dXJlLmF1eA0KUmVhbGxvY2F0aW5nICduYW1lX29mX2ZpbGUnIChpdGVtIHNpemU6IDEpIHRvIDggaXRlbXMuDQpUaGUgc3R5bGUgZmlsZTogZml4dHVyZS5ic3QNClJlYWxsb2NhdGluZyAnbmFtZV9vZl9maWxlJyAoaXRlbSBzaXplOiAxKSB0byA1IGl0ZW1zLg0KIlwiIGNhbid0IHN0YXJ0IGEgc3R5bGUtZmlsZSBjb21tYW5kLS0tbGluZSAxIG9mIGZpbGUgZml4dHVyZS5ic3QNCiA6IA0KIDogXFByb3ZpZGVzRmlsZXtmaXh0dXJlLmJieH1bRmljdGlvbmFsIHN0eWxlXQ0KKEVycm9yIG1heSBoYXZlIGJlZW4gb24gcHJldmlvdXMgbGluZSkNCllvdSd2ZSB1c2VkIDEgZW50cnksDQogICAgICAgICAgICAwIHdpel9kZWZpbmVkLWZ1bmN0aW9uIGxvY2F0aW9ucywNCiAgICAgICAgICAgIDg1IHN0cmluZ3Mgd2l0aCA1MDAgY2hhcmFjdGVycywNCmFuZCB0aGUgYnVpbHRfaW4gZnVuY3Rpb24tY2FsbCBjb3VudHMsIDAgaW4gYWxsLCBhcmU6DQo9IC0tIDANCj4gLS0gMA0KPCAtLSAwDQorIC0tIDANCi0gLS0gMA0KKiAtLSAwDQo6PSAtLSAwDQphZGQucGVyaW9kJCAtLSAwDQpjYWxsLnR5cGUkIC0tIDANCmNoYW5nZS5jYXNlJCAtLSAwDQpjaHIudG8uaW50JCAtLSAwDQpjaXRlJCAtLSAwDQpkdXBsaWNhdGUkIC0tIDANCmVtcHR5JCAtLSAwDQpmb3JtYXQubmFtZSQgLS0gMA0KaWYkIC0tIDANCmludC50by5jaHIkIC0tIDANCmludC50by5zdHIkIC0tIDANCm1pc3NpbmckIC0tIDANCm5ld2xpbmUkIC0tIDANCm51bS5uYW1lcyQgLS0gMA0KcG9wJCAtLSAwDQpwcmVhbWJsZSQgLS0gMA0KcHVyaWZ5JCAtLSAwDQpxdW90ZSQgLS0gMA0Kc2tpcCQgLS0gMA0Kc3RhY2skIC0tIDANCnN1YnN0cmluZyQgLS0gMA0Kc3dhcCQgLS0gMA0KdGV4dC5sZW5ndGgkIC0tIDANCnRleHQucHJlZml4JCAtLSAwDQp0b3AkIC0tIDANCnR5cGUkIC0tIDANCndhcm5pbmckIC0tIDANCndoaWxlJCAtLSAwDQp3aWR0aCQgLS0gMA0Kd3JpdGUkIC0tIDANCihUaGVyZSB3YXMgMSBlcnJvciBtZXNzYWdlKQ0K"
  },
  "missing-entry": {
    "backend": "classic BibTeX",
    "diagnosis": "missing-entry",
    "inputs": {
      "fixture.tex": "e5563453c925910cfe1e8862bce934ea4a87150fbb2a6580daec82f8e0e6c71b",
      "refs.bib": "e0e196ef30b7eb33725a7ddc2ca912f3da53b7efe4e972407264a02ba5dda559",
      "fixture.bst": "dc94d20d238a57655c717f3004a709b30903b47f78865450202f5f89b2bbcac2"
    },
    "outputs": {
      "fixture.log": "7945561e2cb0fd310d173bfe397ed54f2120014a8007351222857bb1ffc04570",
      "fixture.pdf": "3d821d5ddc4a64aa27594a4c772f759245010fc580322c2f52c67036a290beec",
      "fixture.aux": "bb601b9254991f378c6aabdcf8fd2a59b2a1ffb8248a6c7d8c0359b23ba1512e",
      "fixture.blg": "787ef91516c14344b3593d7191aa4ee9629077c639ea6e9a40b6f80ede452645",
      "fixture.bbl": "ad29f22f1b717e8ba96986dd934925042f57fe13428c0e651bf00857f246d200"
    },
    "bibtexExit": 0,
    "later": [
      {
        "fixture.log": "4853b0659e48884b03e4af4266a93de8990de4b05f1d5979115fb8c72a98ca7d",
        "fixture.pdf": "55acad265f4c5384ac94ace924fa3f992d58d14d0163cd29a81702ad2bffad4a",
        "fixture.aux": "1ab6674fe441622b1587461ce40b9f1fedf1fb1fc4ba55737c939b5e33120ca7"
      },
      {
        "fixture.log": "3e0347b78fb2158cc12c22703bfd167d9f3da6702263a514cbb3b78cfacb5229",
        "fixture.pdf": "fd40f8220fb9ca4378efdcf417582fad03a6c4656511a3f11a08d2d5311fc1f7",
        "fixture.aux": "1ab6674fe441622b1587461ce40b9f1fedf1fb1fc4ba55737c939b5e33120ca7"
      }
    ],
    "blgBase64": "VGhpcyBpcyBCaWJUZVgsIFZlcnNpb24gMC45OWUNCkNhcGFjaXR5OiBtYXhfc3RyaW5ncz0yMDAwMDAsIGhhc2hfc2l6ZT0yMDAwMDAsIGhhc2hfcHJpbWU9MTcwMDAzDQpUaGUgdG9wLWxldmVsIGF1eGlsaWFyeSBmaWxlOiBmaXh0dXJlLmF1eA0KUmVhbGxvY2F0aW5nICduYW1lX29mX2ZpbGUnIChpdGVtIHNpemU6IDEpIHRvIDggaXRlbXMuDQpUaGUgc3R5bGUgZmlsZTogZml4dHVyZS5ic3QNClJlYWxsb2NhdGluZyAnbmFtZV9vZl9maWxlJyAoaXRlbSBzaXplOiAxKSB0byA1IGl0ZW1zLg0KRGF0YWJhc2UgZmlsZSAjMTogcmVmcy5iaWINCldhcm5pbmctLUkgZGlkbid0IGZpbmQgYSBkYXRhYmFzZSBlbnRyeSBmb3IgImdob3N0LWtleSINCllvdSd2ZSB1c2VkIDEgZW50cnksDQogICAgICAgICAgICAxOCB3aXpfZGVmaW5lZC1mdW5jdGlvbiBsb2NhdGlvbnMsDQogICAgICAgICAgICA5NSBzdHJpbmdzIHdpdGggNjA3IGNoYXJhY3RlcnMsDQphbmQgdGhlIGJ1aWx0X2luIGZ1bmN0aW9uLWNhbGwgY291bnRzLCAxMSBpbiBhbGwsIGFyZToNCj0gLS0gMA0KPiAtLSAwDQo8IC0tIDANCisgLS0gMA0KLSAtLSAwDQoqIC0tIDMNCjo9IC0tIDANCmFkZC5wZXJpb2QkIC0tIDANCmNhbGwudHlwZSQgLS0gMQ0KY2hhbmdlLmNhc2UkIC0tIDANCmNoci50by5pbnQkIC0tIDANCmNpdGUkIC0tIDENCmR1cGxpY2F0ZSQgLS0gMA0KZW1wdHkkIC0tIDANCmZvcm1hdC5uYW1lJCAtLSAwDQppZiQgLS0gMA0KaW50LnRvLmNociQgLS0gMA0KaW50LnRvLnN0ciQgLS0gMA0KbWlzc2luZyQgLS0gMA0KbmV3bGluZSQgLS0gMw0KbnVtLm5hbWVzJCAtLSAwDQpwb3AkIC0tIDANCnByZWFtYmxlJCAtLSAwDQpwdXJpZnkkIC0tIDANCnF1b3RlJCAtLSAwDQpza2lwJCAtLSAwDQpzdGFjayQgLS0gMA0Kc3Vic3RyaW5nJCAtLSAwDQpzd2FwJCAtLSAwDQp0ZXh0Lmxlbmd0aCQgLS0gMA0KdGV4dC5wcmVmaXgkIC0tIDANCnRvcCQgLS0gMA0KdHlwZSQgLS0gMA0Kd2FybmluZyQgLS0gMA0Kd2hpbGUkIC0tIDANCndpZHRoJCAtLSAwDQp3cml0ZSQgLS0gMw0KKFRoZXJlIHdhcyAxIHdhcm5pbmcpDQo="
  }
}
```

<a id="note-creation-and-attachment-relocation-preview"></a>

## Preview note creation and attachment relocation

Use this exercise to check a dry-run plan before handling any literature files. The fixture uses synthetic Zotero IDs and small plain-text attachments. It does not query Zotero, open Obsidian, extract PDF text, or apply changes.

Load the bundled `scripts/check-note-creation-and-attachment-relocation-preview.mjs` module and call `previewLibrary(items, snapshot)`. Each item has `id`, its exact `sourceLink` (`zotero://select/library/items/<ID>`), a held attachment `path`, and its proposed `destination`. The fixture uses eight uppercase alphanumeric characters per ID and `incoming/<name>.txt` and `archive/<name>.txt` as attachment labels. The snapshot is a `Map` of occupied labels to file bytes, including existing `notes/<ID>.md` files. Include both locations when checking for conflicts. Treat the labels as data, not paths for the module to open. Use trusted synthetic text and in-memory snapshots only.

- Keep duplicate IDs visible, but plan work only once for an identical row. Conflicting rows or attachment labels shared by different items stop the preview.
- Keep existing notes byte for byte. Propose a new note only when the expected path is vacant and the linked attachment produces nonempty UTF-8 text. Include the source link from the export verbatim. Report malformed or empty text as `extraction-failed`; don't treat a missing file as an extraction error.
- Distinguish a stale attachment link from an occupied destination. A file at the destination alone does not show that a stale link was repaired. Relocation is a separate, byte-preserving proposal; failed extraction does not change the attachment bytes or produce a note.
- The forward map records the item ID, old and proposed attachment labels, and source digest. Its inverse swaps the labels and preserves the digest. Undo proposes removing only a note that the preview created and only if its bytes still match the recorded digest. These are review conditions, not authorization to run the steps. The module never writes files or updates links.

For the checkout exercise, set `AIO_TEST_SCRATCH` to a trusted local absolute scratch directory and invoke `node --test test/research-bibliography-management/scripts/check-note-creation-and-attachment-relocation-preview.test.mjs` with a trusted installed Node executable. The test creates an isolated fixture, checks its bytes before and after, and reflects proposals and their inverses only in memory. When the new labels and note are reflected, planning again emits no new operations; the unresolved link remains visible. Preserve the first preview if you need its extraction failure in the review record: an item with an already relocated attachment and existing note is not extracted again. Without the scratch opt-in, the disk fixture is skipped.

### Keep TeX backend diagnosis separate

An undefined-citation warning by itself does not distinguish a missing entry from a bibliography stage that never succeeded. For this separate check, retain both frozen variants' source/configuration, bibliography, and recorded logs. Tie each diagnosis to the SHA-256 of those exact bytes. Identify the configured backend and style, and use the recorded processor diagnostic to establish an incompatibility. Attribute a missing entry only where the configured pairing is compatible and the recorded processor diagnostic and bibliography identify the absent key. Do not change the backend or rebuild during log review. This exercise supplies no such paired build records and makes no TeX diagnosis or compile claim.

<a id="partial-output-link-register"></a>

## Check a partial output link register

Use the [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-partial-output-link-register.mjs) to record what already-held metadata does and does not establish. It preserves directed links, keeps versions distinct, and reports missing evidence without trying to retrieve it. It does not read full text, open linked files or landing pages, or grant permission to do so.

From a repository checkout:

```text
node skills/research-bibliography-management/scripts/check-partial-output-link-register.mjs HELD.json HELD_SHA256 REVIEW.json REVIEW_SHA256
node --test test/research-bibliography-management/scripts/check-partial-output-link-register.test.mjs
```

Pass a separate lowercase SHA-256 digest for the exact reviewed bytes of each input. In `REVIEW.json`, `heldSha256` must also match the held input's digest. Use regular files on a trusted local filesystem, not links or network shares. Each input is limited to 64 KiB of UTF-8 JSON, without a BOM, duplicate members (including escaped spellings), unknown fields, or more than eight container levels.

### Held metadata

This example is synthetic. The identifiers are not citations or fetch targets.

```json
{
  "schemaVersion": 1,
  "pages": [{"number": 1, "hasMore": true, "records": [
    {"id":"cedar-draft","kind":"preprint","doi":"10.99999/cedar-draft","version":"v1","title":"Cedar screen"},
    {"id":"cedar-journal","kind":"journal","doi":"10.99999/cedar-article","title":"Cedar screen, revised"},
    {"id":"lichen-draft","kind":"preprint","doi":"10.99999/lichen-draft","version":"v1","title":"Lichen screen"}
  ]}],
  "links": [{"from":"cedar-draft","type":"published-as","to":"cedar-journal","page":1}],
  "candidates": []
}
```

Pages start at 1 and are consecutive (1–8 pages, up to 16 records each). Every nonfinal captured page must have `hasMore: true`. If the last captured page also says `true`, the receipt marks paging `partial` and records the next page number without requesting it. `captured-complete` means only that the held listing has no recorded continuation.

Every record has a unique local `id` and one `kind`. Use lowercase letters, digits, dots, underscores and hyphens for IDs and revision labels (1–64 characters, starting with a letter or digit). Additional fields are required only as follows:

| Kind | Additional fields |
| --- | --- |
| `preprint` | Bare lowercase `doi`, explicit `version`, `title` |
| `journal` | Bare lowercase `doi`, `title` |
| `project` | `name` |
| `dataset` | Bare lowercase `doi`, `landing` (`null` if missing; otherwise HTTPS metadata only) |
| `file` | `revisions` (1–8 distinct revision IDs) |
| `paper`, `registration`, `withheld-file` | None; do not include private locators or contents |

The checker accepts only simple bare DOI spellings and does not resolve them. Titles and names must be nonempty, trimmed and at most 160 characters. Two versions can share a preprint DOI but cannot share the same DOI/version pair.

Enter only explicit identifier-level relations in `links` (up to 64). Each edge names a held `from` and `to` ID, a `type`, and the captured `page` providing the evidence. Supported directions: preprint → journal (`published-as`); project → registration, preprint, paper, dataset or file (`has-registration`, `has-preprint`, `has-paper`, `has-dataset`, `has-file`); newer dataset → older dataset (`is-new-version-of`). Keep supplied title leads (preprint → journal, `title-match`) and project-name leads (paper → project, `project-name-match`) in `candidates` (up to 32), using the same edge fields. Even literal title or name equality is not enough to confirm a link.

### Review selection and receipt

The review input has exactly three fields. Replace the placeholder below with the held input's digest before pinning the review bytes:

```json
{"schemaVersion":1,"heldSha256":"HELD_SHA256","files":[]}
```

`files` can list up to 16 exact `{ "id": "kiln-manifest", "revision": "r04" }` pairs, at most one per held `file` ID. The checker rejects unlisted revisions and selections of withheld files; it never picks the latest revision or opens the file.

- In the example, `publications` returns the journal DOI for `cedar-draft` as `verified` against the held explicit edge. It leaves `lichen-draft` `unknown` because paging is truncated. Even a captured-complete listing with no explicit link leaves the counterpart unknown.
- `records` retains identity and captured page. `links` preserves the supplied direction without merging or adding inverses; `candidates` remain `unresolved`.
- `reviewedFiles` identifies the selected metadata revision only. `withheldFiles` and missing `datasetLandings` remain `unresolved`; a supplied landing locator is `recorded-not-checked`.

Exit `0` produces a valid held receipt, possibly with unresolved rows. Exit `2` means the inputs could not be accepted and no receipt was issued. Neither input is changed.

<a id="pinned-csl-rendering-replay"></a>

## Replay pinned citation styles

Use this local exercise to check rendered citations and reference lists together. It covers three synthetic CSL 1.0 styles. Each is revision `1`, dated `2026-01-01`, and pinned by the SHA-256 of its exact UTF-8 bytes in the test. None is a named publication style.

### Run from the repository checkout

Use Node.js and the trusted, preinstalled Windows build of Pandoc 2.12 with citeproc 0.3.0.8. The exercise checks the executable SHA-256 (`5af6ac833cfd90bd7e810827cb96a41ee1071408180b08d5671ad5221d57deb5`) before running it. Do not substitute another build and treat the result as the same replay.

```powershell
$env:AIO_CITATION_PANDOC = 'C:/absolute/path/to/pandoc.exe'
$env:AIO_CITATION_SCRATCH = 'C:/absolute/path/to/existing/offline-scratch'
node --test test/research-bibliography-management/pinned-csl-rendering-replay.test.mjs
```

The replay stages its own fixed CSL, CSL-JSON, and Markdown in a disposable subdirectory and removes it after each case. Pandoc receives an empty data directory and scratch-local home and temp paths. The test does not use network resources or accept external manuscripts, styles, or records. Without both opt-in variables only the byte-pin check runs; skipped native cases are not evidence of rendering.

### Review the results

| Check | Expected observation |
| --- | --- |
| Author–year | The in-text uses are `Quill 2024b` and `Quill 2024a`, even though `Blue tile` is cited first. The bibliography assigns `2024a` to `Amber card` and `2024b` to `Blue tile`. Citeproc warns that `missing-key` was not found; the visible placeholder is not a resolved entry. |
| Configuration | Citeproc rejects truncated style XML. A well-formed later edition renders when used as a negative control but fails the replay's SHA-256 check. That check binds the edition; it is not a general CSL schema validator. |
| Dated style | The rendered three-entry proof matches the fixed expected text. `Amber card` has volume `7` with no issue or empty parentheses. Only `Copper ruler` gets `required-issued-year-missing`, emitted by the fixture preflight, not by citeproc. No date or issue is invented. |
| Numeric style | Reordering the source paragraphs changes first-use numbering. Comparing a deliberately stale copy with the new render detects both old in-text numbers and the omitted `Blue tile` reference. Comparing the new render with itself returns no findings. |

Keep a missing key or required field unresolved rather than guessing a value. This exercise does not verify real metadata, citation support, venue compliance, or parity with another processor or output format.

<a id="recorded-doi-format-replay"></a>

## Replay recorded DOI metadata

Use `replayRecordedDoi(rows)` from [the offline checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-recorded-doi-format-replay.mjs) to compare a small batch of trusted, synthetic DOI responses. This is a library function, not a resolver or CLI. It reads no files, makes no requests, follows no links, and never confirms identity or chooses a winning record.

Each response has a distinct local `id`, `requestedDoi`, `requestedFormat`, integer HTTP `status`, captured `contentType` (empty if absent), and a Node `Buffer` named `body`. Pass the original bytes, not text reserialized from parsed JSON. The checker takes 1–32 rows of up to 64 KiB each. Use bare DOI strings or `https://doi.org/` or `doi:` spellings; matching ignores DOI case and supports only simple ASCII suffixes. The checker does not URL-decode or repair DOIs.

| Requested format | Expected media type | Supported profile |
| --- | --- | --- |
| `datacite-json` | `application/vnd.api+json` | A single `dois` Dataset record with matching `data.id` and `attributes.doi`, a title, publication year, version, `publisher` carried as the repository label, and DOI `IsSupplementTo` relations. The link goes **from the dataset to the related paper**. The checker does not resolve the paper or verify its resource type. |
| `csl-json` | `application/vnd.citationstyles.csl+json` | One record with `DOI`, `title`, an issued year in `issued.date-parts`, and ordered `author` entries with `family` and `given`. |
| `bibtex` | `application/x-bibtex` | One literal `@article` with one braced field per line. Supply `doi`, `title`, a four-digit `year`, and `author` names written `Family, Given` and joined by ` and `. No macros, nested braces, TeX escapes, or multiline values. |

The receipt retains every attempt in input order with its requested format, HTTP status, content type and SHA-256 of the exact body. It distinguishes non-200 responses (`http-status`), wrong media type (`media-type`), unusable metadata (`invalid-metadata`) and a valid but different DOI (`doi-mismatch`), in that order. A failed fallback is another held attempt, not a retry instruction. Keep the bytes with the receipt if the evidence must be independently rehashed.

Accepted means a row matched its request and format profile, not that the response is authentic. The checker compares observed title, year, ordered authors and version across accepted responses for the same DOI; a missing field is not treated as a conflicting value. Each conflict identifies the differing field and the response IDs where its values can be inspected. `identityConfirmed` stays `false` even when no conflicts are detected. Review conflicts and failed attempts before handing metadata to any citation-key or identity workflow. This bounded profile is not a general-purpose parser or a substitute for provider authentication.

### Recorded metadata profiles and original-byte limits

Pass exact held response bytes to `replayHeldMetadata` in `scripts/check-held-doi-metadata-and-numeric-first-use.mjs`. It extends `replayRecordedDoi` with two narrow profiles: `crossref-json` (`application/json`, a single `work` message with DOI, one title, issued date and ordered authors) and `ris` (`application/x-research-info-systems`, one `JOUR` record with `DO`, `TI`, four-digit `PY` and ordered `AU` fields written `Family, Given`). It retains the request format, observed status and content type, and SHA-256 of the original bytes even on rejection. No more than 32 responses of 64 KiB each are accepted as input. A failed alternate-format response stays a separate observation, not a retry. Exact matching CSL and RIS responses are accepted at the format level; wrong media and wrong DOI are distinct. A held `IsSupplementTo` link retains its dataset-to-paper direction. Conflicting titles remain attached to the response IDs and do not confirm identity.

Run `node --test test/research-bibliography-management/scripts/check-held-doi-metadata-and-numeric-first-use.test.mjs` from the checkout root. The shared offline fixture uses fictional records; it neither resolves an identifier nor starts a renderer, and makes no claim of live negotiation or provider authenticity.

<a id="reviewed-bibliography-selection"></a>

## Export a reviewed bibliography selection

Use the selection checker when you have reviewed a full batch and want to export specific eligible rows without dropping the other rows from the audit. The default `export-reviewed-bibtex.mjs export` still checks and exports the full worklist or emits nothing.

From the skill directory, use a version 1 [reviewed BibTeX worklist](SKILL.md#export-a-checked-bibtex-draft). Record the lowercase SHA-256 of its exact bytes at review time. Then name each selected source ID exactly as it appears in the batch; citation keys are not selection IDs.

```sh
node scripts/check-reviewed-bibliography-selection.mjs check batch.json BATCH_SHA256 src-paperfold.1
node scripts/check-reviewed-bibliography-selection.mjs export batch.json BATCH_SHA256 src-paperfold.1
node scripts/check-reviewed-bibliography-selection.mjs round-trip batch.json BATCH_SHA256 selected.bib BIBTEX_SHA256 src-paperfold.1
```

1. Read `entries`, `findings`, and `selectionFindings` together. `entries` lists every original source ID with separate `selected` and `eligible` flags. Unselected records can be eligible; excluded errors still appear in `findings`. Every member of a case-insensitive key collision or identity group that would be merged is ineligible, even if only one member was selected. An unresolved identity group is also ineligible. Unknown, repeated, or ineligible selections block the entire requested export; the checker does not silently prune them.
2. On `selection-exported`, retain the JSON receipt and save the decoded `bibtex` string verbatim as UTF-8 to `selected.bib`, including its final newline. Do not save the whole JSON as BibTeX. Each `keyMap` row links one exported key to exactly one source ID, in original batch order. `inputSha256` pins the full batch, `subsetSha256` pins the derived worklist, and `bibtexSha256` pins the emitted UTF-8. Keep the receipt with the `.bib`: the source IDs are in the receipt, not embedded in the entries.
3. Replay with the same batch pin and selected IDs and the pin of the candidate BibTeX. The candidate may use a different field or entry order, but it must preserve every selected key and emitted field, including title capitalization and the extra title braces. Unexpected entries, changed fields, and malformed or duplicate-key candidates do not pass. `roundTripFindings`, when present, concern the candidate; `findings` still describes the full source batch.

The source-checkout test (`node --test test/research-bibliography-management/reviewed-bibliography-selection.test.mjs`) has an article missing `journal`, two entries reusing `PaperTwice:73`, and a valid but unselected `src-spare`. Selecting only `src-paperfold.1` emits only `PaperFold:73` with `title = {{Échos of LiDAR in Paper Folds}},`. The receipt names the missing field, both IDs that repeat the key, and the valid unselected ID. The test also checks that neither member of a shared DOI group can be selected by filtering out the other.

Exit `0` means ready, exported, or preserved for the named selection only. Exit `1` means the selection or replay is blocked; no BibTeX field is emitted. Exit `2` means an invocation, pin, structural input, or local check failed before a complete receipt could be produced. Worklists must have 1–64 records and fit within 1 MiB; candidate BibTeX is capped at 20 MiB. Inputs must be regular local UTF-8 files. The command uses local temporary snapshots and does not edit the inputs. It does not look up metadata, authenticate evidence, compile TeX, or verify manuscript citation support.

<a id="same-name-author-work-binding"></a>

## Review work bindings for same-name authors

A name match, a shared candidate work, or even a single listed candidate is not an authorship decision. Keep the authors under their distinct identifiers and retain dated affiliation claims with their local evidence locators, including claims that disagree within the same month. Do not select a preferred affiliation just to resolve the work list.

### Replay a reviewed synthetic snapshot

Use [`checkSameNameAuthorWorkBinding(bytes, expectedSha256)`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-same-name-author-work-binding.mjs) with the held bytes and the SHA-256 recorded at review time. It takes one 1–16,384-byte UTF-8 snapshot in the form `JSON.stringify(snapshot) + '\n'` (one LF, no BOM). The pin covers the exact bytes of the whole snapshot: authors, work candidates, and decisions. Do not recompute a pin for changed bytes without re-reviewing the snapshot.

The version-1 snapshot has exactly `schemaVersion`, `authors`, `works`, and `reviews`:

- `authors`: two `{ orcid, name, affiliations }` records. The names are identical and the identifiers are distinct. Identifiers are fictional `synthetic-orcid:` tokens shaped like ORCIDs; they are not registry identifiers. Each author has 1–8 `{ month, organization, locator }` claims. Use `YYYY-MM` for the observed month and retain competing claims as separate entries.
- `works`: 1–16 `{ workId, title, candidateOrcids }` records with distinct `synthetic-work:` IDs. At least one list must contain both authors. Work titles can repeat; neither titles nor affiliations participate in binding decisions.
- `reviews`: at most one `{ workId, orcid, reviewerId, decision, locator }` per exact candidate pair. Use a `synthetic-reviewer:` ID and a local evidence locator. `approved` allows that pair; `rejected` withholds it. Omit the review when the pair is pending. Unknown pairs and duplicate decisions make replay fail rather than selecting one decision arbitrarily.

Inspect the receipt's `authors`, `works`, `reviews`, `withheld` and `snapshotSha256`. Only `exportLinks` is the export projection: it contains `{ workId, orcid }` for each approved pair and nothing for unreviewed or rejected pairs. For example, approval for Fold East and author A does not release Fold East and author B, or Fold West and author A, even if the works share a title. A pin or input failure throws and returns no projection.

This is an offline synthetic replay, not a check of the ORCID registry, reviewer authenticity, real authorship, or a provider's metadata. It emits no bibliography format and does not gate any other exporter.

<a id="scholarly-work-author-organization-identity"></a>

## Reconcile synthetic scholarly authorities

Keep a person's public identifier match, author acknowledgment, and affiliation evidence separate. A matching name or title does not bind a work to an author. The [local replay helpers](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-scholarly-work-author-organization-identity.mjs) use only supplied fictional records and do not read or change any account, registry, or profile.

### Keep work candidates until both anchors agree

Call `resolveCandidateWorks(profiles, works)` with profiles `{ profileId, name, affiliations }` and works `{ workId, title, candidates, evidence }`. Use stable `synthetic-profile:` keys in `candidates`. Each dated affiliation is `{ month, orgId, locator }`; use `YYYY-MM`, a `synthetic-org:` key, and a locator in held evidence. A work's `evidence` is `null` until a source provides the candidate profile key and dated affiliation; when held, supply `{ profileId, affiliation, locator }`.

The helper files a work under one profile only when that profile has exactly one organization for the evidence month, the organization matches, and no other candidate claims that organization that month. Without those anchors the original work and its candidate list remain in `unresolved`; neither profile lists it. This projection is for candidate reconciliation, not export. For export require a separate exact-pair review using the [same-name author and work binding replay](#same-name-author-work-binding), which retains conflicting dated claims and exports only approved pairs.

### Add the author identity preflight to a local submission review

Freeze the author metadata as UTF-8 `JSON.stringify(record) + '\n'` with a single LF and no BOM. Give `checkAuthorPreflight(metadataBytes, confirmations)` these version-1 records:

- `authors`: `{ authorId, profileId, name, claimedOrcid }`. Keep homonyms in distinct author and profile rows.
- `publicRecords`: `{ orcid, profileId, name, publicAffiliation }`. Use `publicAffiliation: null` for an omitted field, including a private field not visible in the supplied projection. It means unknown, not absent or disproved.
- `confirmations` (separate from the metadata bytes): `{ authorId, orcid, metadataSha256, locator }` from held acknowledgments. The SHA-256 binds the exact metadata bytes for the whole candidate, including author order and identifier claims. Never refresh it without a new acknowledgment. Omit receipts that do not exist.

Use `synthetic-author:`, `synthetic-profile:`, and `synthetic-orcid:` keys. `publicMatch` compares both the profile key and name for the claimed ID. A receipt can be `current` but still leave authorship unconfirmed if the public record does not match. Conversely, a public match without a current receipt does not confirm the byline. A metadata revision stales the prior confirmations, even those for unchanged author rows. Preserve the mismatched claim for review rather than transferring it to a homonym or silently replacing it.

Include the frozen metadata digest in the submission candidate manifest and declare `author-identity-preflight` in the review checklist and receipt worklist's required IDs. Retain the preflight output and pin its bytes as `evidenceSha256`; explicitly mark this receipt `incomplete` when the result is `author-review-pending`. Only `author-confirmations-current` is eligible for `passed` at this gate. Bind the receipt to the candidate and checklist digests as in the regular submission receipt flow. A current preflight does not approve a release, verify the affiliation, or authorize submission; the other required checks and owner decision still apply. This is a separately invoked local step, not a default extension to the packaging CLI.

### Reconcile organization aliases with locality and date

Call `reconcileOrganization({ name, city, month }, catalog)` with rows `{ orgId, name, city, locator, aliases }`. An alias `{ name, from, through, locator }` applies only within its inclusive month range and in the catalog row's city. Match exact names and cities; return the evidence locator and whether the match used a current label or a dated alias. An unsupported locality or conflicting evidence stays unresolved; never borrow the other city's identifier. Keep the original claim alongside the result.

The helpers accept at most 16 rows per list and the author snapshot is capped at 16 KiB. Run the two focused checkout replays with `node --test test/research-bibliography-management/scripts/check-scholarly-work-author-organization-identity.test.mjs test/research-bibliography-management/scripts/check-same-name-author-work-binding.test.mjs`. They do not contact live ORCID or organization registries, establish real authorship, or perform a submission.

<a id="scoped-paginated-reference-intake"></a>

## Preview a scoped reference library intake

Replay recorded, normalized Zotero-style responses from a single group before deciding which works belong in a bibliography. This preview reads only the pinned UTF-8 JSON bytes on stdin and writes a receipt on stdout. It does not fetch pages, retry rate limits, resolve work IDs, read native Zotero exports, open attachments, or change a library.

### Example: two captured pages and a rate limit

Save this synthetic batch as `batch.json` on trusted local storage. Use Node.js 22 or later, and pass the independently recorded lowercase SHA-256 of the exact saved bytes. The command uses a shell that supports stdin redirection (e.g. Bash or `cmd.exe`).

```sh
node skills/research-bibliography-management/scripts/check-scoped-paginated-reference-intake.mjs BATCH_SHA256 < batch.json
```

```json
{
  "schemaVersion": 1,
  "groupId": "fixture-group",
  "collections": ["reading", "notes"],
  "mappings": [{"source":"reading","target":"target-r"},{"source":"notes","target":"target-n"}],
  "library": [{"itemKey":"held-01","workKey":"atlas","edition":"draft"}],
  "responses": [
    {"status":200,"cursor":null,"nextCursor":"next","items":[
      {"itemKey":"published-01","workKey":"atlas","edition":"published","collections":["reading"],"tags":["Review"],"annotations":["note-01"]}
    ]},
    {"status":200,"cursor":"next","nextCursor":"unread","items":[
      {"itemKey":"published-01","workKey":"atlas","edition":"published","collections":["reading","notes"],"tags":["Proof"],"annotations":["note-01"]}
    ]},
    {"status":429,"cursor":"unread"}
  ]
}
```

The receipt marks paging `partial` after two captured pages and retains `unread` as the pending cursor. It reports both memberships and both literal tags for `published-01`, and links `note-01` only to that item and edition. The work is an `edition-conflict` with the distinct incoming and existing item references retained. No existing work is a deletion candidate: `deletionAssessment` is always `not-performed`.

### Supply and interpret a batch

- `groupId` identifies one recorded group. Declare all source collections in `collections`; only sources in `mappings` are in scope. For a single-collection preview, pass one mapping. Unselected rows and memberships are omitted. Tags and annotations belong to the item in a selected row, not to an individual collection edge.
- Use explicit reviewed `workKey` and `edition` IDs. Source and existing-library `itemKey` values are separate namespaces. Matching is exact and case-sensitive. A repeated source item adds observed in-scope memberships, tags and annotations without duplicating identical observations. The same source item key cannot change work or edition, and an annotation ID cannot point to two source items.
- Start the `responses` sequence with a successful page at `cursor: null`. Each subsequent response must match the preceding `nextCursor`. A final 429 consumes no page and leaves its cursor pending. An unrecorded continuation also leaves the batch `partial`; `captured-complete` means only that the last recorded page declares no continuation.
- The receipt has one decision per selected work: `candidate-addition` for an observed edition not in the held library, `already-present` for an exact work/edition match, and `edition-conflict` when the work has multiple declared editions across the scoped input and held library. Conflict rows are not additions. Review the `items` array for membership and annotation lineage even when the work is already present or has a conflict. These are observations, not write instructions.
- The input limit is 64 KiB, eight recorded responses, 32 item rows per page, 16 collections and mappings, 128 existing library rows, 32 tags and 16 annotations per item. IDs, tags, and cursor tokens start with an ASCII letter or digit and may also contain `.`, `_` or `-`, with at most 96 characters. Unknown fields, ambiguous JSON, inconsistent cursor chains, and pin mismatches are rejected. Exit `0` means a preview was produced, not that the capture was complete or conflict-free; exit `2` means no preview was issued.

To run the acceptance replay from a source checkout: `node --test test/research-bibliography-management/scripts/check-scoped-paginated-reference-intake.test.mjs`.
