# research-paper-retrieval references

Worked examples and method guides for the research-paper-retrieval skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="held-literature-receipt-replay"></a>

## R08 held-literature receipts

Use this slice to reconcile supplied, synthetic literature records before evidence extraction. It does not fetch, send feedback, submit library requests, retrieve linked artifacts, or deposit files. The baseline held-PDF handoff remains separate; these receipts do not replace identity, rights, or permission checks. No receipt proves a real right or a real-world access outcome.

From the package root, replay the shared acceptance fixture with Node.js 22 or later:

```sh
node --test test/research-paper-retrieval/paper-lookup-rights-and-inventory-receipts.test.mjs
```

The fixture exercises the in-memory exports of `skills/research-paper-retrieval/scripts/check-held-literature-receipt-replay.mjs`:

- **Recommendation intake:** `projectRecommendations(feeds)` keeps each work's reason scoped to its project. The quote queue requires a `locatable-held-text` state with a supplied digest and locator; metadata-only or unpinned leads stay out. Queue membership is not quotation approval.
- **Rights ledger:** `heldLocationLedger(lookups)` groups observations by canonical DOI and held location ID, collapses exact duplicate reports, and preserves conflicting reports. It only selects an explicitly authorized, nonconflicting match for the requested version, in supplied order. A completed lookup with no known matching open copy is not a failed lookup. `versionRights({ doi, asOf, versions })` keeps readability, reusable-license evidence and deposit decisions separate. Deposit evidence is version-, venue- and date-specific. An active embargo blocks deposit; on or after its stated release date, require a new review rather than assuming permission. Unverified license labels remain unknown.
- **Relationship ledger:** `artifactRelationships({ anchor, candidates })` matches links by exact anchor kind, ID and version. It retains candidate registration ambiguity and source evidence, access terms and versions for preprints, files and models. An unrelated candidate or unresolved dataset is reported, not followed.
- **Passage locator:** `locateCodePointQuote(document, request)` accepts a bounded BioC-style object with explicit `unicode-code-point` document-relative offsets. `start` is inclusive and `end` exclusive; a span must fit one passage and equal the expected quote. It uses a local single-passage byte adapter with a virtual zero origin; the receipt exposes only the original document's code-point coordinates and serialized-object digest. Undeclared conventions, cross-passage spans and disagreements expose no locator.
- **Library handoff:** `libraryHandoff({ requestId, edition, events })` keeps pending and delivered events in supplied chronological order; a different edition never satisfies the request.
- **Pinned lookup:** `pinnedLookup({ embeddingRevision, ...options })` uses a local replay of the fictional exact-match corpus and rank comparator, with parity against the evidence-extraction fixture. It binds the supplied embedding revision label into a new index receipt; a change makes the old rank comparison stale even if the literal ranking is unchanged. This is a lexical fixture, not an embedding computation or a test of semantic search. It verifies text pins, records a failed parse, and never reads the restricted record.
- **Inventory reconciliation:** `corpusIntake(baseline, current)` compares with the last accepted inventory and records digests of the serialized snapshots. It quarantines revoked, missing, checksum-changed or unparsed rows; only cleared, parsed, pinned rows expose an extraction locator. The checker uses supplied parse and rights observations, not live package contents. Do not promote quarantined rows by treating the pending snapshot as an accepted baseline.
- **Saved article body:** `savedArticle({ html, permitted })` recognizes a strict fixture subset of balanced, attribute-free HTML. It records the held title and locates literal headings and paragraphs inside an article outside navigation, headers, footers and asides. Locators are half-open UTF-16 offsets into the supplied string, pinned by the SHA-256 of its UTF-8 encoding. It returns no usable body for a navigation-only shell, malformed markup, or unsupported constructs rather than trying to repair or render them.

<a id="native-observed-pdf-relink"></a>

## Local PDF relocation dry run

Use the audit to propose a new path for a PDF whose SHA-256 was recorded before its move. It reads live bytes from explicitly listed local candidates; it does not rename, copy, restore, or update anything. A proposal is not an applied relink.

### Run the synthetic acceptance case

From the source checkout root, with Node.js 22 or later and an existing absolute disposable scratch directory, run in PowerShell:

```powershell
$env:AIO_NATIVE_PDF_RELINK = '1'
$env:AIO_NATIVE_PDF_RELINK_SCRATCH = '<absolute path to existing disposable scratch directory>'
node --test test/research-paper-retrieval/scripts/check-native-observed-pdf-relink.test.mjs
```

The test is checkout-only. No PDF executable, library manager, or plugin is needed. It generates valid first-party PDFs with one physical page and an embedded note, uses a fresh child directory, and removes only that directory after the test.

### Audit inputs and result

The checkout module `skills/research-paper-retrieval/scripts/check-native-observed-pdf-relink.mjs` exports `auditPdfRelink({ root, original, candidates, annotationLinks })`. Pass an absolute trusted local directory and keep it unchanged during the call. Supply `original` as `{ path, sha256 }` using the pre-move digest, up to 16 candidate paths, and up to 32 annotation records of the form `{ id, path, page }`. An annotation record refers to the original path and uses a positive physical page number. Paths use `/` separators relative to the root; directory and file stems use only ASCII letters, digits, hyphen and underscore, and file names end in `.pdf`. An invalid, unreadable, or oversized listed candidate (over 1 MiB) fails the audit rather than yielding a proposal from a partial inventory.

The receipt reports the observed digest of each candidate and groups case-insensitive basename collisions across the supplied inventory. It proposes a move only when exactly one digest matches and that candidate's basename is unambiguous. A collision among nonmatching candidates is still reported but does not prevent a proposal to an unrelated, unambiguous name. If the exact match is already at the recorded path, there is no move to propose.

Both frozen criteria (`85296a8e132a`, `a09c578517cf`) use one case: physically rename the original fixture, put different PDF bytes at the old path, and add another PDF with the same old basename. Expect only the relocated byte match to be proposed, both conflicting old basenames to be reported together, and the missing page-two annotation link to remain open. Withhold a proposal when the match is absent, duplicated, or has a conflicting target basename. Compare the file roster, byte digests, and file metadata before and after each dry run.

A PDF header and a matching digest are not a PDF parse or annotation-anchor verification. The audit leaves external annotation links open and does not observe manual or assistive-technology behavior, real library data, or usage rights.

<a id="open-access-routes"></a>

## Find a permitted open-access version

When the publisher's version is not accessible, a legally shared version often is. Try these routes in order and record which version you obtained, because versions can differ.

### Routes

| Order | Route | Version you usually get |
|---|---|---|
| 1 | Publisher page marked open access, or your institution's subscription | Version of record |
| 2 | Open-access discovery services that index legal copies by DOI | Version of record, accepted manuscript, or preprint |
| 3 | Institutional and subject repositories (for example PubMed Central, arXiv, bioRxiv, SSRN, institutional repositories) | Accepted manuscript or preprint |
| 4 | Author web pages | Often the accepted manuscript |
| 5 | Interlibrary loan or a direct request to the author | Version of record |

Do not use sites that distribute copyrighted papers without permission.

### Version types

| Version | Meaning | Caution |
|---|---|---|
| Version of record | The published article | Cite and quote this when you can |
| Accepted manuscript | After peer review, before copyediting | Content matches, page numbers do not |
| Preprint | Before or without peer review | Results may have changed; check for a later version |

### Record

For each paper, record the identifier, the route used, the version type, the URL or repository record, the file checksum, and the access date. If you quote or extract numbers from a non-final version, mark them for checking against the version of record before submission.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [R08 held-literature receipts](#held-literature-receipt-replay)
- [Local PDF relocation dry run](#native-observed-pdf-relink)
