# research-revision-verification references

Worked examples and method guides for the research-revision-verification skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="bounded-repair-snapshot-replay"></a>

## Replay bounded repairs from held snapshots

The checker reviews supplied snapshot and check records; it does not apply a repair or execute a check.

### Held snapshots and repair cap

For `repairReplay`, supply the baseline, exact-key allowlist, required check IDs and cap, then append attempts with complete held snapshots, prior-snapshot pins and candidate-bound checks. Retain the checks and findings even on a scope-rejected attempt.

In the kite fixture, only `kite.md` may change and both `title` and `count` are required. Attempt one passes `title` and fails `count`, leaving the replay pending. Attempt two adds `other.md` and claims a passing `count`; the added key rejects that snapshot. At the two-attempt cap the result is `budget-exhausted`: the first candidate is retained, `count` stays open and both attempts’ check records remain in history. No rejected candidate is adopted.

<a id="corrective-action-retests"></a>

## Retest a corrective action

Use independent records for an immediate correction, scheduled effectiveness observations, and a next-batch reviewer audit. Neither of these fictional checks authenticates observers or grants clearance.

### Prespecified three-trial effectiveness

Keep the source finding, cause evidence, corrective action, and observation plan distinct. For `effectiveness`, freeze the action ID, the three scheduled trial IDs and the expected count before collecting observations. Bind the immediate correction and each scheduled observation to that plan digest and record the exact output digest and actual count. The checker compares the supplied values; it does not authenticate observations or inspect separately stored evidence.

The booklet label sort expects four labels. Its immediate correction passes, then `birch` and `alder` each return four. With `willow` unobserved, effectiveness stays `open`; the immediate pass is not a scheduled rerun. In the consolidated replay, `willow` returns three, leaving effectiveness `unresolved` while the first two results remain clean. Three clean reruns would instead produce `clean-under-plan` for this fixture only.

### Dated next-batch audit

Pass process records with `id`, numeric `impact` and `occurrences`, `owner`, `proposed`, `nextBatch` and `checkOn` to `scheduleAudits`, along with the available reviewer IDs. Sort by impact, then recurrence. Record the rejected self-assignment and the substitute, batch and date; no substitute means the check stays pending. `checkNextBatch` expects an observation bound to that reviewer, batch and date with a nonempty list of actual and expected labels. A mismatch reopens a previously fixed finding. An absent, misbound or self-authored observation does not establish effectiveness. Reviewer IDs in this fixture are declarations, not authenticated identities.

<a id="deck-revision-content-and-layout-audit"></a>

## Deck revision content and layout audit

Use `auditDeckRevision({ prior, candidate, sources, layout, intendedView })` from the [grouped revision checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.mjs). One call joins the records by deck revision and stable slide ID, but returns content and preservation findings separately from layout declarations.

### Compare content and slide projections

Supply distinct, independently obtained `sha256` pins for the prior and candidate decks, each with an `aspect` (`16:9` or `4:3`) and ordered `slides`. Each slide has a stable `id`, one-based `number`, and arrays for `defines` (comparator IDs), `claims`, `notes`, `citations`, and `evidenceIds`. Claim rows and expected source rows share `id`, `sourceId`, `revisionSha256`, `locator`, `framing` (`association` or `causal`), `estimate`, `estimand`, and `comparator`. Supply the exact paper revision and locator for the expected source row. Enter the estimate as a decimal string already rounded according to the source record; the checker compares displayed strings and does not infer a rounding policy.

Review `contentFindings` at the current deck pin, stable slide ID and number, and figure evidence IDs. Compare the declared and expected source anchors; a missing expected record has no expected anchor. A comparator first defined on a later slide is flagged; the projection cannot tell which element comes first on the same slide. Review `preservationFindings` for added or removed slides and for changed numbers, definitions, claims, notes, citations, or evidence IDs on matching stable slides. Either kind of finding makes `layoutOnly` `blocked`; without either, `layoutOnly` is still `unverified`. This comparison does not extract projections or check them against the pinned bytes.

### Match layout declarations at the intended view

Supply `intendedView` as pixel `width` and `height` at the candidate deck's aspect ratio. Each layout record has `id`, `deckSha256`, `slideId`, `number`, `scene`, `issue`, `verdict` (`issue-declared` or `clear-declared`), `view` (`width` and `height`), and `evidenceSha256`. For a prior issue at the intended view, match a candidate declaration on the same finding ID, slide ID, scene, and issue. Use the exact candidate deck pin, current slide number, intended view, and an evidence pin different from the prior one.

Read `layoutReplay` for the matched declarations: a matching clear is `correction-declared`, a matching issue stays `issue-declared`, and no matching recheck is `missing-matching-recheck`. Each has `observationStatus: open`. Check `candidateLayoutDeclarations` for current declarations (including new issues) and `disregardedLayoutDeclarations` for entries that do not match either projection and intended view, including stale revisions and wrong views. A declared clear does not override content or preservation findings.

### Observe before closing

Observe the exact viewing copies at the intended size and retain the slide or scene and revision-bound observation evidence. The checker runs on supplied records only: it does not inspect native PPTX files, render slides, perform an accessibility review, substitute for human review, or verify scientific support.

See the [fictional deck replay](#deck-audit-keep-content-and-layout-separate) for the shared checkout test and its declaration controls. The [independent review worklist check](#independent-byte-bound-closure) is a separate route, not proof of a rendered correction.

<a id="deferred-review-blocker-replay"></a>

## Replay a deferred review blocker

Keep the original receipt on the revision it reviewed. When proposing revision B, retain revision A's digest and receipt, name the owner of the remaining blocker, and record what evidence is still missing. Narrowing a claim or closing an advisory item is not a substitute for checking a required finding on B.

From this skill directory, run `node scripts/check-bounded-review-rounds.mjs FINAL-CANDIDATE LEDGER` with the exact B bytes and the recorded `bounded-review-round-ledger`. Preserve A separately. Compare A, B, and the ledger against independently retained SHA-256 values before replay; do not regenerate expected values from the inputs. The checker reads only B and the ledger; it does not read historical candidate or evidence bytes.

| Synthetic case | Observed on replay | Still required |
| --- | --- | --- |
| The claim shrinks from two windows to one. | Round 2 retains the comparator dissent, links the narrowed claim to the comparator, and records it as `unrun` with no evidence. | `missing-comparator` (`pending`) |
| A closing disposition on A is presented in B's round. | A stays `declared-closed`. Even with the current round number, B reports `stale-receipt` because the disposition still names A's digest. | `denominator-check` (`pending`) |
| The scope is settled and two review attempts are incomplete. | The unchanged scope, `partial` and `unavailable` outcomes, and unresolved finding remain at the two-round cap. | `units-review` (`budget-exhausted`) |
| B's round closes only an advisory item. | The earlier `blocked` disposition and owner remain recorded. B declares the advisory closed while the required receipt is `missing`. | `units-calibration` (`pending`) |

All four cases exit 1, with both revision digests recorded and the blocker still assigned in the saved handoff on B. Owner, dissent, comparator state, scope IDs, and handoff fields are archival declarations. The replay checks their retention; the bounded checker does not interpret them as evidence. A distinct reviewer ID or an internally consistent `closed` declaration does not establish review independence, authenticate a reviewer, or authorize implementation or release. Exhausting the cap is not approval or permission to start another round.

In a source checkout, run `node --test test/research-revision-verification/deferred-review-blocker-replay.test.mjs` from the repository root to replay the four pinned synthetic ledgers. The checkout test is not bundled with this skill.

<a id="delivery-and-manuscript-review"></a>

## Local delivery, finding anchors, and patch scope

These R36 examples are fictional. From the source checkout, run:

```sh
node --test test/research-revision-verification/scripts/check-delivery-and-manuscript-review.test.mjs
```

The standard-library module `scripts/check-delivery-and-manuscript-review.mjs` (relative to this skill) exposes three read-only checks for caller-supplied records and in-memory buffers of at most 1 MiB. It does not read paths from records, run tools, write a manuscript, contact recipients, or change permissions. Keep the original records and the derived observations separately.

### Recipient delivery

[Dated grant and denial records](#dated-grant-and-denial-records)

### Pinned finding anchor

[Exact path, bytes and whole line](#exact-path-bytes-and-whole-line)

### Exact manuscript patch scope

[One approved plain line](#one-approved-plain-line)

<a id="dependency-and-recipient-retests"></a>

## Local revision review fixtures

These exercises use a fictional paper-folding workshop. From the source checkout, run:

```sh
node --test test/research-revision-verification/dependency-and-recipient-retests.test.mjs test/research-revision-verification/scripts/check-query-iteration-and-claim-replay.test.mjs
```

Original and consolidated observations run separately. The case IDs below match the prefixes in the test output. None of these exercises initiates a search, review, access check, transfer, or permission change.

### Record what a change invalidates

| Case | Replay |
| --- | --- |
| `774d5a` | [Transitive scope and locator rechecks](#transitive-scope-and-locator-rechecks) |
| `1c1ff1` | [Transitive scope and locator rechecks](#transitive-scope-and-locator-rechecks) |
| `f32903` | [Transitive scope and locator rechecks](#transitive-scope-and-locator-rechecks) |
| `2ddbf6` | [Workshop spare card replay](#workshop-spare-card-replay) |

### Hand off one retest without dropping its rival

[Single-factor retest and open rival](#single-factor-retest-and-open-rival)

### Keep local bytes, recipient access, and delivery distinct

[Checked direct read versus relay](#checked-direct-read-versus-relay)

<a id="document-and-table-declaration-review"></a>

## Review document and table declarations

Use the bounded fictional fixture dialects rather than general Markdown or HTML parsing. Do not infer an author decision or an observed accessibility outcome from markup.

### Markdown document findings

Keep the skipped heading, broken fragment link, missing table header delimiter and misleading description as separate findings. Reject obsolete revision pins. Recheck the affected locations after mechanical repairs, and keep the description pending until the exact text and location have a matching review declaration on the revised bytes. The fixture declaration does not establish actual author approval.

### HTML table declarations

Record the broken header reference and the absent matching `aria-sort` declaration with selectors. Compare the literal cell values before and after the repair. The checker does not run a browser, operate a keyboard or observe a screen reader; whether the sort state is actually announced remains unverified.

### Packet table declaration retest

Reuse `tableReview` as described in [HTML table declarations](#html-table-declarations). In the packet’s kite inventory, `#cell-a` refers to a missing header ID and `#red` declares ascending sort intent without matching `aria-sort`. The repaired association points to `red`, and `#red` declares `aria-sort="ascending"`. Reject the revised bytes with the original pin, then check the revised pin independently and verify that the literal values stay `08` and `12`. Recheck the original digest. The native accessibility tree, keyboard interaction, and actual screen-reader announcement remain open.

<a id="docx-copy-and-tracked-revision-fixtures"></a>

## Inspect bounded DOCX copies and revision projections

These fictional checks inspect stored packages and held text. Keep their input dialects separate. Neither runs an Office editor, proves native acceptance or rejection, verifies rendering, or authorizes changes or delivery.

### Exact paragraph copy and independent CSV

The fixture creates a small DOCX (stored ZIP with WordprocessingML parts) in memory. Pin the original bytes; open a distinct copy, replace one declared-in-scope plain paragraph and repackage it. `reviewDocxCopy` rereads both archives, compares every part against the original plus exactly that replacement, and records diagnostic observations. The ZIP and XML helpers support this fixed fixture only, not arbitrary Office files. The edit scope is a synthetic input, not proof of permission to edit a real document.

The clean copy retains insertion `11`, deletion `12`, outline level `1` (second-level heading), comment entry and anchors `8`, and chart relationship `rId2` with its target part. The seeded variants separately drop the comment range end, delete tracked change `12`, duplicate the edited paragraph, remove the outline level, and remove the chart target. Each fails. The tests recheck the original digest and paragraph after every edit and corruption seed. They inspect DOCX package structure only; no Office application or renderer was used. The separate CSV row check can pass while the DOCX copy fails, and CSV bytes cannot satisfy the DOCX check.

### Tracked and inferred projections

Inspect the stored DOCX archive, keep explicit WordprocessingML revision IDs and author strings as recorded metadata, and project accepted and rejected text independently against expected digests. Compare the reported number with the accepted paragraph and check whether the promised sentence appears. If the candidate has no revisions, compare aligned paragraphs to the pinned baseline and mark authors `unknown`. The baseline in that case is a stand-in for the rejected projection, not a native reject operation.

### Tracked copy scope and protected anchors

Pass separate original and candidate byte pins to `copyReview`. Use the bounded stored-DOCX dialect of the kite fixture, not the DOCX/CSV helper above. On a separate DOCX copy, allow one exact plain-text paragraph replacement and compare every other package part and the remaining document bytes. Record tracked IDs, outline levels, comment anchors and chart links separately. Drop an unrelated tracked wrapper or break a protected anchor to verify rejection. Check the original bytes again after inspecting the copies.

<a id="docx-review-records"></a>

## Replay revision checks on a fictional kite inventory

Run `node --test test/research-revision-verification/scripts/check-docx-review-records.test.mjs` from the source checkout with Node 22.17 or later. The `original` and `consolidated` tests are separate observations, even when two cases share a consolidated criterion. They use fictional records and first-party byte fixtures only.

### Document and tracked revisions

[Markdown findings](#markdown-document-findings) · [HTML table declarations](#html-table-declarations) · [Tracked and inferred projections](#tracked-and-inferred-projections)

### Findings, assignments and bounded copy edit

[Proposal, dispute and agreed action](#proposal-dispute-and-agreed-action) · [Exact revision and review separation](#exact-revision-and-review-separation) · [Tracked copy scope and protected anchors](#tracked-copy-scope-and-protected-anchors)

The checker module is a fixture library, not a general Markdown, HTML, XML or DOCX parser. It expects the literal fixture dialects and bounded, uncompressed DOCX packages emitted by the replay. It does not follow relationships, run an Office editor, validate rendering or authorize release or delivery.

The replay uses original fictional fixtures, not upstream bodies or execution.

<a id="editorial-retests-and-protocol-closure"></a>

## Replay revision verification on local fixtures

Use the [bundle checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-editorial-retests-and-protocol-closure.mjs) with the bounded, original synthetic inputs below. It exports read-only functions; it does not read files, edit a source, invoke providers, or merge anything. Treat its outputs as fixture observations, not submission, peer review, scientific support, or release approval.

### Tutorial rename and corrective action

[Stale demo references](#stale-demo-references) · [Dated next-batch audit](#dated-next-batch-audit)

### Manuscript checks on exact revisions

[Stable-ID editorial ledger](#stable-id-editorial-ledger)

### Requirement-to-evidence crosswalk

[Exact revision closure receipts](#exact-revision-closure-receipts)

<a id="finding-counterexample-replay"></a>

## Replay a finding against its counterexample

Use the exact held fixture to test the proposed consequence. This is an observed reader-output comparison, not a source line-locator check.

### Inclusive bounds counterexample

`challengeFinding` compares the reader's observed IDs with documented one-based inclusive bounds. Record the proposed consequence, strongest counterargument, fixture digest, bounds, expected IDs and actual IDs. Review the dispositions separately:

- The inclusive reader returns Beech, Cedar and Dogwood for rows 2 through 4. Keep the disproval in the review record but exclude the suspected off-by-one from confirmed findings.
- The short reader returns only Beech and Cedar under the same bounds: the missing Dogwood confirms that separate mismatch. The final reader output rules out the counterargument that the adapter restored the row.
- The alternative reader was not run. Record it as `unperformed`, not confirmed, disproved or cleared.

<a id="finding-disposition-records"></a>

## Record a finding disposition

Keep the finding and the review exchange separable so a reader can distinguish a proposed change from a declared agreement.

### Proposal dispute and agreed action

Retain the exact cited excerpt, reviewer inference, author counterevidence and proposed action in different fields. Dispute leaves the agreed action empty. A local agreement field is not proof of consent.

<a id="frozen-campaign-and-deck-revision"></a>

## Reconcile a change campaign and audit deck revisions

Run the shared fixture from the checkout root:

```sh
node --test test/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.test.mjs
```

The fixture uses fictional office-label changes and a fictional practice-set deck. It exercises two pure functions in `skills/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.mjs`. It does not open native files, run a renderer, or inspect any upstream material.

### Frozen change campaign

The five-change label fixture produces a valid report with two closed rows, one duplicate, one unresolved row, and one uninspected row synthesized for missing work. The last two block declared coverage. The test rejects reversed frozen order, a repeated report row, a duplicate pointing at another finding, and a closed row without evidence. A second report is `accounted-for`, but completion remains unverified.

Use the [frozen change campaign coverage guide](#frozen-change-campaign-coverage) for the pinning, reconciliation, and output contract.

### Deck audit: keep content and layout separate

The practice-set deck fixture reports a stale source revision and locator, changed framing, displayed estimate and estimand, and a comparator introduced too late. Changes to notes and citations remain visible. Declared corrections for overflow, illegible labels, and a misplaced visual are reported separately from declared clipped axis text, truncation, and a small table. Stale and wrong-view declarations are disregarded. A different scene or reused evidence pin cannot serve as the matching recheck. Render observations remain open, and even a clean content comparison leaves `layoutOnly` unverified.

Use the [deck revision content and layout audit guide](#deck-revision-content-and-layout-audit) for the projection contracts and intended-view observation procedure. For separately supplied, independent review records, use the [byte-bound closure check](#independent-byte-bound-closure).

<a id="frozen-change-campaign-coverage"></a>

## Frozen change campaign coverage

Use `reconcileCampaign(index, frozenSha256, report)` from the [grouped revision checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.mjs) to account for every item in a frozen change index. The function compares supplied records; it does not verify the cited evidence or confirm completion.

### Freeze the work before adjudication

Record the ordered index and keep its SHA-256 independently of the report. Hash the UTF-8 bytes of `JSON.stringify(index)`, preserving both array order and object member order; do not sort or reserialize with different formatting. Each row has `id`, `revisionSha256`, and `findingKey`. Keep change IDs unique and use the finding key to identify the underlying finding even when several change IDs refer to it.

### Classify each report row

Supply `id`, `revisionSha256`, `outcome`, `reason`, `evidenceSha256`, and `duplicateOf`. The ID and revision pin must match the frozen row.

- `closed` and `unresolved` require evidence pins. At most one such canonical row may exist per finding key.
- `duplicate` requires an evidence pin and a `duplicateOf` that points directly to a reported `closed` or `unresolved` row with the same finding key. A duplicate never increases the closed count.
- `uninspected` uses `evidenceSha256: null`. A missing report row becomes `uninspected`, with a reason and no evidence pin.

Use `duplicateOf: null` for every non-duplicate. An unknown ID, stale revision, repeated row, or invalid duplicate is an input error, not another outcome.

### Read coverage separately from completion

A returned `reportStructure: valid` means the supplied rows passed validation. Read `rows` in frozen order and check `blockers`: any unresolved or uninspected row makes `declaredCoverage` `blocked`. When no blockers remain the result is `accounted-for`, not independently verified. Both `evidenceVerified` and `campaignCompletionVerified` remain false.

See the [fictional campaign replay](#frozen-change-campaign) for the shared checkout test and its declared coverage cases.

<a id="local-revision-evidence"></a>

## Verify revision evidence on local fixtures

From the source checkout, run `node --test test/research-revision-verification/scripts/check-local-revision-evidence.test.mjs`. The [local revision evidence checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-local-revision-evidence.mjs) exports local functions; it does not read or write files or dispatch reviews. All records are fictional, and none establishes authenticated reviewer independence, human approval, release readiness, native rendering, or delivery.

### Follow up on a preventive action

[Prespecified three-trial effectiveness](#prespecified-three-trial-effectiveness)

### Keep the quality and evidence gates separate

[Separate quality and provenance gates](#independent-quality-and-provenance-gates)

### Challenge findings against the exact fixture

[Inclusive bounds counterexample](#inclusive-bounds-counterexample)

### Inspect the DOCX copy and the CSV separately

[Exact paragraph copy and independent CSV](#exact-paragraph-copy-and-independent-csv)

<a id="manuscript-editorial-revision-ledger"></a>

## Review stable manuscript IDs

Use one stable-ID dialect for the merge, cadence, and cleanup checks. These fictional checks do not authorize a patch, submission, or release.

### Stable ID editorial ledger

The fixture uses LF-delimited `### section-id` headings and single-line `[paragraph-id] text` paragraphs. IDs are stable and unique. `{cite:source-id}` marks a citation, and `Negative case: ` marks a paragraph that must be kept. This is not a general Markdown parser.

1. Retain `manuscriptLedger` from the reviewed source. Compare the exact merge candidate with `checkEditorialMerge`. A new H3 is an unreviewed section; a changed paragraph digest points to the reviewed section and paragraph and reports both digests. This is an editorial gate only.
2. Run `queueCadence` on the generated source with declared assembly origins keyed by paragraph ID. Its report pins the section tree and source digest, and identifies the fixture-specific `[[GENERATED HANDOFF]]` defect and its insertion origin. `input/output` is ordinary technical prose. Do not edit the input while scanning or reuse prior style evidence after the source changes; `styleEvidenceStatus` distinguishes stale, current-with-findings and current-pass.
3. Compare a proposed cleanup with `checkCleanup`. Keep citations at their original section, paragraph and within-paragraph position. Preserve the sole negative case. The fixture removes two repeated caveats and separately verifies retention of the unique boundary condition. A citation relocation and deletion of the negative case each reject the cleanup on their own.

<a id="manuscript-patch-scope"></a>

## Check exact manuscript patch scope

The fictional examples use complete caller-supplied in-memory buffers of at most 1 MiB. A declared approval does not authenticate the approver or allow a write.

### One approved plain line

Call `reviewManuscriptPatch({ path, source, proposed, approval, findingIds })` with complete source and proposed buffers. With no matching approval record, stay in review-only mode. The supplied synthetic `approved` record binds the exact `path`, `sourceSha256`, one-based `line`, and exact `before` and `after` lines. Use LF source and a single plain ASCII prose line; markup and multiline edits are unsupported. The gate reconstructs the one permitted replacement and compares the whole proposed buffer. It will not move the change to another occurrence or accept extra changes to citations, IDs, references, or embeds elsewhere in the file. If the source digest changes, obtain a new review of the current bytes instead of relabeling the approval.

`admitted-for-review` means the proposed bytes fit the supplied record. It does not authenticate an approver, prove claims were preserved, verify Quarto rendering, or authorize writeback. The claims and format checks are `not-run`; findings stay open pending separate evidence. For the fictional Quarto case, the ID, both source references, and the embed remain byte-identical only in the separately approved candidate.

### Preview one current selected edit

`patchPreview` records the origin, exact line, before/after text, recorded disposition and rationale for each proposal. With no decisions the projection is unchanged. The packet keeps all three matched anchors and their separate dispositions:

| Edit | Origin and line | Before → after | Disposition and rationale |
| --- | --- | --- | --- |
| `typo` | `annotation-1`, 1 | `Red ktie is on display.` → `Red kite is on display.` | Approved: Copyedit only |
| `claim` | `tracked-1`, 2 | `A blue tag accompanies the kite.` → `A blue tag causes the kite.` | Rejected: Changes meaning |
| `wording` | `annotation-1`, 2 | `A blue tag accompanies the kite.` → `The kite has a blue tag.` | Deferred: Revisit wording |

Project the single current selection via the [same exact-line gate](#one-approved-plain-line), with only this diff:

```diff
-Red ktie is on display.
+Red kite is on display.
```

Hold the projection if the source is stale, a decision is duplicated, or multiple edits are selected. The result `admitted-for-fixture-review` is an in-memory preview, with actual authorization `not-verified`; it neither edits a file nor clears the claims.

<a id="matched-capture-region-comparison"></a>

## Compare matched capture regions

Use pinned images under matched settings. A declared reference role does not imply human approval.

### Synthetic caption and legend pixels

`compareCaptures` checks pinned grayscale pixels, equal dimensions, scale, font label and renderer label. Historical input cannot substitute for the designated reference. Scale or font mismatch makes a pair unmatched. Compare narrow and wide independently; report the changed-pixel count, bounding box and touched regions.

The narrow caption variant changes two pixels in `caption`, with bounds `[6, 6, 8, 7]`. The wide control stays unchanged, with zero changed pixels, no bounds and no touched regions. A separate synthetic variant changes one `legend` pixel at bounds `[4, 2, 5, 3]`. The fixtures construct pixels without a browser; neither observes clipping in a changed build or validates deck layout declarations. Native observation stays open.

<a id="offline-reading-view-parity"></a>

## Check an offline reading view against its source

The source and output pins identify the two subjects of the check; neither digest by itself proves content or navigation fidelity.

### Bounded offline view fidelity

The offline renderer accepts only blank-line-separated fixture Markdown blocks: `## slug` headings, a simple pipe table, `> Warning:` or `> Limitation:` lines, local section links, and `Code:` lines with a backticked `path@revision:line`. It emits standalone HTML text with the SHA-256 of the UTF-8 input string. The fidelity check verifies the exact HTML shape, source and output pins, preserved blocks, section targets, and membership in the supplied locator list. It does not open or execute the HTML, inspect a repository, validate the supplied registry, or establish native rendering fidelity. Other Markdown and JSON inputs are outside this check.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Source inventory | The offline page preserves the label table, warning, and source digest. Removing either content block fails. | A current output digest does not establish fidelity. |
| Design navigation | A broken section anchor and a stale revision in a code locator produce distinct findings even with a matching output digest. | A locator preserved verbatim from the source still fails if it is not in the supplied current locator list. |
| Findings ledger | The offline page preserves the findings table and flagged limitation. Deleting either fails even with a matching output digest. | A separate combined ledger fixture varies the table, limitation, and locator independently while keeping the declared source and output digests current. |

<a id="partial-review-batch-accounting"></a>

## Partial review batch accounting

Keep **coverage** separate from **findings**. An unreviewed required batch still blocks a clean summary even if every supplied report is clean. A producer check and an imported reviewer label are not an independent response to a required finding.

1. Declare the required paths, symbol scopes, build targets, and lenses before reviewing. Pin the exact artifact bytes named by each receipt. Report only the scope actually inspected; a static numeric boundary check says nothing about an unchecked build target.
2. Distinguish a missing receipt (`missing-path-batch`), an old citation (`stale-read`), and an explicitly skipped optional batch (`optional-skipped`). Optional absence is not an implicit pass. If a cited required input is not an ordinary readable file, the scoped checker rejects the invocation without a disposition; don't relabel the rejected batch as a clean read.
3. Account for repeated reports against the current revision only. In the synthetic replay, observations at the same path, byte digest and line describe one finding group; retain each report and its severity. Do not pick a severity merely because one report arrived first, and keep any absent lens visible. This grouping key is for the fixture's one-observation-per-anchor case; real reviews can have distinct findings at one line.
4. Separate demonstrated mismatches from provisional concerns. Attach a checkable observation and its exact anchors to the former; state what evidence is missing for the latter. Don't credit an untouched helper as reviewed.

### Synthetic acceptance examples

| Case | Expected result |
| --- | --- |
| Producer pass plus a named reviewer with no response | Record the producer pass; the required independent finding is unanswered. |
| Optional note absent, required input unreadable, two reports on the same issue | Reject the invalid read; a separate diagnostic replay of readable receipts counts one current finding and keeps both reports. |
| Three declared symbols with two reports | One clean, one with a finding, one missing; no clean summary. |
| Benign numeric boundary checked from source text, build target uninspected | Boundary current; target missing. No source or build execution. |
| Two severities for one pinned anchor, third lens absent | One finding group, both severities retained, panel incomplete. |
| Two of three path groups report no findings | Two current receipts, one missing batch; review incomplete. |
| Reported total disagrees with recomputed sum, reporting period not supplied, helper untouched | Demonstrated total mismatch, provisional period concern with a reason, helper unreviewed. |
| Missing required path batch, changed artifact bytes, optional lens explicitly skipped | Three distinct statuses; only missing and stale batches block this replay. |

Use the [scoped evidence checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-scoped-review-evidence.mjs) for byte and batch status and the [review context checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-review-context-and-delivery.mjs) for recorded producer checks and unanswered claims. The examples use local synthetic inputs. The checkers do not authenticate reviewers, establish independence, validate finding semantics or severity, deduplicate reports, or authorize readiness or release. The diagnostic grouping and arithmetic are fixture assertions, not new checker behavior.

<a id="pinned-finding-locators"></a>

## Verify a pinned finding locator

This check compares the exact cited line in a supplied snapshot buffer of at most 1 MiB; it does not read a path from the record or infer which line was meant.

### Exact path bytes and whole line

Call `reviewFindingAnchor(snapshot, finding)` with a `Map` of exact logical paths to source buffers (`null` for a known unreadable entry). Each finding carries `path`, `sha256`, a one-based `line`, and the verbatim whole-line `quote` without its terminator. The checker compares the source digest before inspecting the locator; it accepts LF or CRLF and decodes UTF-8 strictly. An identical sentence elsewhere is not a match at the cited locator. A frozen diff is treated as text: the line number is in the diff, not the source file named in its header.

Keep `unmatched-path` (including renames), `unreadable-source` (including malformed UTF-8), `stale-bytes`, `invalid-location`, and `quote-mismatch` distinct. None means there was no finding, and none triggers a search for a replacement location.

<a id="protocol-gap-closure-crosswalk"></a>

## Check protocol gaps against exact revisions

Keep the requirement ledger separate from the protocol and from the closure receipts.

### Exact revision closure receipts

Keep a separate list of requirements: requirement ID, stable gap ID, closure-check ID, and explicit key/value assertions. Compare it with the exact protocol JSON text using `crosswalk`. Record matching fields and classify all, some or no matches as evidenced, partial or absent. Preserve the prior rows across a revision. A former gap stays open even if all required fields now exist, unless a passing replay is bound to the exact revision digest and the same gap and check IDs. Run the checks before supplying receipts; the crosswalk matches receipt fields but does not authenticate or execute a receipt.

<a id="quality-and-provenance-gates"></a>

## Separate artifact quality from evidence

The fictional booklet check treats quality and provenance as independent gates; neither substitutes for the other.

### Independent quality and provenance gates

For `readiness`, record the rubric score and threshold separately from the required source digest and the provenance record that links that digest to the exact artifact. A 94/100 booklet summary with no provenance passes quality but blocks evidence and gated readiness. The consolidated case repeats the outcome with a perfect score; low quality also blocks local readiness even when provenance matches. A matching pair of declared digests is not a provenance audit.

<a id="query-iteration-and-claim-replay"></a>

## Replay held query iterations and report claims

Use this check to trace a draft and a candidate final report back to recorded search and source revisions. It works on a bounded local receipt, not a live search or a full report. A failed lookup is part of the search history, not evidence for the claim that prompted it.

### Prepare the receipt

Pass a plain JSON-shaped object to `checkQueryIterationAndClaimReplay` from the [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-query-iteration-and-claim-replay.mjs). Set `schemaVersion: 1` and record the inclusive publication `cutoff` as `YYYY-MM-DD`.

1. Record exactly two `queries`, numbered 1 and 2, with unique IDs and `approval: "held-approved"`. The first `priorSha256` is `null`; the second equals the first `querySha256`. Hash the UTF-8 `JSON.stringify` of `[iteration, id, approval, priorSha256, query]` for each query pin. Keep these pins with the approval records, not just the latest query text.
2. Record two to eight `attempts`, with at least one from each query. Each has its own `id` and binds `targetId`, `queryId`, and `querySha256`. For `status: "checked"`, set `reason: null` and record `source: { publishedOn, sha256, text }`, hashing the exact UTF-8 source text. For `status: "failed"`, retain the reason and set `source: null`. A subsequent success is a separate attempt; do not overwrite the failure.
3. Supply separate `draft` and `final` reports, each with its matching `stage`, a `title`, and one to eight `claims`. Each claim has `id`, `text`, `attemptId`, `queryId`, `querySha256`, `sourceSha256`, and `span`. A supported claim in this fixture must match the held text verbatim at its zero-based, end-exclusive UTF-8 byte span. For a claim whose only attempted retrieval failed, retain the attempt and query pins but set the source pin and span to `null`.
4. Supply the held `audit`, or `null` if none exists. Record `draftSha256`, `finalSha256`, `scopeSha256`, and `verdict` (`pass` or `findings`). The checker returns the report and scope digests to identify what the audit covered: report digests bind the stage, title, and ordered claim projections; the scope digest binds the cutoff, ordered query IDs and digests, and ordered attempt records with dates and source digests. These are digests of the checker's field projections, not of arbitrary JSON file formatting or extra fields. Preserve old receipts. Changed digests identify the need for a fresh audit; they do not update its verdict.

### Read the result

In the synthetic example, the draft traces the west-desk hours to the first query and held source revision; the final uses the refined query and a different source revision. The annex lookup failed. Its claim remains `unresolved` in both versions, and an audit pinned to an earlier final report is `stale-audit`. A current audit alone still cannot clear that unsupported final claim.

In a separate check, omitting the unsupported claim from the candidate final leaves the draft and failed attempt intact. A current passing audit and a cited source dated on the cutoff yield `clear-on-held-records`. Changing only the report makes the audit stale; changing only the source date to after the cutoff blocks clearance even with a current passing audit. Inspect the claim reason (`after-cutoff`) separately from the gate blocker (`unresolved-final-claims`).

Treat malformed input as a failed check, not as a clean gate. The checker does not authenticate approvals, attest review independence, assess paraphrases, verify publication dates outside the held record, or authorize release. A trace confirms an exact text match to the pinned local excerpt, not the truth of the claim.

### Workshop spare card replay

In the `2ddbf6` workshop fixture, the first held query, `fold-cards`, checks the morning card. The draft `Card notes` traces “Card A is on the yellow mat.” to `first-read` on June 1, 2025. The second query, `latest-cards`, is pinned to the first and checks the updated card. `Workshop notes` traces “Card B is on the blue mat.” to `second-read` on the June 2 cutoff. Each claim carries its own query and source digests and an exact byte span. Keep `no-card`, the second query’s failed spare-card lookup, with its reason and no source or span.

- **Original:** Changing the final title after the audit leaves both main-card claims traced, but the unresolved spare-card claim and stale audit block the final. Removing only the unsupported final claim and auditing the exact candidate clears it on held records. Keep the original draft, unresolved draft claim and failed attempt.
- **Consolidated:** Verify both main-card bindings and the failed attempt on the candidate without the unsupported final claim. A title-only change yields `stale-audit`. Independently, change only the second checked source date to June 3 and rebind the audit; `after-cutoff` still leaves the final claim unresolved. A current passing audit does not settle the date issue.

The query approvals and the audit in this example are synthetic declarations; no search or review is initiated.

<a id="recipient-access-evidence"></a>

## Separate local bytes, recipient access and delivery

These are two distinct fictional access dialects. Neither contacts recipients, changes permissions, or proves delivery. See [review context and delivery](#review-context-and-delivery) for the separate request, attempt and handback records.

### Dated grant and denial records

Use caller-supplied bytes of at most 1 MiB and retain the original records separately from the derived result.

Call `reviewRecipientDelivery(artifact, request, approval, observation)` with current artifact bytes and a request carrying `recipient` and lowercase SHA-256 `sha256`. Supply the prior approval record or `null`; the checker preserves it as evidence of what was recorded, not as authority for a new revision. The optional observation carries `recipient`, `sha256`, `origin`, `date` (`YYYY-MM-DD`), and `state` (`denied` or `granted`).

A relay is `relay-only`, even when it names the current recipient and digest. A direct record for a different recipient or digest remains `wrong-recipient` or `wrong-revision`. A dated denial bound to the matching artifact and intended recipient produces `failed-access` and no completed delivery. Even a bound access grant is only `access-recorded`, not verified receipt or completed delivery.

### Checked direct read versus relay

Call `classifyRecipientEvidence({ bytes, expectedSha256, recipient, observation })` with a held Buffer no larger than 1 MiB and opaque fictional recipient labels. The helper hashes the bytes. `observation` is `null` or has `{ kind, recipient, sha256, permitted, checked }` with `kind` of `relay` or `direct-read`. Keep the mismatched observation and its reason locally; do not rewrite it under the intended recipient or digest.

| Case | Expected observation |
| --- | --- |
| `1107e9` | A different steward's read of the exact current digest cannot confirm the intended steward's access. |
| `38dc61` | A read of an older copy is stale despite verified current local bytes. Only a permitted, checked direct-read declaration pinning both the recipient and the current digest matches this fixture. |
| `4d5df6` | Exact local bytes plus a relay assertion leave access and delivery unconfirmed. |

The shared consolidated check runs all three negatives separately for each case. Even `matching-fixture-observation` does not authenticate a recipient or establish delivery: delivery remains `unconfirmed` in every result.

A missing observation, unchecked or unpermitted direct read, or mismatched local bytes also leaves access unverified.

<a id="repair-patch-and-capture-replay"></a>

## Revision verification on fictional kite records

From the checkout root, run `node --test test/research-revision-verification/repair-patch-and-capture-replay.test.mjs`. This one test file uses in-memory fixtures. It makes no network requests and changes no source, permissions, or delivery state.

| Receipt | Local check | Boundary |
| --- | --- | --- |
| Table accessibility | [Packet table declaration retest](#packet-table-declaration-retest) | Native observations remain open. |
| Matched captures | [Synthetic caption and legend pixels](#synthetic-caption-and-legend-pixels) | No changed-build clipping observation. |
| Page-scoped PDF correction | [Page-scoped PDF correction](#page-scoped-pdf-correction) | Native opt-in observation remains open. |
| Shared-root matrix | [Compound report packet retest](#compound-report-packet-retest) | Only observed root links clear. |
| Skill change records | [Competing proposals and exact check subjects](#competing-proposals-and-exact-check-subjects) · [Affected pack scope case](#affected-pack-scope-case) · [Held snapshots and repair cap](#held-snapshots-and-repair-cap) | Distinct fixture verdicts, not approval. |
| Manuscript patch preview | [Preview one current selected edit](#preview-one-current-selected-edit) | Preview only; no file is edited. |

These helpers accept bounded fixture dialects, not general skill documents, document review evidence, accessibility trees, or screenshot formats. For a real observation, retain the exact original and revised artifact pins and record the tools, capture settings, environment and locations separately from these fixture results.

The packet criteria supply provenance only; this replay uses no upstream source bodies or executions.

### Page-scoped PDF correction

The optional native fixture uses `FIGURE_PROOF_PDFTOPPM` and `FIGURE_PROOF_PDFTOTEXT`, the existing local opt-ins. Use absolute paths to trusted preinstalled Poppler tools; no download or discovery. The test reads page 2's text and compares all three page rasters against the original under the same settings. It keeps original and revision digests and rejects a variant whose page 3 changed.

In that checkout-only test file, the witness is `native PDF: page 2 typo correction leaves page 3 intact only in the intended revision`. The intended candidate changes page 2 from `Red ktie` to `Red kite` and only its raster may differ. The other candidate has the same corrected page 2 but changes page 3 from `Blue kite` to `Green kite`; reject it and reject pairing its bytes with the intended candidate pin. Compare pinned 160 × 72 grayscale rasters at 72 DPI under the same settings.

**Open until the opt-in observation runs:** without both tools the test skips. This is not a PDF editing tool or a review of any actual manuscript.

<a id="retained-review-dissent"></a>

## Replay retained review dissent

When two first-look declarations disagree and the only repair leaves the finding unresolved, keep both declarations and stop `still-open`. Do not treat the producer's check, a prior-revision review, or an unavailable reviewer as closure. None of these records changes a release decision.

From a source checkout, run `node --test test/research-revision-verification/retained-review-dissent.test.mjs`. It makes small synthetic files and runs three existing review checkers for revision, round, and post-fix evidence. No reviewers or models are run.

### Preserve and replay an exhausted repair

1. Keep the original candidate and the repaired candidate as separate files. Keep the raw UTF-8 JSON record along with separately retained SHA-256 digests of each artifact and the record. Pin the finding and its closure criterion separately from the candidates. Do not reconstruct the original declarations from a summary or update a pin to accommodate changed bytes.
2. Use a `schemaVersion: 1`, `kind: "retained-review-dissent"` record with `runId`, `producerId`, `repairCap: 1`, and `finding` (`id`, `findingSha256`, `closureCriterionSha256`). Its `events` array holds exactly four entries in recorded order:
   - Two `type: "first-look"` entries. Each has the same `runId`, original `candidateSha256`, and `findingId`, `findingSha256`, `closureCriterionSha256`. Supply a `reviewerId`, a short `reason`, and a `verdict`. Use distinct non-producer labels and opposite verdicts (`open` and `closed`). The `closed` first look is that reviewer's position on the original revision, not a closure decision on the repaired version.
   - One `type: "cross-disclosure"` entry with the same `runId` and original `candidateSha256`.
   - One `type: "repair"` entry with the same `runId`, `attempt: 1`, the two artifact pins (`priorSha256`, `currentSha256`), the same three finding fields, and `outcome: "unresolved"`.
3. From this skill's directory run `node scripts/check-retained-review-dissent.mjs PRIOR CURRENT RECORD` and compare the reported file hashes with the frozen pins. A matching replay returns `still-open`, `budgetExhausted: true`, and both first looks unchanged (exit 1). Invalid sequence or mismatched inputs return exit 2. This narrow checker only replays the exhausted-dissent case; it does not authorize another attempt or determine whether the repair worked.

### Check closure separately

| Supplied evidence | Synthetic result |
| --- | --- |
| A named declaration on revision A and a current unresolved comment on revision B | The declaration is stale when offered for B. The B comment is open even when the A record is kept as history. |
| A passing builder check with no reviewer disposition, a producer self-review, or a distinct reviewer on the prior diff | The finding stays open; the post-fix handoff is blocked. |
| An independent reviewer is unavailable and the required check was not run | Blocked, not closed. |
| A current closure with matching candidate, diff, finding, criterion, and exact receipt bytes | `declared-independent-review-recorded`. Changing only the receipt bytes invalidates the recorded binding. |

For the post-fix cases, reuse `node scripts/check-independent-post-fix-diff.mjs BEFORE CANDIDATE DIFF WORKLIST RECEIPT` from the skill directory. Keep exact diff, worklist, and receipt bytes separately from both artifact versions. An exit 0 records a consistent closure declaration; it does not authenticate the reviewer, prove independence, rerun a check, or authorize release. Likewise, replaying an ordered dissent record does not prove when the reviews were collected or what information reviewers actually saw.

<a id="review-assignment-reconciliation"></a>

## Reconcile review assignments against supplied evidence

Keep requirements, assignments and observations keyed to the exact artifact and revision.

### Exact revision and review separation

Compare the assignment with the supplied artifact and review evidence by exact revision. Keep omitted, stale, self-reviewed and rollback-unverified work open. Show the original requirement and the supplied review together without treating a proposed amendment as adopted. These records do not prove identity, actual independence, a restored external system, or receipt by anyone.

<a id="review-batch-blocker-and-tally"></a>

## Review batch blockers and current finding tally

Use this opt-in sidecar when one local result must distinguish a genuinely absent optional source from an unreadable required source and count repeated findings on the current bytes. Keep using the scoped-review checker for multi-path lens receipts. The sidecar does not change that checker's inputs, statuses, or malformed-input handling.

```sh
node skills/research-revision-verification/scripts/check-review-batch-blocker-and-tally.mjs ARTIFACT-DIRECTORY REVIEW-RECORD
```

Select a trusted, quiescent local directory and a local UTF-8 JSON record. No candidate file is executed. The record has `kind: "review-batch-blocker-and-tally"`, `schemaVersion: 1`, and `batches` (at most 32; at least one required). Each batch has a unique `id`, a boolean `required`, one relative `path` (use `/` separators), and a `receipt`. A receipt is either `null` or an object with `sha256` (the exact bytes the reviewer read) and `findings` (at most 32 entries; use `[]` if none). Each finding has an `id`, one-based `line`, and `text` (the exact nonempty line without its terminator, up to 512 characters). Use lower-case ASCII IDs with digits, hyphens, or underscores, starting with a letter or digit. Pin the receipt from the reviewed copy, not by hashing the current file to make an old receipt pass.

| Batch status | Interpretation |
| --- | --- |
| `current` | The artifact matches the receipt and the receipt declares no findings. |
| `optional-absent` | An optional path is absent and there is no receipt. |
| `missing-path-batch` | The artifact is readable, but there is no receipt. |
| `missing-artifact` | The path is absent despite being required or cited. |
| `unreadable-artifact` | The path ends in a directory instead of a file, or access to it is denied. |
| `stale-read` | The artifact's current digest differs from the receipt; its findings do not enter the tally. |
| `findings` | The receipt matches the current bytes and every reported line matches its stated text. |

The JSON result gives a record digest, per-batch status and digests, blocking batch IDs, and `currentFindingCount` with the exact `currentFindings`. Repeated reports of the same ID and exact path, digest, line, and text count once, with all contributing batch IDs. Different IDs at the same anchor stay separate. One current ID with conflicting anchors is invalid.

Exit `0` means `clean` within the supplied batches; only `current` and `optional-absent` are nonblocking. Exit `1` means `blocked`, even if the tally is zero. Exit `2` means invalid input or inspection failure, with no JSON result. Duplicate keys, unknown fields, traversal, links, oversize inputs (more than 1 MiB per file), and mismatched current anchor text are not converted into readiness results. The tally checks receipt identity and anchors; it does not establish reviewer independence, finding correctness, or release readiness.

<a id="review-cap-evidence-replay"></a>

## Replay recorded review at the two-round cap

A passing review on identical candidate bytes is not transferable between runs. This synthetic exercise replays recorded evidence without dispatching a reviewer, rerunning a check on the candidate, or authorizing any action.

From a source checkout, run `node --test test/research-revision-verification/review-cap-evidence-replay.test.mjs`. The test uses the existing `scripts/check-bounded-review-rounds.mjs` checker, tiny synthetic local files, and an exact candidate and ledger SHA-256 for each snapshot. It does not depend on a previous checkout or any external service.

| Recorded situation | Replay at cap | Required findings still open |
| --- | --- | --- |
| Current row-count closure and an unavailable units review | Row count is `declared-closed`; units is `unavailable`. | `units` |
| Run A declared a pass; run B has the same candidate digest and an open units review | Run A's ledger remains separate. A declared human decision to continue drafting is retained but cannot change run B's result. | `units` |
| Run A's completed units receipt is presented in run B; labels are partial; denominator was not reviewed | `stale-receipt`, `partial`, and `missing` are all retained. | `units`, `labels`, `denominator` |
| Partial labels review and timed-out units review | `partial` and `blocked` with `attemptStatus: "timed-out"`; restart changes neither. | `labels`, `units` |
| Run A's prior pass and run B's provisional approval of the same bytes | Run B stays `open` with `attemptStatus: "provisional"`. | `units` |
| Run B's closing receipt cites the same evidence digest as a declaration from run A | `stale-evidence`; a declaration pinned to run B is the positive control. | `units` |

### Freeze and replay the exact state

1. Keep each run's full `bounded-review-round-ledger` and exact candidate bytes. Include every earlier round and its original receipts and evidence declarations. Keep the candidate and ledger digests separately from the snapshot. A digest of the candidate alone cannot distinguish two runs.
2. Keep outcomes separate from permissions. In this exercise, `unavailable` and `partial` are native receipt verdicts. The synthetic `attemptStatus` on a non-closing receipt preserves `timed-out` or `provisional` without inventing a new checker verdict. The checker echoes receipt records but does not interpret `attemptStatus`. A separately recorded `humanDecision` is archival metadata, covered by the ledger digest but not read as review evidence or authenticated by the checker. Do not turn any of these declarations into a `closed` verdict.
3. On restart, compare the candidate and ledger bytes to their retained digests before running `node scripts/check-bounded-review-rounds.mjs FINAL-CANDIDATE LEDGER` from the skill directory. Use the bytes as frozen, not reconstructed from a summary or repinned to accept a change. Keep the prior receipts and the reported `remainingRequiredIds`, even if a finding had a passing receipt in an earlier round.
4. Record `pending` below cap and `budget-exhausted` at cap if required findings remain (both exit 1). Replay at cap is not permission to add another round; the two-round checker input rejects a third round (exit 2). A future authorized review needs its own fresh, exactly pinned receipts. Exit 0 records consistent closure declarations only; actual evidence sufficiency, reviewer independence, human authority, and any promotion or release decision remain outside this replay.

<a id="review-context-and-delivery"></a>

## Review context and handback

Keep three records separate: a review request and its response, a producer check, and a handback proposal and its attempt. A late response belongs to the requested revision. A passing producer check does not complete a review request, and a matching digest does not prove independent review or delivery.

### Check a local record

From the skill directory, run `node scripts/check-review-context-and-delivery.mjs PRIOR CURRENT RECORD`. Use trusted, stable local files. The checker reads two distinct candidate files (up to 1 MiB each) and one JSON record (up to 256 KiB). Use lowercase SHA-256 hex strings and short opaque IDs and labels.

- Set `kind: "review-context-and-delivery"`, `schemaVersion: 1`, `runId`, `priorSha256`, and `currentSha256`. The revision digests must match the supplied bytes. A revision pin in the records below is the pair `runId` and `candidateSha256`.
- `requests` holds up to 64 entries. Each request has a revision pin, unique `id`, `reviewerLabel`, one to 32 distinct `claimIds`, and `response: null` while queued. A response repeats the original revision pin, `requestId`, and `reviewerLabel`. It has a `recordedOn` date (`YYYY-MM-DD`), a `state` of `responded` or `unavailable`, and `observations` (empty for `unavailable`). Each observation names one requested `claimId`, gives a `verdict` (`accepted` or `rejected`), and has `evidence` with its original revision pin, `claimId`, `reviewerLabel`, and `sha256`.
- `producerCheck` is `null` or has a revision pin, `state` (`passed` or `failed`), and `evidenceSha256`. This records a producer's check only.
- `handback` is `null` or has a `proposal` with a revision pin, `id`, and `destinationLabel`, plus `attempt: null` until there is an attempt record. An attempt repeats the revision pin, `proposalId`, and `destinationLabel`. It has `state: "failed"`, `failureCode`, and `receiptSha256: null`, or `state: "receipt-recorded"` and a `receiptSha256`. A mismatched attempt remains visible as `stale-attempt`; it does not complete the proposal. `receipt-recorded` is a matching declaration, not proof of receipt by the intended party.

Exit 0 means the record was readable and structurally valid, **not** that the review or handback succeeded. Exit 2 means invalid or unreadable inputs. A response with mismatched pins is stale; a matching response with missing or stale claim evidence is partial. A newer date never overrides an old evidence pin. A response with a current rejection can be recorded as `responded`; that is task status, not finding closure. For each current request, `restartPoints` lists the exact request and claim to revisit and why, including rejections and unavailable contexts. Preserve both candidate files and the record whose `recordSha256` is reported. Obtain fresh evidence for the open claim against the current revision; don't change the old pins or erase dissent.

Use [the bounded round checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-bounded-review-rounds.mjs) separately for required finding closure. At the cap, a same-digest receipt from a different run, a current partial receipt, and an absent required check remain unresolved. Neither checker inspects the cited evidence contents, authenticates reviewer labels or actual independence, performs handback, proves delivery, or authorizes release.

### Synthetic checks

From the source checkout, run `node --test test/research-revision-verification/scripts/check-review-context-and-delivery.test.mjs test/research-revision-verification/bounded-review-rounds.test.mjs`. The cases cover a late v1 response with v2 still queued, exact partial claim coverage and an unavailable context, a v2 producer check with failed handback, a stale v1 observation beside a current rejection, and a newly dated response with stale evidence and no second context. The existing bounded-round case checks the shared cap condition separately.

<a id="review-stable-finding-coverage"></a>

## Stable findings and review coverage

A change of location does not close a finding. At the round cap, keep the original finding ID, name the unchecked material, and stop without declaring readiness—even when a separate wording fix was recorded as closed.

From the source checkout root, run `node --test test/research-revision-verification/review-stable-finding-coverage.test.mjs`. The fixtures use small synthetic text files and declarations. The PDF snapshots are text stand-ins, not actual renders. Nothing dispatches a review, runs a model, or promotes a draft.

### At the round cap

- Keep the concern and its closure criterion under `missing-count` as its locator moves from `Setup:2` to `Results:3`. Pin each round to its own source bytes. Treat the locator as metadata, not as the finding's identity.
- Record a separate closure declaration for `subject-agreement`. Give it its own evidence pin; never use it to clear `missing-count`.
- The bounded-round checker reports `budget-exhausted` with `missing-count` open and `appendix-unchecked` missing. The scoped-evidence checker independently names `appendix.txt` as uncited. A declared read of the current body does not cover it. The moved-paragraph case without the wording receipt is tested separately.

### Separate review records

| Scenario | What the replay retains or reports |
| --- | --- |
| The second revision fixes wording and scores higher, but introduces a declared unsupported claim | Keep both revision records and both verdicts; retain the earlier source pin despite the higher score. This does not declare that earlier source ready. |
| Two judgments refer to the frozen criteria and current source, both before the scheduled reveal | Keep both judgments. Mark the assessor with recorded early exposure `unblinded` even if that assessor declared blinding. Scheduled reveal and individual exposure are separate. |
| Two lenses flag the same omission | Keep one issue ID with both assessment rows. One lens reports body and appendix coverage; the other reports body only. Agreement is not evidence of closure or additional coverage. |
| A reviewer reports reading the prior PDF snapshot and the author reports a current-source self-check | Keep the two revision and artifact scopes. Both current-render scopes remain unchecked by a non-self assessment; no independent current-render review is established. |
| Two assessments of the exact current source precede reconciliation; the second is a same-model fallback | Preserve both verdicts and dissent, record the declared execution modes and model labels, and leave independence `not-established`. Different reviewer labels are not independent-review evidence. |

### Replay boundaries

Keep exact source, render-proxy, criteria, response, evidence, and record digests separately from the replay inputs. Compare exact bytes on replay, including whitespace; do not regenerate the expected pins from changed inputs. The bounded and scoped checkers handle the cap and path coverage. The supplemental checker handles two declared assessments of one stable finding, exposure ordering, and retention after a declared regression. Its success means the synthetic record is consistent, not that any review requirement passed. Record history, timing, exposure, actual reads, render equivalence, evidence quality, and reviewer identity or independence still need verification outside the exercise. There is no readiness, promotion, or release decision.

<a id="review-stop-reasons"></a>

## Review stop reasons

Record why each activity stopped separately from the overall review outcome. A blocked transfer is not a completed or unavailable local review. A closed item is not readiness. When required findings remain open at the cap, report `budget-exhausted` and the reason each item did not close. Do not propose another round in that run.

| Situation | What to retain |
| --- | --- |
| Transfer blocked; local review outstanding | Keep the transfer scope decision (or its absence) and the local review's `pending`/`missing` state separately. Do not dispatch. At the cap, a same-candidate receipt from another run is stale, and a partial receipt does not fill a missing required check. |
| Design finding carried into code review | Keep the finding and closure criterion pins. An operator's rerun can be retained as evidence, but an operator who authored the candidate cannot fill the independent slot. An unavailable independent attempt does not close the blocker. |
| New edit exceeds the authorized scope | Keep the exact before/after candidate pins and the scope finding even if another item closes. Record the scope violation alongside exhaustion; do not report convergence. |
| One item closes; another check is stale | Report which item closed and the remaining required finding. Preserve the stale receipt and any earlier unavailable attempt instead of folding them into one failure. |
| Intermittent mismatch on A; replay blocked on B | Preserve the A observation on its original revision. On B record the replay blocker and separately record that independent review is still outstanding. Do not copy A's result into B's evidence slot. |

### Resume locally

Save the run ID, last round number, independently computed SHA-256 of the candidate and ledger bytes, and the remaining finding IDs and their statuses. Keep separate byte pins for any prior candidate, observation, scope worklist and decision, or transfer proposal used to explain the stop. Check those pins when restoring; replay the local checker on the same bytes. At the cap this restores an evidence checkpoint, not permission to continue the capped run. Missing authorization, an unresolved scope violation, or missing review evidence must still be resolved before making the corresponding claim.

The bounded-round checker checks declaration consistency and the final candidate bytes. It does not authenticate reviewers or inspect observations, detect scope changes, or manage transfer authorization. Use the local scope checkers on separate records where relevant, and retain their reports with the review checkpoint. A test with a synthetic blocked replay does not execute a replay, and a consistency check does not authorize transfer or release.

From the checkout root, run the focused synthetic cases:

```sh
node --test test/research-revision-verification/review-stop-reasons.test.mjs
```

<a id="revision-dependency-invalidation"></a>

## Audit what an exact revision invalidates

A change can stale dependent evidence without changing the dependent file. Use the [local fixture checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-dependency-and-recipient-retests.mjs) with held revision records.

### Transitive scope and locator rechecks

The scoped byte checker can tell whether a cited file changed. The dependency audit also detects a changed input when its dependent file is byte-identical. Call `auditRevisionDependencies({ index, prior, current, checks })` on held records:

- Describe each indexed item as `{ id, owner, dependencies }` in dependency-first order. An input leaf with no check of its own has `owner: null`; every checked item names its current responsible owner. Keep the graph fixed across this comparison; a graph redesign requires a new index and fresh review outside this replay.
- Match the same item IDs in both snapshots. Each pin is `{ id, locator, sha256 }`. The caller supplies the pins; the helper does not open locators or inspect file bytes. For a move, preserve the ID, change the locator, and retain the old snapshot.
- An entry in `checks` is `{ id, scopeSha256, evidenceSha256, verdict }` with a `pass` or `findings` verdict. The helper reports a current scope derived from the item's locator, digest, owner and transitive dependency scopes. Keep earlier checks. Do not substitute a new scope in an old receipt: append a new record only after a fresh observation. A matching pass still waits for unresolved checked dependencies. `verified-on-held-records` describes these declarations, not independent verification.
- Limits: 32 indexed items, eight dependencies per item, and 64 check declarations, with at most one declaration per item and scope. Digests are lowercase SHA-256 hex.

| Case | Expected observation |
| --- | --- |
| `774d5a` | Amending the rule to count completed folds stales the figure and preregistration checks even though neither file changed. List both owners and require each fresh check separately. |
| `1c1ff1` | The unchanged guide page still cites the moved module's old locator; the room page stays current. |
| `f32903` | The two held topic questions stay fixed. Changing the fold query stales only its evidence and the joined report after the query itself is rechecked. Keep the room work current; require fresh evidence and report checks. |

### Affected pack scope case

Apply the [same scope audit](#transitive-scope-and-locator-rechecks) to the kite packet’s shared skill change. The shared input changes, staling both dependent packs, A and B; pack C has no dependency and does not change scope. A receipt for pack A only verifies A on held records. Each affected pack needs its own matching pass; even after A and B pass, unrelated and untested pack C stays `missing-check`, without a passing verdict.

<a id="rival-preserving-retest-handoff"></a>

## Hand off a retest without closing its rival

Keep the proposed next observation and the competing explanations in the same handoff.

### Single factor retest and open rival

For `7b5c25`, call `retestHandoff({ observation, hypotheses, candidates })`. Supply two explanations with `{ id, factor, rationale }` in priority order and up to eight candidates in selection order. A candidate names distinct factors in `changes` and `holds`, a `measure`, two predicted outcomes in hypothesis order, and an `observed` result or `null`. The helper records the first eligible check with different predictions. A newer ledger snapshot narrows the difference with the counting unit held fixed, which is consistent with stale data in the fixture. Keep unit mismatch open because no unit-change check ran. A contrasted prediction is not a validated causal explanation.

The first offered comparison predicts the same narrowing under both explanations; do not select it. When the discriminating check has no observed result, stale data stays `open-awaiting-result`, while the counting-unit hypothesis remains `open-untested`. When no discriminating check is available, both stay open and untested.

<a id="scoped-lens-coverage-fixtures"></a>

## Scoped lens coverage fixtures

A clean lens is not a clean review. Keep the status of each declared path batch separate from reviewer availability and from the disposition of a finding. These fixtures use only synthetic local text and JSON, not candidate code.

From the source checkout root, run:

```sh
node --test test/research-revision-verification/scoped-lens-coverage-fixtures.test.mjs
```

### Expected results

| Replay | Expected result |
| --- | --- |
| Missing batch and changed candidate | Two required batches block: one has no receipt (`missing-path-batch`), and the other's unchanged receipt cites old bytes (`stale-read`). |
| Consolidated coverage replay | The same required failures block. A third, optional lens is explicitly `optional-skipped` with a reason and no reads. After fresh receipts cover both required batches, the optional skip remains and does not block the scoped check. |
| Calculation dissent | An exact-text calculation check exposes an incorrect rate. A second reviewer records an opposing interpretation. Both observations survive; the unavailable protocol lens has no scoped receipt and does not count as a review. |
| Accessibility and numerical checks | Missing alternative text is a finding. Recomputed group totals support a separate current numerical pass. The methods lens is unavailable, not passed or explicitly skipped. |
| Table schema and package review | The table omits the column required by the bundled reader contract. Both lens observations remain, and the fixture groups them under one issue with one owner. The optional cover-note lens is separately skipped. |
| Incomplete methods round | Only one of two requested lenses responds. The analysis objection stays visible and an unavailable methods response does not count toward a complete round. |
| Verified regression and speculative concern | The summary and component tally demonstrate an incorrect count. A representativeness concern remains speculative, regardless of its possible impact. Independent replay is recorded as unavailable; the fixture's arithmetic check is not that replay. |

### Interpreting the evidence

The scoped checker rehashes the exact bytes cited by each receipt; it does not check the substance of the receipt. A missing required receipt blocks the scoped check, but does not explain why the lens was not run. The context checker preserves a separate, revision-pinned unavailable response with no observations. Its successful exit means the record was checked, not that the review round is complete.

The tests assert the synthetic arithmetic and text observations and group duplicate observations by issue ID in the fixture. They do not add a production findings schema, deduplication workflow, or reviewer orchestration. Record hashes cover the exact JSON supplied to each checker; artifact hashes cover the cited files separately. A current pin does not authenticate reviewer identity or independence, close a finding, or authorize a handoff or release.

<a id="shared-root-correction-evidence"></a>

## Bind shared corrections to observed symptoms

Reuse a passing root retest across symptoms only where the root link, fixture and candidate match. A report can stay open even after a symptom is cleared.

### Candidate and fixture bound root retests

The matrix binds each root observation to exact fixture and candidate bytes, then summarizes each report from its symptom rows. A `partial` report has both cleared and open symptoms. `unverified` means there was no unique matching observation; it is distinct from a failed retest. The helper reads observations, not candidate programs; the tests compute their observations from in-memory fixture data.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Normalization matrix | Reports A and B share a normalization defect. A normalization pass clears their two label symptoms; a failed filter check leaves B partial. | A single root pass carries only to symptoms linked to that root. Old-candidate and wrong-fixture filter observations do not clear B's independently unverified symptom. |
| Shared parser | One frozen fixture checks parsing two tray tokens and clears two linked symptom entries. B turns from partial to cleared only after its filter gets a separate pass. | Uses the same root-to-symptom rules as the normalization matrix, with a distinct parser observation. |
| Candidate comparison | Both toy patches rerun the same fixture and keep separate candidate pins; only the second fixes the filter. The first stays partial. | The comparator cannot borrow evidence from another candidate. |

### Compound report packet retest

Reuse `correctionMatrix` from the [candidate and fixture bound retest](#candidate-and-fixture-bound-root-retests). In the kite packet, the `label` root clears symptom `a` on report `one` and symptom `b` on `compound`. The only `filter` pass refers to an old candidate, so symptom `c` on `compound` and symptom `d` on `three` remain open; that stale record is not a current failure. The three reports are `cleared`, `partial`, and `open`, respectively.

<a id="skill-obligation-change-review"></a>

## Review changes to skill obligations

Track obligations, declared fixture checks and formatting separately. These records do not authenticate a reviewer, demonstrate policy compliance, or establish release readiness.

### Marker obligations and reference relocation

The skill replay uses explicit `STOP`, `OUTPUT`, and `REF` markers with stable IDs. A moved reference needs identical old and new content bytes and a relocation record binding its ID, paths, content digest, and both skill digests. Formatting checks the local marker syntax only. Keep the per-entry ledger even when its overall result is blocked. A synthetic relocation record is not human approval or proof of release readiness.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Skill change ledger | A shorter skill moves a pinned reference but removes a mandatory stop. The move is accepted, the stop is blocked, and formatting stays green. | Restoring the stop changes the obligation disposition, not formatting. Stale relocation observations or changed reference bytes keep the move unverified. |

### Competing proposals and exact check subjects

`skillLedger` keeps the candidate and preimage pins and competing proposals by target. Selecting both `narrow` and `broad` for the trigger causes a collision. Selecting only `narrow` retains its preimage, the unselected alternative and the named `kite-narrow` fixture. A check must uniquely match both the candidate-bound change subject and that fixture. Without it, the selected proposal is `missing-check`; with it, the selected proposal is `verified-on-fixture`, while the other stays `unselected`.

In a separate case, the trigger edit has a matching check but the changed output has none. In both cases, reuse the [marker obligations](#marker-obligations-and-reference-relocation): the byte-identical reference move is accepted, the removed stop is blocked, and formatting still passes. A correct declaration does not run a check.

<a id="tutorial-and-reading-view-retests"></a>

## Local revision review replays

From the source checkout root, run `node --test test/research-revision-verification/scripts/check-tutorial-and-reading-view-retests.test.mjs`. The fixture helper is `scripts/check-tutorial-and-reading-view-retests.mjs` relative to this skill. These checks use original, fictional tray-label records. They neither invoke upstream code nor authenticate any external decision.

### Tutorial alignment and offline reading views

| Review | Original and consolidated observations |
| --- | --- |
| [Tutorial alignment](#objective-exercise-alignment-retest) | See the paired case row in the guide. |
| [Source inventory](#bounded-offline-view-fidelity) | See the paired case row in the guide. |
| [Design navigation](#bounded-offline-view-fidelity) | See the paired case row in the guide. |
| [Findings ledger](#bounded-offline-view-fidelity) | See the paired case row in the guide. |

### Shared fixes and skill obligations

| Review | Original and consolidated observations |
| --- | --- |
| [Normalization matrix](#candidate-and-fixture-bound-root-retests) | See the paired case row in the guide. |
| [Shared parser](#candidate-and-fixture-bound-root-retests) | See the paired case row in the guide. |
| [Candidate comparison](#candidate-and-fixture-bound-root-retests) | See the paired case row in the guide. |
| [Skill change ledger](#marker-obligations-and-reference-relocation) | See the paired case row in the guide. |

<a id="tutorial-revision-checks"></a>

## Check tutorial changes on exact revisions

Use the corresponding fictional fixture for each check. A flag or passing retest here is not approval to publish the tutorial.

### Stale demo references

Pin the demo filename and its content digest. Rename the fixture entry without changing its payload. Pass the old and current names and a page-text map to `staleDemoReferences`. The fixture references filenames as inline code or exact link targets; `Caption: ` and `Nav: ` identify their respective roles. Record the page, line, role, stale name and expected name. This is flag-only: compare every page digest with its prior pin, including the unrelated page with a similar filename. This check does not render media or rebuild a site.

### Objective exercise alignment retest

For tutorial records, pass an `objective` with `id` and `teaches`, and `exercises` with `id` and `requires`. Keep the prior tutorial and target intact when recording a retest on the candidate. Tutorial pins hash the fixture's JSON serialization, not a general canonical JSON format.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Tutorial alignment | One of two exercises depends on untaught grouping. The TODO tells the author what to teach or remove and names the exercise and objective to retest. | Editing the exercise does not clear it. A retest must match the exercise, concept, objective, and candidate record and actually pass. |

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay revision verification on local fixtures](#editorial-retests-and-protocol-closure)
- [Verify revision evidence on local fixtures](#local-revision-evidence)
- [Local revision review fixtures](#dependency-and-recipient-retests)
- [Replay revision checks on a fictional kite inventory](#docx-review-records)
- [Local delivery, finding anchors, and patch scope](#delivery-and-manuscript-review)
- [Local revision review replays](#tutorial-and-reading-view-retests)
- [Frozen change campaign coverage](#frozen-change-campaign-coverage): reconcile missing and duplicate rows without treating coverage as completion.
- [Deck revision content and layout audit](#deck-revision-content-and-layout-audit): compare projections and keep layout declarations separate from observations.
  - Both guides use the same [combined checkout fixture](#frozen-campaign-and-deck-revision).
- [Revision verification on fictional kite records](#repair-patch-and-capture-replay)

### Independent byte-bound closure

For a separately supplied independent review worklist, run the existing [revision review checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-revision-verification/scripts/check-revision-review.mjs) from the checkout root:

```sh
node skills/research-revision-verification/scripts/check-revision-review.mjs REVISED-ARTIFACT WORKLIST
```

This check binds the declared review records to the exact revised bytes. It does not authenticate reviewers, inspect cited evidence, or substitute for observing the deck at the intended view.
