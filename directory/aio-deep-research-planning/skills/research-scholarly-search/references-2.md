# research-scholarly-search references

Worked examples and method guides for the research-scholarly-search skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="native-search-page-evidence"></a>

## Native PDF page checks

Run these checks from the checkout root to verify the PDF-page handoffs for `4afdde6479` and `373e06dc91`. The tests write first-party text-layer PDFs in disposable scratch and feed actual `pdftotext` output to the existing worksheet and retrieval checkers. They do not use stored extraction output as a fallback.

### Run locally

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

### Check the handoff in criterion order

1. **`4afdde6479` — Cross-index coverage.** The held bilingual fixture in `held-index-coverage-and-query-translation.md` has four sightings of three works. The worksheet retains the exact native and translated queries and leaves `es-native-archive` unsearched with its fixture access exception and no hit count. `Stop markers` points to export row `es-toy` / `es-shared`, `stop-signs-fixture.pdf`, physical page 3: “El mapa marca la parada nocturna con un círculo.” The extractor returns that sentence on page 3, not pages 1 or 2. The worksheet rejects the same excerpt when moved to page 2.
2. **`373e06dc91` — Scoped retrieval.** The existing kite ledger's `north` / `results` / `v2` scope indexes `pdf-a` and `pdf-b` and reports `pdf-missing`, which has no generated file. The literal query `Paper kites use blue labels.` returns only `p-a` (page 2), finding 1 of 1 expected hits. The same phrase is present in `p-section` (page 5) and is returned only when the test switches to `appendix`. The fixture-generated negative-control claim `Paper kites fill ten shelves.` receives `unsupported`, with no source locator.

### Compare raw bytes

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

<a id="notebook-retrieval-translation-and-screening-exports"></a>

## Scoped search replay

These fictional replay fixtures are proposals, not ledger closures.

### Corpus receipt

See [scoped literal passage replay](references.md#scoped-literal-passage-replay) and [verbatim clause receipts](references.md#verbatim-clause-receipts).

### Held index and screening receipts

See [native identity on a held page](references.md#work-person-and-venue-ids) and [title blocks and screening receipts](references.md#held-title-blocks-and-screening-receipts).

<a id="pmid-branch-completeness"></a>

## Replay a synthetic PMID search by branch

Use this offline exercise to check whether a saved page chain contains the exact expected PubMed identifiers (PMIDs), whether the held abstracts link to those identifiers, and whether an unindexed record appears only in the title/abstract branch. Everything in the exercise is invented; the URL strings are fixtures, not links to verified papers.

### Run from a repository checkout

From the repository root, with Node.js 22 or later:

```sh
node --test test/research-scholarly-search/scripts/check-pmid-branch-completeness.test.mjs
```

The title/abstract replay has two saved pages containing three distinct toy PMIDs. A separate controlled-term replay contains two of those PMIDs. The third record has no index terms and contains the toy search phrase in its abstract, not its title. The test also removes that expected ID without changing the count and demonstrates why matching a total alone is insufficient.

### Read the result

- `complete`: page numbering, continuation flags, exact totals, expected IDs, and PMID-to-abstract URL matches all agree; the sentinel is present only in the title/abstract branch.
- `terminal-zero`: a branch recorded success with exact total zero, one empty terminal page, and no pinned hits. Missing pages or an open continuation do not establish zero.
- `provider-failure`: the branch recorded a failed response, with no usable page or total (`retrieved: null`, not `0`). This makes the overall replay incomplete.
- `incomplete`: inspect the branch issues and missing IDs, the abstract issues, and `sentinelTitleAbstractOnly`. Malformed inputs are rejected before a receipt is returned.

### Reuse the bundled checker with toy data

[The checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-pmid-branch-completeness.mjs) exports `checkPmidBranchCompleteness(replayJson, pinsJson)`. Pass two version-1 JSON texts; keep the independently reviewed expectations separate from the snapshot and do not regenerate them from the pages being checked.

- Pins contain `schemaVersion: 1`, the `sentinel` PMID, `abstracts` as `{pmid, url}` pairs, and `searches` keyed by `controlled-term` and `title-abstract`. Each pinned branch has `term` and its exact `pmids`. The abstract pins cover exactly the union of the two branches; the sentinel belongs to the title/abstract branch only.
- The replay contains `schemaVersion: 1`, `records` as `{pmid, url, title, abstract, indexTerms}`, and the same two search keys. Each replay branch has `term`, `outcome`, `total`, and `pages`. A successful branch records an integer total and numbered `{number, hasMore, pmids}` pages starting at 1. For `outcome: "failure"`, record `total: null` and `pages: []`.
- PMIDs are decimal strings of one to nine digits without a leading zero. Abstract URLs use the literal form `https://pubmed.ncbi.nlm.nih.gov/PMID/`. Each JSON text is limited to 65,536 UTF-16 code units. Unknown fields and duplicate member names are rejected; the checker allows up to eight pages per branch, 32 IDs per page, and 32 abstract records.

The toy predicates use exact index-term membership or a case-sensitive substring of the title or abstract. This does not parse provider responses, emulate PubMed query semantics, verify real records, or establish live search coverage. It makes no network calls.

<a id="resumable-discovery-replay"></a>

## Replay a held discovery cursor

Replay one already-held response against the cursor saved in an interrupted discovery capture. A matching response can extend the held feed without making it complete. This check accepts only caller-supplied bytes; it does not request a page, resume an external run, or fetch an abstract.

### Run the synthetic example

From a source checkout with Node.js 22 or later:

```sh
node --test test/research-scholarly-search/resumable-discovery-replay.test.mjs
```

The example begins with overlapping July 6–13 and July 11–17, 2026 windows. `tiles` resumes at its saved cursor after page 1. Page 2 adds first-seen `tray` v1 and revised `grid` v2, but signals another page, so `tiles` stays incomplete. The `mosaics` timeout stays visible. The report records `repeat` v1 as a repeat instead of reporting it again, and excludes `outside` v1 because its July 10 revision predates the current window. The retained candidates rank by their recorded scores; the supplied `tray` text is labeled `abstract-only`.

### Supply your own held inputs

The [replay module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-resumable-discovery-replay.mjs) exports `replayResumableDiscovery({ baseline, current, continuation, assessment })`. Each input is `{ bytes: Buffer, sha256: '…' }`. Supply the independently recorded lowercase SHA-256 for each input. A bad pin or invalid record throws without returning a result. The module has no CLI or filesystem access.

1. Use the [dated discovery format](references.md#dated-discovery-delta) for `baseline` and `current`. Keep the original current snapshot unchanged, including the interrupted feed and any failures in other feeds.
2. The `continuation` object contains `checkpoint: { currentSha256, feed, afterPage, nextCursor }` and `heldResponse: { requestedCursor, nextCursor, page }`. Record the original current snapshot pin, exact feed ID, last held page number, and saved cursor in the checkpoint. The response must record the same requested cursor and contain the immediately following dated-discovery page (`{ number, hasMore, rows }`). A nonterminal response must supply a different next cursor; a terminal one must use `null`. Use only local replay tokens cleared for inclusion in the report: they are emitted verbatim.
3. Set the run ID to the SHA-256 of the UTF-8 bytes of `JSON.stringify(['resumable-discovery/v1', baselineSha256, currentSha256, continuationSha256])`, with no trailing newline. `assessment` is an array with one entry per eligible first-seen or revised work from the replay. Each entry is `{ runSha256, source, nativeId, version, score, reason, enrichment }`. Supply an integer score from 0 to 100 and a recorded reason. Use `enrichment: null` when no abstract text is supplied, or `enrichment: { scope: 'abstract-only', locator, text }` for a supplied, locatable abstract excerpt.

Encode both sidecars as UTF-8 `JSON.stringify(value) + '\n'`, without a BOM. Each input, and the derived snapshot with the appended page, is limited to 256 KiB. The original and derived snapshots also share the dated checker's feed, page and row limits.

### Interpret the result

- `replay` identifies the checkpoint, continuation pin, cursor used, page received, and the remaining cursor and feed state. The current snapshot digest under `snapshots` describes the derived bytes; `replay.checkpoint.currentSha256` preserves the original current pin. `partialCoverage` also accounts for other failed, incomplete, or missing feeds.
- `new` and `revised` share one rank order: recorded current-run score descending, then the dated checker's recorded reason order (title match before category match), then source and native ID. The module rejects an entry from another run even if the work, revision, and score match. It validates binding, not the quality of a score or the provenance of a cursor.
- `abstractEnrichment` is separate from the dated snapshot's enrichment-attempt status. It reports supplied abstract text and its locator, not verified full text, access permission, or claim support. Pins bind exact held bytes; they do not authenticate the source or validate what the excerpt says.

<a id="two-round-query-lineage-replay"></a>

## Two-round query lineage replay

This offline example asks three toy questions: how readers find library shelves, where readers prefer to sit, and how libraries label return bins. The query strings and result IDs below are invented. They do not describe a live search or identify real publications.

Freeze the branch order, the round cap, and the attempt limit for each round. In this example, round 1 spends two attempts on breadth; round 2 spends one attempt on a variant. Replay the supplied captures in plan order within each round. Before counting anything, match each capture to its exact query ID and text. For a variant, retain the exact round-1 parent and the recorded reason for proposing that variant. An unprobed parent cannot seed an attempted variant.

### Original plan and captures

```json lineage-plan
{
  "roundCap": 2,
  "attemptLimits": [2, 1],
  "families": ["shelf-signs", "reading-seats", "return-bins"],
  "branches": [
    {"id":"A1","family":"shelf-signs","round":1,"query":"library shelf signs wayfinding","parent":null,"expansionReason":null},
    {"id":"B1","family":"reading-seats","round":1,"query":"public library reading seat preference","parent":null,"expansionReason":null},
    {"id":"C1","family":"return-bins","round":1,"query":"library book return bin labels","parent":null,"expansionReason":null},
    {"id":"A2","family":"shelf-signs","round":2,"query":"library sign legibility shelf wayfinding","parent":"A1","expansionReason":"A1 used the phrase 'sign legibility'; replay that alternate wording."},
    {"id":"B2","family":"reading-seats","round":2,"query":"public library reading corner","parent":"B1","expansionReason":"B1 returned zero in the toy capture; try the broader phrase 'reading corner'."}
  ]
}
```

```json lineage-captures
[
  {"id":"A1","query":"library shelf signs wayfinding","recordIds":["toy-sign-legibility-v1"]},
  {"id":"B1","query":"public library reading seat preference","recordIds":[]},
  {"id":"A2","query":"library sign legibility shelf wayfinding","recordIds":["toy-shelf-wayfinding-v1","toy-sign-legibility-v1"]}
]
```

### Consolidated receipt

The receipt includes every planned branch, even when a round ran out of attempts. `B1` has a measured zero **in the toy capture**. `C1` and `B2` have no count or result list. A proposed variant retains its expansion reason even when `notRunReason` records why it was skipped. Stop after round 2; do not turn either skipped branch into evidence of absence or infer comprehensive coverage. The counts are per query, not a deduplicated study count.

```json lineage-receipt
{
  "branches": [
    {"id":"A1","family":"shelf-signs","round":1,"query":"library shelf signs wayfinding","parent":null,"expansionReason":null,"status":"probed","hitCount":1,"recordIds":["toy-sign-legibility-v1"]},
    {"id":"B1","family":"reading-seats","round":1,"query":"public library reading seat preference","parent":null,"expansionReason":null,"status":"probed","hitCount":0,"recordIds":[]},
    {"id":"C1","family":"return-bins","round":1,"query":"library book return bin labels","parent":null,"expansionReason":null,"status":"not-run","notRunReason":"round-attempt-limit"},
    {"id":"A2","family":"shelf-signs","round":2,"query":"library sign legibility shelf wayfinding","parent":"A1","expansionReason":"A1 used the phrase 'sign legibility'; replay that alternate wording.","status":"probed","hitCount":2,"recordIds":["toy-shelf-wayfinding-v1","toy-sign-legibility-v1"]},
    {"id":"B2","family":"reading-seats","round":2,"query":"public library reading corner","parent":"B1","expansionReason":"B1 returned zero in the toy capture; try the broader phrase 'reading corner'.","status":"not-run","notRunReason":"round-attempt-limit"}
  ],
  "attemptsByRound": [2, 1],
  "stop": {"afterRound":2,"reason":"round-cap"}
}
```

The [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-two-round-query-lineage-replay.mjs) exports `replayLineage(plan, captures)` to build a receipt and `checkLineageReceipt(plan, captures, receipt)` to reject discrepancies. Pass the parsed JSON blocks as arguments. A missing capture for a budgeted probe is a replay error, not a zero. The checker does not contact an index, schedule follow-up queries, or assess evidence.

<a id="typed-citation-network-replay"></a>

## Replay a held citation network

Use this offline replay to derive bibliographic coupling and co-citation from a bounded set of held references. The result keeps directed citations, the two projections, similarity-only leads, and the unqueried frontier separate. It does not assess scientific support or verify that a held reference is real.

### Replay the synthetic example

Save these two UTF-8 files with LF line endings, one final newline, and no BOM. The columns in `references.tsv` are separated by a tab. The IDs are synthetic and do not refer to real works.

`hold.json`:

```json
[1,["A","B","C","D"],[["B","D"]],["D"]]
```

`references.tsv`:

```text
citing	cited
A	C
B	C
A	D
```

The hold is a tuple: `[schemaVersion, workIds, similarityOnlyPairs, unqueriedFrontierIds]`. Use distinct IDs for distinct work versions. The original references always point from the citing work to the cited work, regardless of how the reference was discovered.

With Node.js 22 or later, run from the repository root using the reviewed exact-byte SHA-256 pins:

```text
node skills/research-scholarly-search/scripts/check-typed-citation-network-replay.mjs hold.json d72ef3624e00b1be11193c92688843709b9d4fb5f83841c3fc13a41a0d3d1114 references.tsv 6b479912f3306f0d042581a4aebabe29bc3e872cab4c9beca57bb1bf3c9bfe09
```

For other inputs, keep independently recorded pins from the review; do not recompute them to make a changed file pass. Both files must be regular local files of at most 16 KiB. The replay accepts 2–64 work IDs, up to 256 directed rows, and up to 256 similarity-only pairs. IDs are case-sensitive, begin with an ASCII letter or digit, and may also contain `.`, `_`, `@`, or `-`, up to 64 characters. A bad pin, malformed or duplicate edge, unknown endpoint, self-edge, or similarity-only pair already joined by a held citation results in exit 2 without a receipt. The checker does not repair or fetch references.

### Read the receipt

| Output | Expected result | How to interpret it |
|---|---|---|
| Held citations | `A → C`, `B → C`, `A → D` | These are the three input rows, with direction preserved. |
| Bibliographic coupling | `A–B`, weight 1, via `C` | Two citing works share one cited work. |
| Co-citation | `C–D`, weight 1, via `A` | Two cited works share one citing work. |
| Similarity only | `B–D` | This is a separate lead, not a citation or a projection input. |
| Unqueried frontier | `D`, `unqueried` | `D` can already appear as a cited endpoint even though it has not been expanded. Unqueried does not mean no results. |

Projection weights count distinct witnesses in the pinned references only. The two projections are computed separately from the incoming and outgoing citation lists, never from each other or from similarity links. The receipt preserves the pins, reports scientific support as `not-assessed`, and makes no claim about references outside this capture.

Run the focused replay and acceptance checks with `node --test test/research-scholarly-search/scripts/check-typed-citation-network-replay.test.mjs`.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay held topic facets and repository changes](references.md#held-topic-facets-and-repository-reconciliation)
- [Held query-grid import and selection](references.md#held-import-and-selection)
- [Held dated channel signals](references.md#observed-channel-shares)
- [Held scholarly-index coverage](references.md#held-index-coverage-and-query-translation)
- [Scoped search replay](#notebook-retrieval-translation-and-screening-exports)
- [Held search yield and citation provenance](references.md#held-search-yield-and-citation-provenance)
  - [Held search yield](references.md#search-yield-ledger)
  - [Held syllabus assignment evidence](references.md#syllabus-interpretation)
  - [Held patent-family projection](references.md#patent-family-projection)
- [Held scholarly search replays](references.md#held-harvest-coverage-and-followup-replay)
- [Held scholarly coverage](references.md#held-scholarly-coverage)
- [Replay a held citation worklist](references.md#held-citation-worklist-replay)
- [native search page evidence](#native-search-page-evidence)
- [Held scholarly search worklists](references.md#held-scholarly-search-worklists)
- [Held search coverage receipts](references.md#held-search-coverage-receipts)
