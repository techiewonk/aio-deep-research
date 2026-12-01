# research-claim-audit references

Worked examples and method guides for the research-claim-audit skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="derivative-fidelity-worklist"></a>

## Derivative fidelity worklist

Use this offline check when several supplied documents restate the same frozen result. It compares declared claim fields and checks a few exact phrases in supplied excerpts. It does not extract claims from arbitrary prose, decide whether a claim follows from evidence, author a summary, or publish any candidate. Keep drafts offline regardless of the receipt status.

From the checkout root, pipe a local UTF-8 JSON worklist into `node skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs`. Run the fictional examples with `node --test test/research-claim-audit/scripts/check-derivative-fidelity-worklist.test.mjs`.

For compatibility with v0.2.0, `node skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs` still accepts the same worklist on stdin.

### Prepare the worklist

Use `schemaVersion: 1`, `kind: "derivative-fidelity-worklist"`, and nonempty `results` and `drafts` arrays. Prepare a new worklist when a held result, draft, or brief changes.

- Each canonical result has a unique `resultId`, exact `revision` and `locator`, and held source `text`. Attach the required `population`, `uncertainty` and `limitation` phrases, exact `quotation` text, integer `count` and `denominator`, `relation` (`association` or `causation`), and `certainty` (`tentative` or `certain`). Set `display` to `{ "amount": "1.50", "unit": "s" }` or another bounded decimal in seconds (`s`) or milliseconds (`ms`). Use the already approved displayed value, not the unrounded estimate. Unit conversion is exact and never rounds again.
- Each occurrence has a unique `id`, a `brief` label, the shared `resultId`, exact draft `revision` and `locator`, and excerpt `text`. Record what the excerpt actually says in `observed`: `population`, `quotation`, `count`, `denominator`, `display`, `relation`, and `certainty`. Omit an absent count, denominator, population, or quotation; never fill it from the ledger. Supply different result IDs for different cohorts or result definitions.
- Optionally attach brief-specific `vocabulary: { "approved": [...], "prohibited": [...] }` and a positive integer `wordLimit`. Words are runs of Unicode letters or digits. The prohibited terms and required phrases are matched as consecutive case-insensitive words; punctuation separates words. Approved vocabulary is retained for review, not required to occur. Quotations must match exactly. For a short summary, supply the proposed condensation, not just a word count, and retain the required qualifiers in it.

### Read the receipt

A well-formed worklist yields a receipt containing the input SHA-256, occurrence findings with both draft and source locators, and differing declared counts grouped by result ID. Exit `1` means blocked; each finding identifies the affected occurrence. Exit `0` means `declared-fields-match` only. A structurally invalid worklist yields an error and exit `2`, without a receipt. The receipt does not contain or send a platform post.

A matching receipt does not prove the supplied excerpts, extracted fields, exact phrases, locators, or revisions are accurate or complete. For example, phrase presence cannot establish that a caveat governs the right sentence. Inspect the held source and draft to settle those questions and any unresolved findings. The checkout tests use fictional evidence and do not establish any external access, human review, approval, or publication.

<a id="manuscript-claim-coverage-and-withdrawal-worklist"></a>

## Local manuscript audit worklist

Use the owner-local checker with frozen, authorized records. The shared acceptance fixture uses only fictional tray-sorting records. From the checkout root, replay it with `node --test test/research-claim-audit/manuscript-claim-coverage-and-withdrawal.test.mjs`. The fixture does not read a PDF, execute source or rerun an analysis, contact a provider, or conduct a review. Its outcomes do not prove scientific support, independent review, or release approval.

### Preserve the statement

- `splitClaim` records two branches with the original actor, action and subgroup on each. Use `operator: "either"` for a disjunction; its branches are not independently asserted. `checkReconstruction` holds a changed operator, removed or changed subgroup, changed actor/action, or changed outcome set. This compares supplied semantic fields, not arbitrary prose.
- Reuse `checkDerivativeWorklist` for derivatives. Give the held evidence and each candidate its own revision and exact span. The checker can match exact equivalent durations and retain the declared population, quotation, qualifiers and certainty, while holding changes to the value, causation or caveats. `declared-fields-match` is not approval to publish or confirmation that fields were extracted correctly.

### Reconcile the manuscript inventory

- `sweepPages` compares extracted page text with percentage declarations and plot provenance. A declaration records `id: "p<page>:<offset>"` and exact `value`; pages are one-based and offsets are zero-based UTF-16 indices. In this fixture `[Plot:<id>]` locates each exhibit; supply its export's recorded `generatorRevision` and the expected revision for the export family. Missing provenance and differing revisions are distinct findings; neither is a verdict on a claim. The page records are supplied, not checked against a PDF. PDF extraction and embed verification remain open.
- Reuse `traceValues` for the quantitative register. Record rounded prose and exact table displays, the shared result ID, the input IDs and literal source line at the pinned revision. Keep missing anchors, formulas absent from a pinned line, unmapped primary outputs and stale rerun bindings distinct. These are worklist comparisons only; they do not exercise a PDF backlink or verify actual execution.
- `checkEvaluationSection` compares run-tagged sentences against the exact model and protocol token on the supplied run. The fixture accepts `Model NAME [under PROTOCOL] scored NUMBER% [REF].`, with an optional `under` clause and zero or more bracketed refs before the final period. A token outside the score sentence does not count. Proposals replace only the model/protocol prefix, preserve the score and reference suffix, and return the proposed changed sentence IDs. Unparsed run-tagged text requires inspection; untagged sentences are out of scope.
- `checkQuestionCoverage` emits one row per registered question. A located answer needs a supplied support record naming that exact question and answer, with a support locator. Answers to unregistered questions do not contribute to the tally. The output distinguishes `supported`, `addressed-without-support`, and `omitted`; it checks the joins, not the underlying judgment.

### Bind the receipt and preserve withdrawals

`coverageReceipt` reuses `auditDraft` for line-level occurrence IDs, evidence types, and exact numeric comparisons. Its bounded draft convention is one candidate per nonblank, nonheading line, with numeric, caption, literature and proposal forms; unclassified text is ambiguous. Start without a receipt to obtain the inventory and current `binding`. A returned receipt holds the draft and supplement text digests and the ordered raw results digest; each supplied verdict also carries its own draft digest and raw row bindings from the existing checker. A mismatch in any top-level digest prevents reuse of all judgments. Keep missing, stale, ambiguous and still-open judgments visible; the gap JSONL and readable report share occurrence IDs. IDs are specific to a line and its text. Neither the receipt nor the fixture rewrites the draft. `coverage-recorded` describes consistency of supplied records only; independence stays `unverified`.

`recordWithdrawal` preserves the original annual claim and its locator. For the fictional additive metric, sum four distinct observed quarters of the same metric, scope and year. Compare that conversion to the located annual counter-record, retaining its revision and wording or value as supplied. Mark the claim withdrawn only when the converted count agrees with the contrary annual count and both disagree with the original annual count. Otherwise hold for review. Do not extrapolate one quarter or treat the arithmetic as a causal finding.

<a id="manuscript-inventory-and-quantitative-traceability"></a>

## Offline manuscript audit fixtures

The existing `claim-coverage.mjs` checks the supplied worklist and review freshness. `check-reported-values.mjs` compares declared displays exactly. The paired pilot verifies one constrained claim. The checks below add a bounded draft inventory and a reverse traceability register; they do not replace those checks.

From the checkout root, run `node --test test/research-claim-audit/scripts/check-manuscript-inventory-and-quantitative-traceability.test.mjs`. The examples use fictional tile counts and in-memory records. No source function is executed, no PDF is rendered or opened, and no review is carried out.

### Draft inventory and receipt

`auditDraft(markdown, raw, verdicts)` inventories the fixture convention of one occurrence per nonblank, nonheading line. Use `Tray: Tiles = 8.` or `Caption: Tray: Tiles = 8.` for a numeric occurrence, `[Literature] ` for a literature occurrence, and `[Proposal] ` for a proposal. Other candidate lines are classified ambiguous, not discarded. Headings are structural in this format. It is not a general Markdown parser or a check for every claim in arbitrary prose.

The JSON `claims` array and `inventoryMarkdown` use the same occurrence IDs, based on the line number and a hash prefix of trimmed text. IDs persist when the same text remains on the same line. `draftSha256` binds exact input text, including whitespace; changes can stale a verdict even when the ID is unchanged. `resultsSha256` binds the ordered raw array. `rawDigest` hashes the UTF-8 `JSON.stringify` representation of each supplied record; record order and key order are preserved, not canonicalized.

A raw row has a unique `id` and a `kind`: `measured-result` (with `scope`, `metric`, and decimal-string `value`), `source-passage`, or `plan`. Start with no verdicts to obtain the occurrence IDs and draft digest. A verdict supplies `claimId`, `draftSha256`, `judgment` (`supports`, `uncertain`, or `contradicts`) and `rawBindings` (each with `id` and `sha256` from `rawDigest`). A changed or missing bound row stales every verdict that used it. The numeric fixture checks exact scope, metric, and value against measured rows; evidence kind is checked for other typed occurrences, not entailment. `coverage-recorded` means consistent supplied judgments cover the bounded inventory. Independence always remains `unverified`.

### Quantitative traceability register

`traceValues` takes the frozen candidate's pre-extracted display records and a supplied `revision`, `source` text, and `results` array. A result has `id`, `revision`, one-based `line`, exact `sourceText`, `inputs` (nonempty array), and decimal-string `value`; `primary: true` includes it in the reverse inventory. A display has `id`, `locator`, `resultId`, and `value`. Omit `decimals` to require an exact string match, or specify 0–6 places for half-away-from-zero rounding. Decimals allow at most twelve whole and six fractional digits.

Optional inputs:

- `equations`: records with `id`, one-based `line` and `expression`; compare the literal right side of the pinned single-line `const name = expression;` only. This is not symbolic equivalence or proof the function was run.
- `pdfAnchors`: list of extracted anchor IDs; a display's `pdfAnchor` must occur in that list. This models the evidence needed to report a broken backlink; it does not observe PDF link behavior. The PDF criterion remains open.
- `release`: `id`, `revision`, and `sourceSha256`; compared independently from the rerun record.
- `rerun`: `id`, `revision`, `sourceSha256`, `resultsSha256`, `resultId`, `value`, and nonnegative decimal-string `tolerance`. The checker reports stale bindings separately from differences outside tolerance; it cannot establish the rerun's independence or execution.
- `group` and `marker` on a result require exact matching display fields. A display's `exhibitId` must occur in the supplied `exhibitCitations` array. These checks concern the supplied records, not statistical validity or citation extraction.

The report binds the display, equation, anchor, and citation arrays as `candidateSha256` and reports the source and results digests separately. It records findings without editing the candidate, release, or rerun. Missing information outside the supplied inventories is not evidence of readiness or submission approval.

<a id="native-pdf-quantitative-backlinks-and-exhibits"></a>

## Audit quantitative backlinks and exhibits in a synthetic PDF

From the source checkout, select the absolute path of a trusted, locally installed Poppler `pdftotext` and run the shared check. For example, in PowerShell, replace the executable path with your own:

```powershell
$env:AIO_TEST_PDFTOTEXT = 'C:\Tools\poppler\bin\pdftotext.exe'
node --test test/research-claim-audit/scripts/check-native-pdf-quantitative-backlinks-and-exhibits.test.mjs
```

Without that selection the test skips; the native observations remain open. The test sends a fixed two-page PDF to `pdftotext` once, with fixed arguments, a disposable working directory, time and output bounds, and no shell or network. It adapts the checkout's first-party paired fixture by repeating the final pair and reuses the claim-audit page sweep on extracted text. The audit locates records by physical page and zero-based UTF-16 offset after trimming each extracted line; the PDF SHA-256 binds the report to the exact input.

| Criterion | Expected assertions |
| --- | --- |
| `e303f9680c4f` | Page 1 prose `C1` reports `1.3` after rounding; table cell `T1` reports exact `1.25`. Their PDF link annotations point to the same result destination on page 2, which contains the ledger digest. Both trace to `R1`, its exact paired inputs and the same code digest and line evidence. `F1` traces its two operands to source lines, but the combined expression is absent from the pinned source and the named destination is broken. Unmapped primary output `U1` on page 2 and a same-input rerun from a different source revision are reported separately. |
| `b2022e2be920` | The sweep finds undeclared `73%` and plot `P1` on physical page 2. The embedded vector marks come from the earlier fixture generator, and the revision extracted from the PDF differs from the current generator's source digest. Both are findings with page locators, not truth verdicts. |

`pdftotext` supplies text and page breaks. Link resolution is a structural check of the annotations and flat named destinations in these exact fixture bytes, not an observation of clicking the links. The formula check is a literal check in one pinned source snippet, not a search for equivalent algorithms. OCR, general-purpose exhibit discovery, visual layout and link navigation, assistive-technology behavior, and scientific or independent human review remain open. These are expected results, not a test-run receipt.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Offline manuscript audit fixtures](#manuscript-inventory-and-quantitative-traceability)
- [Derivative fidelity worklist](#derivative-fidelity-worklist)
- [Local manuscript audit worklist](#manuscript-claim-coverage-and-withdrawal-worklist)
- [Audit quantitative backlinks and exhibits in a synthetic PDF](#native-pdf-quantitative-backlinks-and-exhibits)
