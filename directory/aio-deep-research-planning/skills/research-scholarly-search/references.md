# research-scholarly-search references

Worked examples and method guides for the research-scholarly-search skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="citation-chain"></a>

## Synthetic citation-chain handoff

Freeze seed `S@final` and plan one round in each direction with two permitted indexes. Keep attempt state separate from the edge list. These IDs do not refer to real works.

| Traversal | Provider | Result | Recorded edge |
|---|---|---|---|
| Backward from `S@final` | Index A | Complete, one recorded edge | `S@final → B@v1` |
| Forward from `S@final` | Index A | Complete, one recorded edge | `F@final → S@final` |
| Forward from `S@final` | Index B | Partial, one edge retained | `F@final → S@final` |
| Backward from `S@final` | Index B | Unavailable | None verified |

After exact identity reconciliation, send `B@v1` and `F@final` to screening and retain both provider receipts for the edge from `F@final`. Keep the two Index B coverage limitations visible. Stop at the declared one-round bound; do not infer exhaustive coverage or that `F@final` affirms the seed's conclusions. A provider returning only `F@preprint` leaves that version relationship unresolved until checked.

This is a desk-check example, not a provider integration or a graph execution fixture.

<a id="concept-grid-discovery-and-channel-signal-replay"></a>

## Held discovery and signal replay

Use these guides to reconcile a held search receipt and report dated channel snapshots separately. Both replays use recorded inputs; neither submits a query, verifies entitlement, nor measures a real provider's coverage.

### Replay an approved query grid

[Replay held import and selection](#held-import-and-selection) to bind attempts to the reviewed grid, reconcile native IDs without losing ambiguous rows, and select exact retained IDs. [Compare a toy sentinel](#toy-sentinel-comparison) to check membership in two held result lists without evaluating live syntax.

### Keep dated signals separate

[Replay dated channel signals](#observed-channel-shares) to retain observed denominators, mark missing channels as unobserved, and keep the isolated post and event out of the rate calculations. The snapshots do not establish a trend or causation.

<a id="cross-index-concept-grid-replay"></a>

## Cross-index concept-grid replay

This is an offline worksheet. The indexes, access decisions, dates, review decisions and results are synthetic. “Executed” means a completed attempt **in the held fixture**, not a live provider call. Replay checks the saved records, not the behavior of any real index or the quality of its coverage.

### Draft and review

| Required concept | Title phrase | Alternative title word |
| --- | --- | --- |
| Transit setting | night bus | paratransit |
| Stop aid | tactile map | wayfinding |

Use OR within a concept and AND between concepts. The review checks both alternatives, phrase boundaries, title scope and Boolean grouping. The square-index draft uses postfix `[ti]` per term and double quotes for phrases. The brace-index draft applies `TITLE(...)` to each concept group and uses braces for exact phrases. These are fixture dialects; verify syntax and expansion separately before using a real interface. Review the draft before recording an attempt. Do not treat a drafted translation as a provider-returned rewrite.

```json worksheet
{"protocolRevision":"transit-grid-r1","concepts":[["night bus","paratransit"],["tactile map","wayfinding"]],"reviewedDrafts":[{"id":"square-r1","provider":"Synthetic Square Index","access":"permitted","query":"(\"night bus\"[ti] OR paratransit[ti]) AND (\"tactile map\"[ti] OR wayfinding[ti])"},{"id":"brace-r1","provider":"Synthetic Brace Index","access":"permitted","query":"TITLE({night bus} OR paratransit) AND TITLE({tactile map} OR wayfinding)"}],"sentinel":{"queryId":"square-r1","recordId":"square:sentinel"},"notRun":{"id":"archive-r1","provider":"Synthetic Archive Index","access":"inaccessible","reason":"No entitlement in the fixture."}}
```

### Held attempts

Retain the exact submitted strings, filters, date, terminal-page markers and index-specific IDs. The archive only has an unexecuted scope note in the export's required `query` field; there is no reviewed translation or submission for it. Its recorded state is `skipped` (not run), with no date or pages and an unknown count.

```json square-export
{"schemaVersion":1,"kind":"search-export","protocolRevision":"transit-grid-r1","queries":[{"id":"square-r1","provider":"Synthetic Square Index","query":"(\"night bus\"[ti] OR paratransit[ti]) AND (\"tactile map\"[ti] OR wayfinding[ti])","filters":"","executedOn":"2026-02-04","status":"complete","totalKind":"exact","reportedTotal":2,"expectedIds":["square:sentinel"],"pages":[{"number":1,"recordIds":["square:sentinel"],"hasMore":true},{"number":2,"recordIds":["square:overlap"],"hasMore":false}]}]}
```

```json brace-export
{"schemaVersion":1,"kind":"search-export","protocolRevision":"transit-grid-r1","queries":[{"id":"brace-r1","provider":"Synthetic Brace Index","query":"TITLE({night bus} OR paratransit) AND TITLE({tactile map} OR wayfinding)","filters":"","executedOn":"2026-02-04","status":"complete","totalKind":"exact","reportedTotal":2,"expectedIds":[],"pages":[{"number":1,"recordIds":["brace:overlap","brace:local"],"hasMore":false}]}]}
```

```json archive-export
{"schemaVersion":1,"kind":"search-export","protocolRevision":"transit-grid-r1","queries":[{"id":"archive-r1","provider":"Synthetic Archive Index","query":"Planned title search for both concept blocks (not submitted)","filters":"","executedOn":null,"status":"skipped","reason":"No entitlement in the fixture.","totalKind":"unknown","reportedTotal":null,"expectedIds":[],"pages":[]}]}
```

### Import and reconcile

Join the held IDs to the reviewed identity worklist. Only `square:overlap` and `brace:overlap` share an exact fixture identifier and declared version. Retain both sightings; count the work once. Neither the sentinel nor the other local hit is a duplicate.

```json identity-worklist
{"schemaVersion":1,"records":[{"id":"square:sentinel","title":"A tactile map for a night bus stop","year":2025,"version":"published"},{"id":"square:overlap","title":"Night bus wayfinding cards","year":2025,"version":"published","doi":"10.0000/toy-transit-overlap"},{"id":"brace:overlap","title":"Night bus wayfinding cards","year":2025,"version":"published","doi":"10.0000/toy-transit-overlap"},{"id":"brace:local","title":"Paratransit wayfinding signs","year":2026,"version":"published"}]}
```

| Index | Coverage | Raw rows | Unique within index | New canonical IDs in this import order |
| --- | --- | ---: | ---: | ---: |
| Square | Held attempt complete; sentinel observed | 2 | 2 | 2 |
| Brace | Held attempt complete | 2 | 2 | 1 |
| Archive | Not run; no entitlement | Unknown | Unknown | Not imported |

The permitted imports yield **4 raw rows, 1 duplicate sighting and 3 unique IDs**: `square:sentinel`, `square:overlap`, `brace:local`. This is not a count across all three indexes.

From the checkout root, run `node --test test/research-scholarly-search/cross-index-concept-grid-replay.test.mjs`. The replay uses the existing search-export and bibliography identity checkers. It checks independent SHA-256 pins on each JSON line (excluding the fence delimiters and line terminator) and the exact search receipt bytes, then checks the worksheet bindings and reconciled IDs. A stale pin, changed submission, missing sentinel or inconsistent identity must be reviewed instead of being counted. The archive's expected nonzero search-check exit means incomplete coverage, not a zero-result search.

### Held import and selection

The [local replay helpers](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-concept-grid-discovery-and-channel-signal-replay.mjs) also take held rows directly. This receipt is separate from the transit export worksheet above.

1. Record a grid revision (`id`), its concepts, and one reviewed `translations` entry per planned index. Keep the exact query string. For a bilingual grid, record the query's `language` and `kind` (`native` or `translated`); these describe the query, not its hits. A planned query is not a submission.
2. Pass the grid, recorded attempts, and ordered selected IDs to `discoveryReceipt`. Bind each attempt to its exact index and query. Declare it `held` for a complete recorded import, `partial` for received rows with a known missing portion, `failed` for an unsuccessful attempt, or `unsearched` for an index not run. Give a reason for each noncomplete attempt. Received rows support counts for that import, not provider-wide totals. `failed` and `unsearched` have no imported rows and unknown counts, not zero.
3. Keep each native ID. Merge only on a shared reviewed identity and declared version. Keep unknown or differing versions separate, and report ambiguity when one identity spans retained rows. Multiple distinct `aliasCandidates` leave the row separate and the conflict unresolved. `newUniqueCount` credits the first import of each retained work; it depends on import order.
4. Each retained ID is the JSON string for its first `[index, nativeId]` pair. Rank by distinct contributing indexes, breaking ties in import order, not by relevance or evidence quality. Select exact retained IDs only; the selection preserves requested order, ranks, query bindings, and memberships.

The garden replay imports Square `sq-1` and `sq-2` and Brace `br-1` and `br-2`: four rows, three retained. `sq-1` and `br-1` have the same identity and version; `br-2` has no declared version and stays separate. Quartz failed and its count is unknown. The selected IDs are `["Square","sq-1"]` (rank 1) and `["Brace","br-2"]` (rank 3).

#### Toy sentinel comparison

Pass two exact held query strings, their recorded IDs, and the expected sentinel to `compareSentinel`. The toy PMID example changes MeSH and free-text grouping: one held list contains the sentinel and the other misses it. The helper compares strings and list membership; it does not evaluate syntax, reproduce live PubMed behavior, or verify entitlement or coverage.

From the checkout root, run `node --test test/research-scholarly-search/concept-grid-discovery-and-channel-signal-replay.test.mjs` to replay these synthetic cases offline.

<a id="date-window-held-paper-replay"></a>

## Replay a held date window and hand off one revision

Use the existing offline checkers to answer two separate questions: did the saved search pages form a complete sequence, and does a supplied local PDF match the declared revision? Neither check searches an index or retrieves a paper.

### Run the synthetic example

From a source checkout with Node.js 22 or later:

```sh
node --test test/research-scholarly-search/date-window-held-paper-replay.test.mjs
```

The test stages original synthetic inputs and removes them afterward. It needs no provider account, network access, PDF extractor, or real document.

| Held route | What the replay shows |
| --- | --- |
| Direct author and category | `0112.98765v1` and `0112.98765v2` remain distinct despite sharing a title. The wrong-category hit is excluded; only `v2` is selected for follow-up. |
| Title lookup | Three recorded hits have the same title, but one is outside the date scope. Title hits do not supply or repair date-window pages. |
| Date window | The two good pages yield `v1` and `v2` at the inclusive boundaries. In the broken replay, the second held file says page 3, not page 2, and still signals more pages. The matching raw count does not make the window complete. No worklist or follow-up is issued from that replay. |
| Secondary index unavailable in the replay | The expected page was not supplied. `page-missing` stays visible independently of the completed direct lookups. This is missing evidence, not a search with zero matches. A separate control supplies the expected page. |
| Held PDF | The one copy is declared as `v2`. The `v1` target with the same title and DOI gets `identity-mismatch` and no PDF path. Only the `v2` target receives a path and matching digest; changed bytes invalidate the handoff. |

### Replay your own held inputs

1. Prepare separate reviewed plans for direct fields, title lookup, the date window, and the secondary index, using the [fielded intake format](#fielded-search-intake). Reuse author, category and date fields and record a title lookup as `keyword` with its verbatim title query. Pin each file's exact bytes and keep the reviewed plan digests separate from the files. These plans describe normalized local exports, not provider-native formats. Run each plan separately:

   ```sh
   node skills/research-scholarly-search/scripts/check-fielded-search-intake.mjs PLAN PLAN_SHA256 PAGE_1 PAGE_2
   ```

   Pass pages in plan order without shifting later files into an earlier missing slot. If a separate one-page secondary plan has no held page, run it without a page argument. Record what is unavailable; do not invent a total or a blank export if you have no reviewed plan. Keep nonzero receipts and their per-query issues alongside successes rather than filling gaps with another route's matches.

2. Use the record selected from a complete replay, not the failed window or a title-only match, to prepare an exact-revision bibliography entry and held-copy decision using the `research-paper-retrieval` skill's offline handoff format. Supply the independently declared DOI, title, explicit version and PDF digest. Keep a separate reviewed digest of the decision manifest and check it against the receipt. For revisions sharing a DOI, use one target per handoff: the bibliography reconciler treats two versions of one DOI in the same worklist as unresolved.

   ```sh
   node skills/research-paper-retrieval/scripts/check-held-handoff.mjs BIBLIOGRAPHY DECISIONS
   ```

   Accept a PDF path only from `ready-for-extraction` for the exact intended record ID and version. The check validates the declaration against the bibliography and the local header and digest against the declaration. It does not inspect the PDF's identity, verify authenticity or content, or prove any claim.

<a id="dated-discovery-delta"></a>

## Check a dated discovery delta

Use the [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-dated-discovery-delta.mjs) to compare two held metadata snapshots for overlapping date windows. It reports first-seen and revised native IDs, records why they ranked, and shows where the capture stopped. It does not contact providers, fetch papers, infer summaries, or edit the snapshots.

### Prepare and check the snapshots

Keep each snapshot's exact bytes and record its lowercase SHA-256 independently at review time. Pass those recorded digests rather than recalculating them from files you no longer trust. From the project root, substitute your paths and pins:

```text
node skills/research-scholarly-search/scripts/check-dated-discovery-delta.mjs baseline.json BASELINE_SHA256 current.json CURRENT_SHA256
```

Each file is UTF-8 JSON without a byte-order mark. The following synthetic snapshot shows all fields. A second snapshot must have a later `capturedOn`, overlap the first window, and advance its end without moving the start backward. Window endpoints are inclusive calendar dates; use the recorded revision date, not the capture date, to place a hit in the window.

```json
{
  "capturedOn": "2026-05-08",
  "window": { "from": "2026-05-02", "through": "2026-05-08" },
  "feeds": [
    {
      "id": "shapes",
      "source": "toy-index",
      "query": "section:shapes",
      "pages": [
        {
          "number": 1,
          "hasMore": false,
          "rows": [
            { "nativeId": "shape-a", "version": 1, "date": "2026-05-08", "title": "Example shapes", "reason": "title-match" }
          ]
        }
      ],
      "failure": null
    }
  ],
  "enrichment": []
}
```

- Keep the same `source` and `query` for a feed present in both captures. Number held pages consecutively from 1. `hasMore: true` on the last held page means the terminal page is missing. If the feed failed, keep any pages received and record a `failure` object with `code` (`timeout`, `error`, or `denied`) and a recorded `detail`. A failed feed can have no pages; a terminal page cannot coexist with a failure.
- Supply a stable provider-native **work** ID in `nativeId`, without a version suffix, and a positive integer `version` separately. Identity is `(source, nativeId)`; the checker does not merge IDs across sources or infer versions. Use `title-match` or `category-match` only when that reason was recorded. The checker verifies the input shape, not the relevance judgment.
- Keep enrichment records in `enrichment`, linked to a revision observed in that snapshot by `source`, `nativeId`, and `version`. Each record has a `state` (`not-attempted`, `incomplete`, `failed`, or `denied`) and recorded `detail`. Omit an entry if there is no held enrichment record. Neither an absent entry nor a denied attempt implies successful access; this format does not accept summaries.

### Interpret the JSON report

- `new` means the ID was absent from the held baseline; it is not a claim that this work was newly published. `revised` means an eligible current revision is higher than every version held for that ID in the baseline. The checker selects at most one in-window candidate per work: its highest eligible revision. The two buckets share one rank order: title match before category match, then source and native ID.
- An already observed revision with the same date and title is not counted as another revision. `history` keeps all distinct observed versions and their snapshot, feed, page and reason, even when a hit is not ranked. `repeated` records in-window repeats in the current snapshot; `historical` records newly observed lower versions; `outOfWindow` records excluded observations with dates and capture provenance. Conflicting date or title for the same native revision fails validation rather than silently replacing metadata.
- `partialCoverage` covers nonterminal or failed feeds and baseline feeds missing from the current capture. Feed errors stay attached to the affected feed, and `enrichment` is separate. A complete feed only means the held capture reached a terminal page. Absence from a partial capture does not establish that a work disappeared.

The checker reads at most 256 KiB per file, 8 feeds per snapshot, 16 pages per feed, and 1,000 metadata rows per snapshot (at most 100 per page). A valid comparison exits 0 even with recorded partial coverage or enrichment failures. A bad pin, unreadable input, duplicate JSON key, or invalid record exits 1 without emitting a report. Use trusted local files: the pins bind bytes, not origin, author identity, or the truth of the metadata.

<a id="discovery-enrichment-handoff"></a>

## Hand off a dated discovery digest

Use a dated discovery digest to report what changed in two held search snapshots and what could actually be read. Keep discovery and excerpt review separate: a ranking reason describes why a metadata hit was surfaced, not why a statement is supported. A denied hit belongs in the digest, without a summary.

### Assemble the digest offline

1. Compare two overlapping, advancing snapshots with the [dated discovery checker](#dated-discovery-delta). Retain the capture windows, ranks and recorded reasons, and the feed and page for each hit. Keep `new` and `revised` separate. For a revised work, retain the earlier and later version in the history. If the last held page has `hasMore: true`, mark the feed incomplete; the digest describes the held pages, not the complete result set.
2. For an approved, already-held copy, check the exact `(source, nativeId, version)` before using the text. Keep the independently recorded SHA-256 of the held source and use the `excerpt.mjs` helper from `research-evidence-extraction` to replay the approved span of UTF-8 text. Retain the source ID, digest, locator, zero-based Unicode code-point offsets (end exclusive), and exact excerpt receipt. Do not substitute another revision, even if the title is identical.
3. Keep the supplied enrichment line in a separate local review record. Bind the review to both snapshot pins, the exact work revision and the pinned excerpt receipt. A reviewer checks that the line is supported by the selected span and that its use is within the recorded access scope. Copy that line as reviewed; do not infer a summary from metadata or automatically assess claim support. A byte match does not establish source identity, permission, or entailment.
4. For a denied metadata-only hit, retain the recorded access state and reason. Leave the enrichment field absent: do not attach a line, excerpt, or summary. Keep denial separate from missing search coverage, and do not treat the digest as authorization to retrieve or share anything.

### Read the synthetic example

The held windows are May 3–9 and May 8–13, 2026. The baseline reached its terminal page. The current `tiles` feed stopped after page 1 with `hasMore: true`; partial coverage is still reported even though one enrichment line was reviewed.

| Bucket | Exact revision | Rank and reason | Access and enrichment |
| --- | --- | --- | --- |
| First seen | `toy-catalog/tile-approved/v1` | 1 · `title-match` | Approved held excerpt, line 2. Supplied line: “The synthetic tray example records two blue tiles.” |
| First seen | `toy-catalog/tile-denied/v1` | 2 · `category-match` | Denied: the held record grants metadata access only. No enrichment. |
| Revised | `toy-catalog/tile-revision/v2` | 3 · `category-match` | No access decision recorded for this version. History retains baseline v1 (May 7) and current v2 (May 10). |

With Node.js 22+, run the synthetic regression **from a repository checkout**:

```text
node --test test/research-scholarly-search/discovery-enrichment-handoff.test.mjs
```

The regression uses fixed pins for the two snapshots, held text, excerpt receipt, and review record. It composes the existing discovery and excerpt tools in a bounded fixture. It is not a bundled digest generator or a general-purpose review validator. It does not test live discovery, retrieval, permission verification, or semantic entailment.

### Dated shortlist and note reconciliation

`datedTriage` accounts for exact work-revision duplicates, out-of-window items, inaccessible items and the dated shortlist. A held note must match the revision and backlink. If a required note is missing or mismatched, the handoff remains open; no note is fabricated or probed on disk.

This is a shortlist-note receipt, not the approved excerpt review in [the discovery digest](#assemble-the-digest-offline).

<a id="fielded-search-intake"></a>

## Replay a held fielded search

Use this offline check to build a held worklist from **reviewed local CSV and JSON pages**. It keeps each exact query, preserves native versioned IDs, and reports a shortfall after exclusions and deduplication. Selecting an ID marks it for follow-up; the checker never acquires or verifies a PDF.

### Prepare the pages and plan

These are version 1 intake formats, not direct provider exports. Save the exact query string, including whitespace, in each page and in the plan. Record `field` as `author`, `keyword`, `category`, or `date`. The checker compares query strings but does not interpret provider syntax or rerun searches.

For CSV, use an envelope header and one envelope record, followed by the hit header and zero or more hit records. For example, save this as `page1.csv`:

```csv
queryId,field,query,number,hasMore
archive,category,"cat:math.LO  OR cat:cs.FL",1,true
id,title,category,date,abstract
math.LO/9708011v1,"Toy gates, first draft",math.LO,1997-08-14,Synthetic abstract.
```

Use LF or CRLF between records. Quote fields containing commas, quotes or line breaks, and double quotes inside quoted fields. An empty abstract cell means metadata only. A JSON page has the same envelope and hit fields; use `null` if the abstract is not held. Save this terminal example as `page2.json`:

```json
{
  "schemaVersion": 1,
  "queryId": "archive",
  "field": "category",
  "query": "cat:math.LO  OR cat:cs.FL",
  "number": 2,
  "hasMore": false,
  "hits": [
    { "id": "math.LO/9708011v2", "title": "Toy gates, second draft", "category": "math.LO", "date": "1997-08-15", "abstract": null }
  ]
}
```

In `plan.json`, declare the expected pages in order and give the exact raw total per query, **before** exclusions and deduplication. Use a reviewed total and terminal expectation rather than deriving them from whatever files happen to be present. Replace the placeholder digests with lowercase SHA-256 hashes of the reviewed **exact bytes** of the respective page files:

```json
{
  "schemaVersion": 1,
  "scope": { "categories": ["math.LO", "cs.FL"], "from": "1997-08-01", "through": "1997-08-31" },
  "minimum": 3,
  "followUp": ["math.LO/9708011v2"],
  "queries": [
    {
      "id": "archive",
      "field": "category",
      "query": "cat:math.LO  OR cat:cs.FL",
      "total": 2,
      "pages": [
        { "format": "csv", "sha256": "PAGE_1_SHA256" },
        { "format": "json", "sha256": "PAGE_2_SHA256" }
      ]
    }
  ]
}
```

Review and pin the exact bytes of `plan.json` independently, including its scope, minimum and `followUp` list (use `[]` for none). Keep the reviewed plan digest separate from the plan and page files. With Node.js 22 or later, run from the project root:

```text
node skills/research-scholarly-search/scripts/check-fielded-search-intake.mjs plan.json PLAN_SHA256 page1.csv page2.json
```

Pass paths in plan order across all queries. Do not shift later files into an earlier missing slot. The check expects 1–32 pages per plan and up to 128 hits per page. Stage inputs as regular files on a local disk, at most 256 KiB each, in UTF-8 without a BOM. JSON with duplicate member names or extra fields is rejected. Dates must be calendar dates (`YYYY-MM-DD`). The bounded ID form accepts bare, explicitly versioned arXiv-style modern IDs (four- or five-digit serials) and legacy archive IDs; it does not accept URLs, unversioned IDs, or revisions with more than six digits.

### Read the receipt

The checker validates the recorded chain separately from screening: each page's query ID, field and query must match the plan, numbering starts at 1, only the last page has `hasMore: false`, and raw counts must match the declared total. Scope uses the recorded category and the inclusive date window. Out-of-scope hits are logged before deduplication. For an exact native ID, identical in-scope hit metadata is merged with all provenance retained; conflicting metadata blocks the worklist. Different versions of a work remain separate. Hit references use 1-based row numbers within the page's hit records.

- **Exit 0, `complete`:** All recorded page checks passed, follow-up IDs resolved, and the worklist meets the minimum.
- **Exit 1, `minimum-shortfall`:** The worklist contains fewer unique in-scope versions than requested. This example yields two versions and a shortfall of one, with only `v2` selected. No candidates are added to reach the minimum.
- **Exit 1, `incomplete-pages` or `conflicting-hit-metadata`:** No worklist or shortfall is reported; inspect query issues or conflicting sightings. **`unresolved-follow-up`:** The worklist and shortfall are reported, but no IDs are selected until all requested IDs resolve to in-scope versions.
- **Exit 2:** An input cannot be opened, exceeds a bound, has a mismatched pin, or fails parsing or schema validation. The checker prints a diagnostic instead of a receipt.

`abstract-only` means an abstract is present in the held page, and `metadata-only` means it is absent. Neither is PDF verification. The receipt always reports `acquisition: not-attempted`. Page completeness is relative to the independently reviewed plan; it is not evidence that the original search was exhaustive, that a provider supplied authentic records, or that any paper supports a claim.

<a id="held-abstract-novelty-triage"></a>

## Triage held abstracts

### Pinned toy abstract reranking

`rerankHeldAbstracts` checks the ordered abstract corpus and declared scorer pins (SHA-256 of compact JSON), then ranks by exact Jaccard ratio over a fixed toy synonym map. Ties use exact ID order. Scores at least three quarters flag novelty review, not a novelty verdict. The toy map is not a general semantic model.

<a id="held-channel-followup"></a>

## Reconcile held channel follow-ups

A follow-up receipt records reconciliation, not a harvest cursor or an approved follow-up.

### Ordered parent and row reconciliation

`replayChannelFollowup({ originals, followup })` takes exactly two held receipts, each with its `channel` and `rows`. First omit `followup` to get `parentSha256` for those receipts in their given order. A held follow-up declares that parent, an original `channel`, and its own `rows`. Each row declares `nativeId`, `namespace`, `identity`, and `version`. Only equal namespace, identity, and version link; titles are not a key. Both original receipts remain visible. The follow-up records `linked` and `appended` decisions with page-independent row locators; stale parents are rejected.

Use the [held byte and capture-pin contract](#windowed-harvest) for these inputs.

<a id="held-citation-leads"></a>

## Check a held citation handoff

Use this offline check after recording citation-chasing routes and reviewing a local bibliography worklist. It checks whether the declared citation keys, record IDs, and versions reconcile to a local BibTeX round-trip receipt. Even a complete handoff leaves every lead **held** and scientific support **not assessed**.

### Record both routes

In this synthetic version 1 ledger, two different routes end at one held candidate. Retain both route records, even when the bibliography reconciles their source IDs to one citation key.

```json
{
  "schemaVersion": 1,
  "routes": [
    { "routeId": "r1", "direction": "backward", "seedId": "seed-a", "seedRevision": "v1", "sourceId": "lead-a", "citationKey": "SyntheticHold", "version": "final" },
    { "routeId": "r2", "direction": "forward", "seedId": "seed-b", "seedRevision": "v2", "sourceId": "lead-b", "citationKey": "SyntheticHold", "version": "final" }
  ]
}
```

`seedRevision` identifies the declared seed snapshot; the checker does not independently verify seeds or citation edges. `sourceId` is the candidate record ID in the reviewed worklist. `version` must match both the route's source record and the record retained for that exact citation key. Use distinct route IDs; relabeling an otherwise identical declaration does not create another route.

### Check the pinned files

Run the local bibliography `round-trip` check on a reviewed worklist and the candidate BibTeX export. Save its JSON output as the receipt (including a mismatch receipt, if produced). Keep the input files unchanged and use the lowercase SHA-256 of each file's **exact bytes**, from your reviewed snapshots. The receipt must name the same worklist and export pins supplied to the checker. A receipt documents local comparison, not external verification or authenticity; use one produced by your own local check.

From the project root, substitute the four recorded digests for the placeholders:

```text
node skills/research-scholarly-search/scripts/check-held-citation-leads.mjs ledger.json LEDGER_SHA256 worklist.json WORKLIST_SHA256 export.bib BIBTEX_SHA256 receipt.json RECEIPT_SHA256
```

- **Exit 0, `complete`:** The declared routes reconcile, and the export matches its reviewed worklist. No lead is promoted.
- **Exit 1, `blocked`:** A reconciliation or round-trip finding remains. For example, removing `SyntheticHold` yields `bibtex-record-missing`; leaving the key in place but changing its version from `final` to `draft` yields `bibtex-field-changed` on `version`.
- **Exit 2:** An input is unreadable, has a stale pin, or violates the input contract. Files must be regular local files of at most 1 MiB. Duplicate JSON members and duplicate or case-colliding receipt keys are rejected.

This checker does not search, access providers, edit input files or manuscripts, or determine whether the bibliography is exhaustive. It consumes a round-trip receipt rather than diagnosing BibTeX syntax itself. Separate malformed-brace versus duplicate-BibTeX-key repair reporting, and a demonstrated unresolved DOI/version conflict with originals unchanged, are outside this check.

<a id="held-citation-projection"></a>

## Replay a held citation projection

Use `deriveCitationReceipt` from [`check-held-citation-projection.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-held-citation-projection.mjs) to count distinct directed citations in a pinned local export without losing repeated row locations. The receipt describes the saved scope. It does not query an index, certify branch status, or assess scientific support.

Pass four arguments in order: the hold `Buffer`, its expected lowercase SHA-256, the export `Buffer`, and its expected lowercase SHA-256. Use pins recorded when the inputs were frozen; do not regenerate them to accept drift. Each input is limited to 16 KiB and must be UTF-8 without a BOM.

- **Hold:** JSON tuple `[2, works, similarityOnlyPairs, branches]`. Provide 2–64 distinct work IDs (1–64 ASCII characters, starting with a letter or digit, with `.`, `_`, `@`, and `-` also allowed after the first character). Use `[]` if there are no similarity-only pairs. Provide exactly one `[work, status]` row per work for its outgoing expansion in the saved scope. Status is `complete`, `unavailable`, or `unqueried`.
- **Export:** TSV with header `citing<TAB>cited` and at most 256 data rows. LF and CRLF are supported. Both endpoints must be declared works; self-edges are invalid. Identical directed pairs count once; the reverse edge is distinct.
- **Receipt:** Each distinct edge retains every matching one-based TSV line number (the header is line 1) and the original export digest. Each co-citation witness cites both works in its pair; each coupling witness is a reference cited by both works in its pair. Weight counts distinct witnesses, not TSV rows. The witness edges point back to all matching original rows. Similarity-only pairs do not contribute to either projection.
- **Coverage:** Each branch points to its row in the original hold by digest and JSON Pointer. Only a declared `complete` branch gets an outgoing edge count, which can be zero. An `unavailable` or `unqueried` branch gets `null` even when the export contains a held edge from it, and makes overall coverage `partial`.

For example, four saved rows `A→C`, `B→C`, `A→D`, `A→C` yield three directed edges. `A→C` points to lines 2 and 5. There is one co-citation witness for `C` and `D` (the work `A`) and one coupling witness for `A` and `B` (the reference `C`). With `D` unavailable, the receipt reports partial coverage, not a completed empty branch for `D`.

From the repository root, run the synthetic fixture and rejection checks with `node --test test/research-scholarly-search/scripts/check-held-citation-projection.test.mjs`.

<a id="held-citation-worklist-replay"></a>

## Replay a held citation worklist

Use the [local replay module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-held-citation-worklist.mjs) with recorded, version-qualified work IDs. Keep the source records with the receipt: row numbers are one-based positions in the supplied arrays, and the snapshot SHA-256 identifies the serialized inputs, not an authenticated source. The helper does not fetch references, verify scientific support, or establish that an index was searched.

### Inputs and decisions

- `rankLeadRoutes(routes)` takes `{lead, seed, via, reason}` rows. It emits one row per exact lead ID, retains all route records, and orders leads by descending distinct seed count, then ascending ID. Repeated routes from one seed do not increase rank.
- `deriveWorklist({asOfYear, works, sourceCoverage, references, similarity})` takes 2–64 `{id, year, field}` works and up to 256 reference rows. Use `null` for missing year, field, or citation role. Source reference rows are `{citing, cited, role}` and always point from citing to cited, even if encountered in a forward search. Similarity is an optional array of unordered ID pairs; it cannot double as a citation. The existing projection helper also bounds its input to 16 KiB per payload.
- List every in-scope branch as `{source, work, direction, status, reason}`. Use `forward` or `backward`, and `complete`, `unavailable`, `partial`, or `unqueried`. A complete branch has `reason: null`; give each other branch a reason code. An omitted branch is not evidence of zero results. Citation degrees are raw counts of accepted edges, not provider totals. The replay excludes unresolved endpoints and same-work loops, retaining duplicate rows as separate evidence for a single oriented edge. It does not identify same-author citations across different works.
- Shared references and co-citations are separate projections. Order each by descending number of distinct witnesses, then by the ascending pair of work IDs. A recorded citation role stays with its source row; neither frequency nor topology assigns a role. Publication age is the snapshot year minus the held publication year. Without a field-and-age benchmark, normalized metrics stay `null` and missing labels remain missing.
- `compareWorklistDegrees(before, after)` compares two derived receipts. Report raw degree deltas only for identical node sets and identical complete branch declarations. With changed or incomplete declared coverage, show the raw snapshot counts separately and leave trends `null`. Matching declarations establish comparability only within that recorded scope, not across unrecorded provider changes.
- `reconcileNetworkMap(input, {seed, held, clusterMethod})` checks provider declarations `{citing, cited, provider}` against the separate source reference rows. An exact match takes precedence; if only the reverse matches, reject the declaration and show the oriented source edge and reference rows. A declaration matched in neither direction remains `provider-only`, outside the citation graph. Record `{name, revision}` for the clustering method without claiming it ran.
- For the whole worklist, serialize the derived receipt as JSON. For only the directed citation layer, `exportCitationGraph(graph)` returns node-link JSON with `id` nodes, `source`/`target` edges, and coverage and exclusions in graph attributes. Similarity, rank projections and provider-only declarations stay in the full receipt or map, not in the citation layer.

### Source-checkout verification

From the checkout root, run:

```sh
node --test test/research-scholarly-search/scripts/check-held-citation-worklist.test.mjs
```

The first fragment separately replays route ranking, age and field gaps, and two neighborhood fixtures. The second separately replays changed-coverage comparisons, typed mapping, direction reconciliation, and node-link export. All observations use fictional library-design records. No live search, clustering run, PDF extraction, native rendering, or human assessment is implied.

### Claim-linked review worklists

`citationWorklist` joins exact claim IDs to held candidate keys and the exact query IDs that found them. It rejects out-of-scope candidates and ranks the rest by distinct title/claim word overlap, then key. A metadata-only hit remains a lead regardless of rank. A support proposal requires a supplied passage review tied to the claim, work revision and locator; the helper does not judge the passage. The annotated copy retains unsupported rows and is separate from the original. Subsection plans count existing keys once and propose only reviewed, scope-matching, unused keys for that subsection. An unmet minimum stays visible.

### Declared context seeds

`selectSeeds` chooses reports that add a declared context, preferring more new contexts, then supplied priority, then exact report ID. It selects at most one report per declared cohort and keeps the other reports' lineage in the worklist. This is a bounded rule, not an appraisal or independent confirmation of cohort identity.

### Collaboration counts

`collaborationCounts` adds full and fractional counts for distinct papers. The fractional method divides one unit per collaborative paper over its unordered author pairs. An exact duplicate contributes nothing and a conflicting author list fails reconciliation.

For directed citation topology, witnesses and comparable raw degrees, reuse [the worklist inputs and decisions](#inputs-and-decisions).

<a id="held-dated-channel-signals"></a>

## Held dated channel signals

Use the [local replay helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-concept-grid-discovery-and-channel-signal-replay.mjs) to summarize recorded channel snapshots without inferring a trend. This replay uses synthetic records; it does not observe live channels.

### Observed channel shares

Pass the planned channels and at most one dated snapshot per channel to `signalLedger`. For each observed channel, retain the date, match count, and denominator. Compute the share as `matches / denominator` within that channel only. The denominator must be a positive integer, and the match count must be an integer between zero and the denominator. A planned channel with no snapshot is unobserved: it has no date, denominator, or share. It is not a measured zero.

| Channel | Held snapshot date | Matches / denominator | Share |
| --- | --- | --- | --- |
| Noticeboard | 2026-02-02 | 4 / 20 | 20% |
| Bulletin | 2026-02-03 | 5 / 100 | 5% |
| Gazette | Unobserved | Unknown | Unknown |

These are separate cross-channel observations, not a change between dates. They do not establish a comparable time series.

### Keep the post and event separate

Pass an optional isolated post and dated event separately from the snapshots. In the fixture, the isolated bulletin post is held outside both denominators and marked `includedInRates: false`. The nearby reading-room opening is retained as context, not added to the counts. Its timing does not establish causation.

From the checkout root, run `node --test test/research-scholarly-search/concept-grid-discovery-and-channel-signal-replay.test.mjs` to replay the synthetic snapshots, missing channel, outlier, and event cases.

<a id="held-harvest-coverage-and-followup-replay"></a>

## Held scholarly search replays

The [local replay helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-held-harvest-coverage-and-followup-replay.mjs) uses fictional records. It does not execute queries, harvest metadata, access full text, authenticate an authority or approve a follow-up.

### Restart an interrupted harvest

See [windowed harvest](#windowed-harvest) and [ordered follow-up reconciliation](#ordered-parent-and-row-reconciliation).

### Keep coverage scoped to the actual route

See [route roles and attempt outcomes](#route-roles-and-attempt-outcomes) and [the concept mapping receipt](#translation-and-controlled-term-export).

### Separate publication metadata, indexing, and access

See [publication, indexing and attributed access](#publication-indexing-and-attributed-access).

### Crosswalk public institute IDs with held evidence

See [institute redirects and name candidates](#institute-redirects-and-name-candidates).

<a id="held-harvest-tombstone-replay"></a>

## Replay a held metadata harvest

Use this check when two saved metadata batches overlap and the cursor for the next batch has expired. The check reads only the bytes you supply. It cannot contact a provider, renew a cursor, or fetch a paper.

### Run the synthetic replay

From the checkout root, using Node.js 22 or later:

```sh
node --test test/research-scholarly-search/scripts/check-held-harvest-tombstone-replay.test.mjs
```

The first batch leaves `synthetic-page-2` pending. The second batch matches that checkpoint, repeats one observation, replaces its metadata with a newer observation, and records a tombstone for `record-02`. Another observation of `record-02` after the tombstone stays in history without reviving it; `record-020` is unaffected. A separate held receipt marks `synthetic-page-3` expired. The report keeps that cursor and the last good batch pin, with `complete: false`.

### Supply held inputs

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-held-harvest-tombstone-replay.mjs) exports `replayHeldHarvest({ first, second, expiry })`. Supply each input as `{ bytes: Buffer, sha256 }` with the independently recorded lowercase SHA-256 of those exact UTF-8 JSON bytes. Each input is capped at 64 KiB and each batch at 100 rows. Use date-only `YYYY-MM-DD` values and exact, case-sensitive synthetic identifiers and cursor labels. Do not supply credentials, full text, or live provider tokens. Malformed, mismatched, or unpinned inputs throw without producing a report.

- A batch has `{ source, page, capturedOn, parentSha256, requestedCursor, nextCursor, rows }`. The first uses `page: 1` and `null` for both parent and requested cursor. Omit `second` to inspect the interrupted checkpoint. The second uses `page: 2`, the same source, the first batch's exact pin, and its saved cursor. `nextCursor: null` is an explicit terminal batch; otherwise the cursor must advance.
- A metadata row has `{ id, kind: 'metadata', sourceDate, title }`. A tombstone has exactly `{ id, kind: 'deleted', sourceDate }`. `sourceDate` is the source's record datestamp, not the batch capture date. Both are kept in history, along with the originating page and pin.
- The optional expiry receipt has `{ source, afterPage: 2, batchSha256, cursor, observedOn, status: 'expired' }`. It must match the second batch's pin and saved cursor. It changes the resume state to `expired` without advancing the checkpoint or substituting a new cursor.

### Read the result

Each exact ID has one current observation and a history in receipt order. Repeats do not create another current record, and older same-kind observations do not displace newer ones. A tombstone takes precedence over metadata for that ID throughout the held replay: a later metadata observation is not proof that the source restored it. For live entries use only records whose `current.kind` is `metadata`.

`complete` describes the held sequence only: an explicit terminal batch can set it to `true`; a missing terminal batch or recorded expiry cannot. Pins verify byte identity, not provider authenticity, corpus completeness, or permission to retrieve anything. The checker does not save state to disk; retain the pinned inputs to replay the checkpoint.

### Windowed harvest

`replayWindowedHarvest({ first, second, windows })` adds a separate held list of inclusive `{ batchSha256, from, through }` windows to the existing batch schema. Supply only page 1 and its window while interrupted; on replay supply page 2 and both windows. Windows must overlap and advance, and each source datestamp must be inside the window for its own page. `uniqueIdentityCount` includes tombstoned identities; it is not a live-record count. Check the distinct-ID count alongside each identity’s history using [the existing replay result](#read-the-result). A terminal page closes only the held sequence.

The held replay inputs use `{ bytes, sha256 }`, with a Buffer containing compact UTF-8 JSON followed by LF (maximum 64 KiB) and the expected SHA-256 of those exact bytes. For an actual replay, obtain pins from the reviewed capture record; hashing arbitrary data does not authenticate it.

### Repository license sidecar

Call `reconcileHeldRepository({ first, second, licenses })`. The first two inputs use the existing [held metadata harvest format](#supply-held-inputs). Use independently reviewed pins: `licenses` is separately pinned compact UTF-8 JSON with final LF (up to 64 KiB):

- `batchSha256s`: the two batch pins in order.
- `permit`: the exact license codes allowed by this local manifest policy.
- `observations`: one `{ page, id, sourceDate, license }` per distinct metadata key in the two batches, including overlaps and suppressed metadata but excluding tombstones.

The replay rejects a sidecar with missing or extra observations or conflicting license codes for the same native revision. It reports withdrawals, revisions, retained duplicates, and changes of license separately. The manifest contains only the current, non-withdrawn records whose exact license codes are allowlisted. It contains IDs, source dates, license codes, and batch pins, not download locations. A remaining cursor makes the result nonexhaustive; an unobserved record is not a withdrawal. The permit list is an input policy, not a determination of legal rights or authorization to retrieve files.

<a id="held-index-coverage-and-query-translation"></a>

## Held scholarly-index coverage

These records use fictional transit research, invented numeric identifiers, and simulated index exports. Do not resolve the identifiers or run the queries. The saved translation is an input receipt, not a live rewrite. The page excerpt is a supplied fixture transcription with a page locator; this worksheet does not extract or authenticate PDFs.

### Cross-index coverage worksheet

Keep the submitted and captured query strings separate. A resume can append only the next page; hold a terminal attempt that fails its sentinel check without replacing earlier pages. Keep requests and individual summary outcomes in the batch ledger. A missing summary is not a provider-confirmed absence. When alias mappings disagree, retain all candidates and do not choose one.

```json pubmed
{
  "search": {
    "submitted": "\"Transportation\"[MeSH Terms] OR \"night bus\"[Title/Abstract]",
    "translation": "\"transportation\"[MeSH Terms] OR \"night bus\"[Title/Abstract]",
    "expectedIds": ["910000001", "910000002"],
    "pages": [{"number":1,"hasMore":true,"rows":[{"id":"910000001","terms":["Transportation"]}]}]
  },
  "resume": [
    {"number":2,"hasMore":false,"rows":[{"id":"910000003","terms":["Transportation"]}]},
    {"number":2,"hasMore":false,"rows":[{"id":"910000002","terms":[]}]}
  ],
  "aliases": [
    {"alias":"report-a","id":"910000001"}, {"alias":"report-b","id":"910000002"},
    {"alias":"shared-label","id":"910000001"}, {"alias":"shared-label","id":"910000002"}
  ],
  "batches": [
    {"id":"batch-1","requested":["910000001","910000002","shared-label"],"summaries":[{"id":"910000001","title":"Night bus signage"}]},
    {"id":"batch-2","requested":["910000002","910000004"],"summaries":[{"id":"910000002","title":"Stop maps"}]}
  ]
}
```

For each language export keep its source query and its translated query. Count a work once only on an exact shared identifier and version. A blocked native index is unsearched, with no result count. A theme citation must name the held export row, PDF label, one-based page and verbatim supplied excerpt.

```json bilingual
{
  "exports": [
    {"index":"en-toy","language":"en","native":"night bus AND sign","translated":"bus nocturno AND señal","rows":[{"id":"en-shared","exactId":"toy:shared","version":"published"},{"id":"en-only","exactId":"toy:en-only","version":"published"}]},
    {"index":"es-toy","language":"es","native":"bus nocturno AND señal","translated":"night bus AND sign","rows":[{"id":"es-shared","exactId":"toy:shared","version":"published"},{"id":"es-only","exactId":"toy:es-only","version":"published"}]}
  ],
  "blocked":{"index":"es-native-archive","language":"es","native":"mapa de parada","reason":"No fixture access entitlement"},
  "pdfPages":[{"index":"es-toy","id":"es-shared","pdf":"stop-signs-fixture.pdf","page":3,"text":"Señales de parada\nEl mapa marca la parada nocturna con un círculo.\nFin de la sección."}],
  "excerpts":[{"theme":"Stop markers","index":"es-toy","id":"es-shared","pdf":"stop-signs-fixture.pdf","page":3,"text":"El mapa marca la parada nocturna con un círculo."}]
}
```

The first held page is incomplete; the rejected terminal attempt does not add `910000003`. Only the repaired second page recovers both sentinels. The bilingual exports contain four sightings of three unique works. The blocked archive contributes no sightings, not a zero-result search. The two sightings of the shared work are retained. Compare the theme’s verbatim text with the held transcription only: the native PDF observation remains open, with neither extraction nor a judgment about the theme.

### Scholarly index coverage receipt

The work and institution deliberately share a numeric suffix. Keep the type prefix. Normalize publication and dated affiliation rows separately and do not treat a shared author label as a person ID. Page 1 advertises continuation; page 2 is not held. The aggregate can report one observed work, but must withhold an exact total for the window.

```json openalex
{
  "pages":[{"number":1,"hasMore":true,"rows":[
    {"id":"https://openalex.org/W910000001","title":"  Night bus signage  ","publication_year":2024,"affiliations":[
      {"institution_id":"https://openalex.org/I910000001","date":"2024-03-15","authorAlias":"A. Marker"}
    ]}
  ]}],
  "authorIds":["https://openalex.org/A910000001","https://openalex.org/A910000002"],
  "aliases":[{"alias":"A. Marker","id":"https://openalex.org/A910000001"},{"alias":"A. Marker","id":"https://openalex.org/A910000002"}]
}
```

### Translation and controlled-term export

Map each concept's MeSH and title/abstract alternatives to the second fixture dialect. The second dialect has no proximity operator: its AND replacement is broader and is not an equivalent translation. Check both sentinels against the rows actually held in each dialect. In the separate paginated import, page 2 still advertises continuation, so `910000001` can be counted once without claiming completeness. Two rows with matching titles but no exact PMID remain unlinked.

Use `mapConcepts` for the exact dialect forms. In `withoutControlledVocabulary`, a dialect that lacks a thesaurus also drops the mapped controlled heading; this is not equivalent coverage. Apply [route attempt semantics](#route-roles-and-attempt-outcomes) without borrowing totals or sentinels across providers.

```json concepts
{
  "blocks":[
    {"id":"setting","mesh":"Transportation","freeText":["night bus"]},
    {"id":"aid","mesh":"Signs and Symbols","freeText":["stop map"],"proximity":{"terms":["tactile","map"],"distance":3}},
    {"id":"use","mesh":"Orientation","freeText":["wayfinding"]}
  ],
  "sourceExport":{
    "submitted":"(\"Transportation\"[MeSH Terms] OR \"night bus\"[Title/Abstract]) AND (\"Signs and Symbols\"[MeSH Terms] OR \"stop map\"[Title/Abstract] OR \"tactile map\"[Title/Abstract:~3]) AND (\"Orientation\"[MeSH Terms] OR \"wayfinding\"[Title/Abstract])",
    "ids":["910000001","910000002"]
  },
  "targetExport":{
    "submitted":"(CONTROLLED(\"Transportation\") OR TIAB(\"night bus\")) AND (CONTROLLED(\"Signs and Symbols\") OR TIAB(\"stop map\") OR (TIAB(\"tactile\") AND TIAB(\"map\"))) AND (CONTROLLED(\"Orientation\") OR TIAB(\"wayfinding\"))",
    "ids":["910000001","910000002","910000005"]
  }
}
```

```json controlled
{
  "expectedIds":[],
  "pages":[
    {"number":1,"hasMore":true,"rows":[{"id":"row-a","pmid":"910000001","title":"Night bus signage","terms":["Transportation"]},{"id":"row-b","title":"Stop map notes","terms":["Signs and Symbols"]}]},
    {"number":2,"hasMore":true,"rows":[{"id":"row-c","pmid":"910000001","title":"Night bus signage","terms":["Transportation"]},{"id":"row-d","title":"Stop map notes","terms":["Signs and Symbols"]}]}
  ]
}
```

From the checkout root run `node --test test/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.test.mjs`. The replay only checks held inputs. It does not attest to actual index coverage, live syntax support, identifier ownership, access entitlement or native PDF extraction.

### Held title blocks and screening receipts

In the held `kite-vocab-02` release, `Kite Labels` is a child of `Kite Storage`. The `Kite Storage` heading branch returns `parent` without explosion and `parent`, `child` with it. The independent abstract phrase branch (`Paper kites`) returns `unindexed`. Use `vocabularyBranches` for the three distinct branches. The two toy dialects encode title-only concept blocks; use `assessTranslation` to compare the exact forms. Removing the brace phrase delimiters changes the submitted constraint; the held draft also lacks `brace:eligible`. Either defect blocks handoff. `screeningExports` binds the corrected attempts’ exact submitted strings and held IDs, including sentinel sightings. Keep any supplied capture dates with their source attempt; this toy pair does not supply dates. The existing study-screening checker reconciles the two corrected records as declared links to one fixture report; the test checks the receipt's input digest, which binds the corrected export digests, IDs and links.

| Corrected terminal export | Exact submitted string | Held sentinel |
| --- | --- | --- |
| `square-final` | `("paper kites"[ti] OR pinwheels[ti]) AND ("blue labels"[ti] OR shelves[ti])` | `square:eligible` |
| `brace-final` | `TITLE({paper kites} OR pinwheels) AND TITLE({blue labels} OR shelves)` | `brace:eligible` |

The `brace-draft` variant removes the braces around `paper kites`. Both final export rows link to `kite-report` in the synthetic handoff.

The synthetic input digest binds a fixture handoff only. It does not record a screening decision, eligibility, authorization, or approval. Do not run or assume live support for these dialects.

### Language and regional coverage

Keep the original submitted string, the labeled fixture translation and the original-script titles. Compare UTF-8 bytes after decoding and re-encoding. Reconcile only on exact DOI and declared version: four sightings across two recorded queries yield three works, with two hits in each query. That is coverage of the fixture window, not index exhaustiveness.

Compare the held submissions and native hit sets against a predeclared collection plan and expected records. An omitted collection was unsearched, not empty. A missing sentinel in a held export is a coverage risk even when its terminal page was recorded. Do not interpret it as proof that the work is absent from the index.

In the regional variants `toy-pt-coast` finds `pt-kite`, while `toy-es-harbor` misses `es-kite` and `toy-es-river` was omitted. In the separate Chinese/English sentinel fixture, the city’s Chinese query misses `zh-color` while the English query finds `en-color`; `toy-zh-hills` was unsearched.

See [the original-script language inputs](#english-and-chinese-coverage) and [the regional and sentinel inputs](#regional-collections-and-known-results).

### Bounded held query revision

`reviseHeldQuery` compares two held attempts for the same plan query. It permits at most one new allowlisted synonym, reports exact old and new strings and reasons for rejected terms, and pins both held attempts. The sentinel can be reported restored only if absent before and present after. This is a held coverage comparison, not proof that the synonym caused the change or that search coverage is complete.

<a id="held-native-identity"></a>

## Reconcile held native identities

These fictional records are not authority authentication or real entity resolution.

### Work, person and venue IDs

The saved terminal CS page groups repeated DOI sightings as one work. It keys people by scoped ID and venues by authority URL, never by their display labels or the work DOI. The third sighting has no venue identifier and stays unresolved. A terminal page marker is not a coverage claim for the entire index.

In `reconcileCsPage`, `cs:north` and `cs:south` share the DOI `10.0000/kite` (the second sighting uses uppercase `KITE`) but have distinct person IDs `fictional-cs/rq-1` and `fictional-cs/rq-2`. Their venue authority URLs are `https://kite-index.invalid/venue/ks` and `https://kite-index.invalid/venue/kss`. The `cs:unresolved` row repeats `rq-1` but has no DOI or venue authority URL. Do not resolve these fictional identifiers.

### Institute redirects and name candidates

`crosswalkHeldInstitutes(held, lookup)` uses a named `authority`, an `institutes` list of `{ id, label, aliases }`, and `redirects` with `{ obsoleteId, currentId, originalAlias, locator }`. An `{ kind: "obsolete-id", value }` lookup resolves only to a single current ID named by a held redirect. Keep the original alias, current aliases, locator, and SHA-256. Conflicting redirects remain ambiguous. A `{ kind: "name", value }` lookup can suggest candidates using held labels and aliases; similarity or even one name candidate does not establish identity.

Use the [held byte and capture-pin contract](#windowed-harvest) for these inputs.

<a id="held-native-work-facets"></a>

## Replay held native work facets

Use these local receipts for synthetic metadata. They do not query an index or fetch content.

### Pinned topic facet pages

Call `replayHeldTopicFacets({ bytes, sha256 })` with the independently recorded SHA-256 of the exact compact UTF-8 JSON bytes, including the final LF. The input is `{ branches: [{ id, pages }] }`, with up to four branches, two pages per branch, 100 rows per page, and 64 KiB total. A page has `{ number, cursor, nextCursor, rows }`. Start at page `1` with `cursor: null`, and bind a continuation to the previous page's `nextCursor` in the same branch. A last page with a non-null `nextCursor` is partial; its counts describe only received rows.

A row has `{ id, title, authors, doi, topics }` and optional boolean `open_access`. Each author has `{ id, display_name }`. Author identity uses the native ID, not the name. Keep the [access outcomes](#publication-indexing-and-attributed-access) distinct when mapping optional `open_access`. Repeated native work IDs must agree on mapped metadata; additional topics can appear on later pages. Count distinct native work IDs for the denominator and distinct `(work ID, topic)` pairs for memberships. One work in two named topics counts as one unique work and two memberships. Neither the counts nor the IDs are merged across branches.

The paper branch has two complete pages; the pigments branch has one observed membership and an outstanding cursor, not an exact final total.

See [the held page inputs](#access-fields-and-pagination).

### Author-year counts

`authorYearReceipt(branches)`: Give each branch an `id`, `authorId`, `authorName`, and one or two ordered `pages` (`number`, `cursor`, `nextCursor`, `rows`). Start at page 1 with `cursor: null`; the last page is terminal only if `nextCursor: null`. Rows carry work `id`, `title`, `publication_year`, `authors` (`id`, `display_name`), `doi` (nullable), and optional boolean `open_access`. A row must match its branch's author ID and name. Use the [held facet contract](#pinned-topic-facet-pages) for continuity and metadata, including unknown access. Year counts deduplicate by work ID within a branch; a partial branch exports observed counts and a pending cursor, but its exact counts stay `null`.

See [what the emitted fingerprints cover](#comparable-indexed-year-pairs).

<a id="held-output-relationship-handoff"></a>

## Held output relationship handoff

This offline example uses first-party synthetic economics metadata. The series, records, captures and `.invalid` locators are invented; none is an upstream citation, permission claim, or fetch target. The fallback models an authorized public series metadata listing. No full text or data files were acquired, and the handoff does not authorize access to them.

The primary index attempt failed without a usable response. Its coverage remains unknown. Two captured fallback pages cover the exact four records reported by that listing, not the primary index or the wider literature.

### Recorded search

The fallback page numbers and ordered IDs below are the basis for local paging verification.

```json
{
  "schemaVersion": 1,
  "kind": "search-export",
  "protocolRevision": "synthetic-series-v1",
  "queries": [
    {
      "id": "primary",
      "provider": "Synthetic Economics Index",
      "query": "series:fixture:econ:regional-markets",
      "filters": "metadata and linked outputs",
      "status": "failed",
      "executedOn": "2025-02-03",
      "reason": "Index unavailable; no usable response captured.",
      "totalKind": "unknown",
      "reportedTotal": null,
      "expectedIds": [],
      "pages": []
    },
    {
      "id": "fallback",
      "provider": "Synthetic Regional Markets Series Listing",
      "query": "series:fixture:econ:regional-markets",
      "filters": "metadata and linked outputs",
      "status": "complete",
      "executedOn": "2025-02-03",
      "totalKind": "exact",
      "reportedTotal": 4,
      "expectedIds": [
        "market-wp-r1",
        "market-wp-r2",
        "market-article",
        "market-data-v1"
      ],
      "pages": [
        {
          "number": 1,
          "hasMore": true,
          "recordIds": [
            "market-wp-r1"
          ]
        },
        {
          "number": 2,
          "hasMore": false,
          "recordIds": [
            "market-wp-r2",
            "market-article",
            "market-data-v1"
          ]
        }
      ]
    }
  ]
}
```

### Held handoff

Keep all four identities distinct. Read `revision-of` from the newer to the older working paper, `published-as` from the revised working paper to the article, and `has-associated-dataset` from the article to the dataset. These are metadata relationships, not deduplication rules or claims that the records support a research finding.

```json
{
  "schemaVersion": 1,
  "kind": "held-output-relationship-handoff",
  "seriesHandle": "fixture:econ:regional-markets",
  "status": "held",
  "fallback": {
    "queryId": "fallback",
    "scope": "authorized-public-metadata-only",
    "captures": [
      {
        "id": "series-capture-p1",
        "page": 1,
        "locator": "https://regional-markets.invalid/series?page=1",
        "capturedOn": "2025-02-03",
        "origin": "first-party-synthetic"
      },
      {
        "id": "series-capture-p2",
        "page": 2,
        "locator": "https://regional-markets.invalid/series?page=2",
        "capturedOn": "2025-02-03",
        "origin": "first-party-synthetic"
      }
    ]
  },
  "primaryCoverageGap": {
    "queryId": "primary",
    "status": "unavailable",
    "reason": "Index unavailable; no usable response captured.",
    "coverage": "unknown",
    "confirmedEmpty": false
  },
  "records": [
    {
      "id": "market-wp-r1",
      "kind": "working-paper",
      "version": "r1",
      "captureId": "series-capture-p1"
    },
    {
      "id": "market-wp-r2",
      "kind": "working-paper",
      "version": "r2",
      "captureId": "series-capture-p2"
    },
    {
      "id": "market-article",
      "kind": "journal-article",
      "version": "version-of-record",
      "captureId": "series-capture-p2"
    },
    {
      "id": "market-data-v1",
      "kind": "dataset",
      "version": "v1",
      "captureId": "series-capture-p2"
    }
  ],
  "edges": [
    {
      "from": "market-wp-r2",
      "type": "revision-of",
      "to": "market-wp-r1",
      "captureId": "series-capture-p2"
    },
    {
      "from": "market-wp-r2",
      "type": "published-as",
      "to": "market-article",
      "captureId": "series-capture-p2"
    },
    {
      "from": "market-article",
      "type": "has-associated-dataset",
      "to": "market-data-v1",
      "captureId": "series-capture-p2"
    }
  ]
}
```

<a id="held-passage-retrieval"></a>

## Replay scoped held passages

Use fictional, locally supplied passage records. This replay does not extract native PDF text, interpret images or grant access.

### Scoped literal passage replay

Give the [fixture checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-notebook-retrieval-translation-and-screening-exports.mjs) pre-extracted passage rows with stable notebook IDs, sections, versions and exact locators. A missing PDF has `passages: null`. The snapshot hashes the corpus ID, version and ordered passage rows; retrieval applies the scope before matching passage text. The query is a case-sensitive literal. Rank by non-overlapping occurrence count and break ties by passage ID. Expected hit coverage is measured against declared passage IDs, not all relevant literature.

The north `results` scope at `v2` contains two parsed-PDF rows and one missing PDF. The exact phrase returns only `pdf-a` (`p-a`, page 2); the appendix has the same phrase, but its hit is excluded. The separate north `notes` scope yields the note and figure-caption derivative, excludes `p-old` at `v1`, and recovers both declared expected hits. The identically titled south notebook has its own source rows.

A nonblank search for `cardboard boats` returns `checked-zero` in the available south scope but `index-unavailable` if there is no index. The same query in the north results scope gives `partial-zero` because a PDF is missing. A blank query is invalid, not a zero-result search.

### Verbatim clause receipts

Answer checks attach exact source locators to verbatim fixture statements; a missing clause blocks the combined answer even when another clause is present. Rank does not establish support.

A literal fixture match does not establish entailment. For native extraction, use the separate [criterion-ordered PDF checks](references-2.md#check-the-handoff-in-criterion-order).

<a id="held-patent-family-events"></a>

## Replay held patent events

### Recorded family events and ownership

Link both toy publications and the prosecution event by exact recorded identifiers. Keep publication, event and ownership-record dates separate. The competing names are unresolved metadata; nothing here establishes an owner or legal status.

In the [held timeline inputs](#patent-family-event-timeline), the event belongs to the second publication and the ownership record names the first. This is a recorded timeline, not a [directed patent citation projection](#patent-family-projection).

<a id="held-patent-family-projection"></a>

## Held patent-family projection

Use this offline replay to compare publication and family graph measures without losing citation direction or row provenance. The library-sign publications are fictional.

### Patent-family projection

1. Pass `replayPatentFamilies` the held UTF-8 JSON bytes and their fixed SHA-256 pin. For the [frozen patent snapshot](#patent-family-projection), use the body of the sole `patent-snapshot` fence, with LF line endings and no final LF. Do not reserialize the JSON or replace the pin if the bytes do not match.
2. Preserve every directed `citing` to `cited` row, with the snapshot digest and its JSON pointer (`/citations/<index>`). Do this even if two rows map to the same undirected edge or to a loop after family collapse.
3. Separately build the simple undirected graphs at the publication and family levels. For the family graph, replace each endpoint with its family. In each projection, discard loops and fold parallel pairs, including citations in opposite directions, into a single edge. Rank by projected degree (the number of neighbors) and count bridges (edges whose removal disconnects their endpoints).

The six publications form a tree with five bridges. Collapsing the two shelf-sign publications into one family creates a triangle and leaves two bridges. The difference is a property of the projected graph, not grounds for inferring technical support from a citation or from graph rank.

<a id="held-publication-trends"></a>

## Compare held publication trends

These fictional counts describe supplied records; they do not query an index or perform an access check.

### Annual count and share example

From the checkout root, use Node.js with ES module support. Pass already held JSON-shaped values. This example compares annual counts for fictional school workshops:

```sh
node --input-type=module -e '
import { publicationTrend } from "./skills/research-scholarly-search/scripts/check-held-search-coverage-receipts.mjs";
const exact = (year, outputs, corpusTotal) => ({ year, index: "school-index", corpus: "reports", state: "exact", outputs, corpusTotal, reason: null });
console.log(JSON.stringify(publicationTrend({ index: "school-index", corpus: "reports", series: [{ topic: "workshops", buckets: [exact(2030, 8, 32), exact(2031, 24, 64)] }] }), null, 2));
'
```

The raw count grows by 200%; the share of indexed output rises from 25% to 37.5%, or 50% relative growth.

### Comparable indexed year pairs

`publicationTrend({ index, corpus, series })`: Each series names a `topic` and supplies ordered annual `buckets`. Each bucket names its `year`, `index`, `corpus`, `state`, `outputs`, `corpusTotal`, and `reason`. Exact buckets must use the declared index and corpus, with a positive corpus denominator consistent across topics for that year and a `null` reason. Mark index-lagged numbers `truncated`, measures from another index `proxy`, and absent numbers `unavailable`. These buckets need a reason and a `null` denominator; unavailable outputs are also `null`. Only adjacent exact years with a positive base count produce growth. Rank topics by relative growth in indexed share within the same year pair; never rank a proxy, unavailable year, or truncated year. Acceleration is the difference between successive comparable normalized growth rates.

Where emitted, SHA-256 values fingerprint the JSON-shaped input or the named local projection serialized with `JSON.stringify` and a trailing LF. They do not authenticate any source system.

<a id="held-route-coverage"></a>

## Evaluate held route coverage

These fictional attempts do not establish equivalent coverage or run a provider query.

### Route roles and attempt outcomes

Pass local `{ id, role, status, reason }` index cards to `planCoverage(cards, route)`. For an `intervention`, the fixture plans a clinical index and trial registry. An unsearched registry leaves registered but unpublished intervention work unchecked. For `education-mapping`, the fixture plans an education index and education archive; the trial registry is not part of that route. The card selection is a fixture rule, not evidence that the sources are sufficient for any real review.

`recordCoverageAttempts(held)` takes a held array of attempts with `provider`, exact `query`, `status`, `fallbackFor` (an earlier provider or `null`), `expectedIds`, `page`, `total`, and `leads`. Use the [held byte and capture-pin contract](#windowed-harvest) for these inputs. The route cards are in-memory inputs and do not use that byte contract. In this bounded one-page replay:

- A `complete` attempt needs terminal `page: { number: 1, hasMore: false, ids: [...] }` and `total: { kind: "exact", value: ... }` matching the number of distinct held IDs. Sentinel recall is `found / expected`, or `null` when no sentinels were designated. An exact zero with missed sentinels is not a confirmed empty search.
- A `failed` attempt has `page: null`, `total: null`, `leads: []`, and a reason. Its count and recall are unknown. A complete empty fallback does not change that, and is not equivalent coverage.
- A `discovery-only` attempt also has no page or total. Give a reason and the held `leads` as native fixture IDs; they retain their actual provider and unverified identity status. The astronomy fixture keeps the ADS failure, the empty arXiv astro-ph fallback, and the Giiisp lead separate.

For proximity loss, use the [translation and controlled-term export](#translation-and-controlled-term-export). Compare the query strings and held sentinel sightings without interpreting a failed source as an empty export.

### Provider substitution

Only the primary attempt has an exact zero and a recorded terminal page within the freshness window. The unsupported attempt has no result count. The fallback export predates the freshness cutoff, and its one observed row lacks the required publication date. Do not treat the fallback as equivalent coverage.

See [the held substitution inputs](#provider-substitution).

### Proceedings venue-year coverage

`proceedingsProfile` retains individual sightings with independent track and version fields, even for two versions of the same work. An inaccessible venue-year is unsearched and has no observed count.

See [attempt semantics](#route-roles-and-attempt-outcomes) and [metadata replay](#publication-indexing-and-attributed-access).

<a id="held-scholarly-coverage"></a>

## Held scholarly coverage

All queries, identifiers and outcomes here are fictional. Replay records already held locally; do not resolve identifiers, visit metadata links or execute queries.

### DOI records and typed counts

See [DOI missingness and reference counts](#doi-missingness-and-reference-counts).

```json doi
[
  {"doi":"10.0000/fixture-kite","references":{"count":7,"capturedOn":"2026-03-01","metric":"outgoing-references-reported-by-index"},"links":["https://index.invalid/metadata/kite"]},
  {"doi":"10.0000/fixture-fold","funder":"Toy Paper Arts Fund","references":{"count":0,"capturedOn":"2026-03-02","metric":"outgoing-references-reported-by-index"},"links":[]}
]
```

### Language imports and the blocked archive

See [the bilingual worksheet](#cross-index-coverage-worksheet).

### Access fields and pagination

See [attributed access](#publication-indexing-and-attributed-access) and [pinned topic facet pages](#pinned-topic-facet-pages).

```json access
{"branches":[
  {"id":"paper","pages":[
    {"number":1,"cursor":null,"nextCursor":"paper-2","rows":[{"id":"work-11","title":"Toy kite folds","doi":"10.0000/fixture-kite","open_access":false,"authors":[{"id":"author-11","display_name":"A. Fold"}],"topics":["Folds"]}]},
    {"number":2,"cursor":"paper-2","nextCursor":null,"rows":[{"id":"work-12","title":"Toy ink swatches","doi":"10.0000/fixture-ink","authors":[{"id":"author-12","display_name":"A. Fold"}],"topics":["Pigments"]}]}
  ]},
  {"id":"pigments","pages":[{"number":1,"cursor":null,"nextCursor":"pigments-2","rows":[{"id":"work-12","title":"Toy ink swatches","doi":"10.0000/fixture-ink","authors":[{"id":"author-12","display_name":"A. Fold"}],"topics":["Pigments"]}]}]}
]}
```

### English and Chinese coverage

See [language and regional coverage](#language-and-regional-coverage).

```json languages
[
  {"id":"en-paper","language":"en","submitted":"paper kite","translationLanguage":"zh","translation":"纸风筝","expectedIds":["en-fold"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"en-shared","title":"Paper kite shapes","doi":"10.0000/fixture-shapes","version":"published"},{"id":"en-fold","title":"Toy kite folds","doi":"10.0000/fixture-kite","version":"published"}]}]},
  {"id":"zh-paper","language":"zh","submitted":"纸风筝","translationLanguage":"en","translation":"paper kite","expectedIds":["zh-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"zh-shared","title":"纸风筝的形状","doi":"10.0000/fixture-shapes","version":"published"},{"id":"zh-color","title":"纸风筝的颜色","doi":"10.0000/fixture-color","version":"published"}]}]}
]
```

### Regional collections and known results

See [regional coverage and sentinel interpretation](#language-and-regional-coverage).

```json regional
{"plannedCollections":["toy-pt-coast","toy-es-harbor","toy-es-river"],"queries":[
  {"collection":"toy-pt-coast","language":"pt","submitted":"pipas de papel","expectedIds":["pt-kite"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"pt-kite"},{"id":"pt-fold"}]}]},
  {"collection":"toy-es-harbor","language":"es","submitted":"cometas de papel","expectedIds":["es-kite"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"es-fold"},{"id":"es-color"}]}]}
]}
```

```json sentinels
{"plannedCollections":["toy-zh-city","toy-en-city","toy-zh-hills"],"queries":[
  {"collection":"toy-zh-city","language":"zh","submitted":"纸风筝的颜色","expectedIds":["zh-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"zh-shape"}]}]},
  {"collection":"toy-en-city","language":"en","submitted":"paper kite colors","expectedIds":["en-color"],"pages":[{"number":1,"hasMore":false,"rows":[{"id":"en-color"}]}]}
]}
```

### Provider substitution

See [provider substitution](#provider-substitution).

```json substitution
{"freshFrom":"2026-03-01","requiredField":"publicationDate","attempts":[
  {"id":"toy-primary","role":"primary","supportedFields":["publicationDate"],"capturedOn":"2026-03-12","totalKind":"exact","reportedTotal":0,"pages":[{"number":1,"hasMore":false,"rows":[]}]},
  {"id":"toy-unsupported","role":"substitute","supportedFields":["title"],"capturedOn":null,"totalKind":"unknown","reportedTotal":null,"pages":[]},
  {"id":"toy-old-cache","role":"substitute","supportedFields":["publicationDate"],"capturedOn":"2026-02-14","totalKind":"unknown","reportedTotal":null,"pages":[{"number":1,"hasMore":false,"rows":[{"id":"toy-cached-kite"}]}]}
]}
```

### Patent family event timeline

See [recorded family events and ownership](#recorded-family-events-and-ownership).

```json patent
{"familyId":"toy-family-kite","publications":[
  {"id":"toy-pub-kite-a","familyId":"toy-family-kite","publishedOn":"2024-04-10"},
  {"id":"toy-pub-kite-b","familyId":"toy-family-kite","publishedOn":"2024-06-21"}
],"events":[{"id":"toy-event-kite-1","publicationId":"toy-pub-kite-b","eventOn":"2025-01-09","kind":"office-action-issued"}],
"ownership":{"publicationId":"toy-pub-kite-a","recordedOn":"2025-03-01","candidates":["Toy Fold Studio","Toy String Workshop"]}}
```

<a id="held-scholarly-search-worklists"></a>

## Held scholarly search worklists

These are held fictional records, not verified outcomes. The replay does not search indexes, acquire text or edit a manuscript.

### Claims and query changes

See [claim-linked review worklists](#claim-linked-review-worklists) and [bounded held query revision](#bounded-held-query-revision).

### Coverage and screening

See [proceedings venue-year coverage](#proceedings-venue-year-coverage) and [translation and controlled-term export](#translation-and-controlled-term-export).

See [title blocks and screening receipts](#held-title-blocks-and-screening-receipts) and [publication, indexing and attributed access](#publication-indexing-and-attributed-access).

### Selection, discovery and handoff

See [declared context seeds](#declared-context-seeds) and [collaboration counts](#collaboration-counts).

See [pinned toy abstract reranking](#pinned-toy-abstract-reranking) and [dated shortlist and note reconciliation](#dated-shortlist-and-note-reconciliation).

See [pinned harvest inputs](#supply-held-inputs).

#### Mock public query preview

`publicQueryCheckpoint` builds a preview from fixed public terms and exports neither local label. It is only an absent-approval checkpoint: it cannot authenticate an approver or send anything. It cannot inspect a live note store.

<a id="held-search-coverage-receipts"></a>

## Held search coverage receipts

These fictional receipts describe only the supplied records.

### Run from a checkout

See [the annual count and share example](#annual-count-and-share-example).

### Choose the receipt

See [author/year counts](#author-year-counts) and [comparable indexed year pairs](#comparable-indexed-year-pairs).

See [two complete zero waves](#two-complete-zero-waves) and [ranked repository query receipts](#ranked-repository-query-receipts).

<a id="held-search-scope-expansion"></a>

## Held-only search coverage

Keep the active search scope separate from already-staged metadata. An exact duplicate can contribute a provenance entry without contributing another study or extending coverage. This example uses only synthetic records and does not run a search.

### Frozen held scope

Declare scenario and layer pairs before checking coverage. A scenario without a matching in-scope study is **uncovered in this replay**, not a completed search with zero hits.

```json held-scope
{"schemaVersion":1,"scope":"held-only","scenarios":[{"id":"steady-link","layer":"physical"},{"id":"shared-channel","layer":"link"},{"id":"failover","layer":"link"}],"studies":[{"id":"toy-a","revision":"v1","title":"Toy signal study","scenario":"steady-link","layer":"physical","origin":"held-notes"},{"id":"toy-b","revision":"v1","title":"Toy scheduling study","scenario":"shared-channel","layer":"link","origin":"held-export"}]}
```

### Staged metadata (not in scope)

```json staged-metadata
{"schemaVersion":1,"source":"staged-index","studies":[{"id":"toy-a","revision":"v1","title":"Toy signal study","scenario":"steady-link","layer":"physical","origin":"staged-index"},{"id":"toy-c","revision":"v1","title":"Toy failover study","scenario":"failover","layer":"link","origin":"staged-index"}]}
```

Compare the exact study ID and revision, then check that the title, scenario and layer agree before merging origins. A conflicting record is not an exact duplicate; a different revision cannot lend its origin to the held revision.

| Scenario | Layer | In-scope study | Origins on the exact revision |
| --- | --- | --- | --- |
| `steady-link` | `physical` | `toy-a` `v1` | `held-notes`, `staged-index` |
| `shared-channel` | `link` | `toy-b` `v1` | `held-export` |
| `failover` | `link` | Uncovered | `toy-c` remains staged |

### Separate scope change

Record an explicit approval for the exact transition from `held-only` to `held-plus-staged`, naming the authorized source and binding the exact held and staged records by their SHA-256 pins. Verify that separate approval against its own independently supplied pin. Missing approval leaves the replay held-only; an invalid or mismatched approval is rejected. An approval from another snapshot or for a different source is not reusable.

With matching approval, the already-staged `toy-c` can contribute to coverage in a new replay. That replay does not fetch metadata, query an index, or authorize either action. Keep the original held-only result unchanged.

<a id="held-search-yield-and-citation-provenance"></a>

## Held search yield and citation provenance

These offline checks use fictional records about library signage. They do not query indexes, establish evidence sufficiency, or verify technical support. From the source checkout root, run:

```sh
node --test test/research-scholarly-search/scripts/check-held-search-yield-and-citation-provenance.test.mjs
```

### Search yield ledger

See [Held search yield](#search-yield-ledger) for the bounded replay, its evidence gaps and its stop conditions.

### Syllabus interpretation

See [Held syllabus assignment evidence](#syllabus-interpretation) for raw counts, field denominators and co-assignment.

### Patent-family projection

See [Held patent-family projection](#patent-family-projection) for the projection method. The frozen snapshot remains here.

```json patent-snapshot
{
  "schemaVersion": 1,
  "publications": [
    {"id":"sign-a","family":"sign-family"},
    {"id":"clip","family":"clip-family"},
    {"id":"tab","family":"tab-family"},
    {"id":"sign-b","family":"sign-family"},
    {"id":"stand","family":"stand-family"},
    {"id":"tray","family":"tray-family"}
  ],
  "citations": [
    {"citing":"clip","cited":"sign-a"},
    {"citing":"tab","cited":"clip"},
    {"citing":"sign-b","cited":"tab"},
    {"citing":"stand","cited":"tab"},
    {"citing":"tray","cited":"stand"}
  ]
}
```

<a id="held-search-yield"></a>

## Held search yield

Use this offline ledger to distinguish what a bounded replay retrieved from what remains unknown. The library-sign examples are fictional. This is not a live search or a test of whether the evidence is sufficient.

### Search yield ledger

- **Plan.** Give `replaySearch` a `roundCap` of one to three, the required evidence `cells`, and the held `attempts` in round order. For every branch, record its ID, source, round, exact query, kind, parent and status. Supply `reason` as the branch's stop reason. A root search has no parent. A captured root can declare a known paper's exact ID as a `sentinel`; not finding that paper is not the same as retrieving zero records.
- **Target a gap.** A follow-up names an already captured parent and a required `gap` that is still empty. Run it in a later round than its parent and change the exact query. Record forward and backward citation expansion as separate branch kinds, each with its own captured parent and stop reason. An expansion is not a substitute for the targeted follow-up.
- **Record the outcome.** Mark a disabled source `status: "blocked"` with a reason and no `records`. A captured batch has `records`, which may be empty. Each record supplies an exact `id`, a declared `lineage` or null, and an assigned evidence `cell` or null. The replay does not infer lineage or cell assignments from the text. Reconcile conflicting lineage declarations for the same exact ID before replay.
- **Count the results.** Tally new exact IDs separately from new declared lineages. A new revision may add an exact ID without adding a lineage. A completed empty capture can yield a measured zero; a round with no capture has no measured yield. A round cap ends the replay, not the evidence gap.

In the two-round example, the first branch misses the known paper. One changed query targets the comparator, and the held citation expansion logs its own parent and stop reason. A disabled source stays blocked, and the comparator is still open at the cap. In the three-round example, new exact IDs decline from 3 to 1 to 0 while the comparator remains empty. In a separate replay, three forward reports on the seed cohort add no declared lineage, and a backward lead with unknown lineage does not establish independent evidence. Neither low yield, an empty evidence cell, nor a blocked source justifies a sufficiency or complete-coverage claim.

The [two-round query lineage replay](references-2.md#original-plan-and-captures) is a separate example: it tracks planned, probed and skipped query variants under per-round attempt limits. Its per-query counts do not replace this ledger's exact-ID yield, evidence gaps or declared lineage counts.

### Two complete zero waves

`acquisitionStopLedger({ protocol, batches })`: Before replay, declare the `scope`, `consecutiveCompleteZero: 2`, and a `rationale`. Supply ordered batches with an `id`, matching `scope`, and the full planned `branches`. Record each branch's `id`, `parentStudy` (nullable for a seed), `state` (`complete`, `partial`, or `inaccessible`), `reason` (`null` for complete), and `leads` with a canonical `study` ID and `eligibility` (`eligible`, `ineligible`, or `unresolved`). An inaccessible branch has no held leads. Count eligible IDs only on first observation. An incomplete batch resets the streak and reports `eligibleNew: null`, even when no new leads were observed. Keep unresolved coverage alongside the threshold result: a stop threshold is not proof of exhaustive discovery.

A wave with any unresolved eligibility is also incomplete, even if every branch reports complete. A positive eligible count resets the streak. First-seen eligible IDs remain recorded even in an incomplete wave, but its exact new count remains unknown. This is separate from a round cap and does not establish evidence sufficiency.

See [what the emitted fingerprints cover](#comparable-indexed-year-pairs).

<a id="held-software-prior-art"></a>

## Replay held software prior art

Use local fictional receipts only. The helper does not fetch from or authenticate a repository host.

### Ranked repository query receipts

`softwarePriorArt({ queries, aliases })`: Supply query logs with `id`, `submitted` query, and `attempts`. Each attempt has a `channel`, `status`, `reason`, `hits`, `page`, and `total`. A complete attempt has a terminal page 1 (`number: 1`, `hasMore: false`, ordered `ids` matching the hits), an exact response total (`{ kind: "exact", value: … }`), and a `null` reason. A failed attempt has a reason, no hits, and `null` page and total. Each hit retains the channel-qualified `repository` ID, a `canonical` flag, a lowercase 40-hex `revision`, its 1-based `rank`, and a `rationale`. Use explicit `{ alias, id }` mappings to held canonical candidates. The ledger reuses the held coverage and alias checks; it merges only matching identities and revision pins, retains each original ranked sighting, and separates a held exact zero from a failed attempt. A recorded pin is not proof that the revision exists on a host.

See [what the emitted fingerprints cover](#comparable-indexed-year-pairs).

<a id="held-syllabus-assignment-evidence"></a>

## Held syllabus assignment evidence

Use the held syllabus sample to distinguish how often a title was assigned from how widely it was assigned across sampled fields. The records and titles are fictional.

### Syllabus interpretation

1. Give `summarizeSyllabi` the declared fields, title IDs and syllabus rows (`id`, `field`, `assigned`). Count each title at most once per syllabus. Report the raw count and each field's `assigned` and `sampled` counts.
2. For each title, calculate `assigned / sampled` in each sampled field, then average those rates with equal field weights. Include sampled fields where the title has zero assignments. Report an unsampled field with a denominator of zero and leave it out of the average. This sample measure is not a provider's teaching score or a population estimate.
3. Count shared assignments separately: a syllabus listing both titles contributes one co-assignment for that pair, not a citation.

The ten-syllabus example has 8 design, 1 history and 1 education syllabus; the declared unsampled field contributes no denominator to the average. Shelf Sign Workbook appears on 5 design syllabi and nowhere else, so its raw count is 5 and its normalized rate is `(5/8 + 0/1 + 0/1) / 3 = 5/24`. Library Corners appears on one syllabus in each sampled field, so its raw count is 3 and its normalized rate is `(1/8 + 1/1 + 1/1) / 3 = 17/24`. The title with the smaller raw count ranks higher under equal field weighting. The two titles share one syllabus.

<a id="held-topic-facets-and-repository-reconciliation"></a>

## Replay held topic facets and repository changes

The [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-scholarly-search/scripts/check-held-topic-facets-and-repository-reconciliation.mjs) compares supplied metadata in memory; it does not query an index or repository, fetch content or write files.

### Topic facets

See [pinned topic facet pages](#pinned-topic-facet-pages).

### Repository index

See [the repository license sidecar](#repository-license-sidecar).

### Tube-label evidence

This fixture does not test tube-label legibility. An adhesive claim alone is proxy-only for ID tracking. Do not infer interchangeability or report a zero-error result without attributed direct observations from a specified blinded read test.

<a id="held-typed-work-metadata"></a>

## Preserve held work metadata types

These fictional metadata records do not attest to indexing, retrieval or passage support. Do not resolve their identifiers or visit metadata links.

### Publication, indexing and attributed access

`profileHeldMetadata(held)` accepts a provider, an optional stated indexing year (`indexingStartYear`, or `null`), `searches`, and `harvest`. Each search holds `id`, `language` (`tr` or `en`), exact `query`, and metadata `rows` with `nativeId`, `nativeTitle`, `publishedOn`, and `access: { state, locator }`. A repeated thesis ID within the same provider yields one metadata record, preserving the original title and both query sightings. Attach a held access-note locator for `accessible` or `inaccessible`; use a null locator for `not-checked`. These are recorded access states, not checks of the referenced text.

Each harvest observation names an existing `nativeId` and includes `harvestedOn` and its own locator. Keep that date separate from `publishedOn`. A publication before the stated indexing year is labeled `before-stated-indexing-year`; a later or undated index boundary does not prove indexing either. A hosted record alone is not an index entry.

A publication before the stated indexing year can still be a metadata match. Coincident display labels do not merge native IDs.

For the [native field mapping](#pinned-topic-facet-pages), normalized `false` means reported closed; normalized `null` means the provider field was absent. Neither indicates successful retrieval.

Use the [held byte and capture-pin contract](#windowed-harvest) for these inputs.

### DOI missingness and reference counts

The missing funder is unknown, not evidence that funding was absent. The dated count is outgoing references reported by the index, not citations received. Provider links are metadata only and establish no passage support. For the separate typed aggregate, use the [held scholarly-index coverage worksheet](#scholarly-index-coverage-receipt): retain typed work and institution IDs and the conflicting alias; page 2 has not been observed.

See [the DOI fixture records](#doi-records-and-typed-counts).
