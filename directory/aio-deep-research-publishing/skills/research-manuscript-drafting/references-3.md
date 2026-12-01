# research-manuscript-drafting references

Worked examples and method guides for the research-manuscript-drafting skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="revision-locked-copyedit-replay"></a>

## Revision-locked copyedit replay

These ten independent synthetic variants replay prepared editorial decisions, not automatic detections. `source` and `candidate` are complete snapshots: join lines with LF and append one LF. Each `edits` row records a one-based source line, exact before and after, and the reviewer's rationale. Locate a unique excerpt on that line and record zero-based, end-exclusive UTF-8 byte offsets. `refuse` lists separate changes to try against the accepted candidate (exact before and after, then the reason to reject). Neither a passing byte check nor permission to propose a change resolves an author query or supplies evidence.

Replay the consolidated criterion separately using **Scoped wording after claim audit** in [Results-only copyedit cases](references-2.md#results-scope-copyedit-cases): audit the unsupported assertion, accept the Results-only wording, then fail the Methods rename and locked equation changes independently. None of the original-criterion passes below substitutes for that check.

### Sample and caveat

```json
{
  "id": "sample",
  "source": ["It is pertinent to note that the paper tally covered only the shaded benches. Wet mornings were not observed."],
  "candidate": ["The paper tally covered only the shaded benches. Wet mornings were not observed."],
  "edits": [[1,"It is pertinent to note that the paper","The paper","Remove the stiff lead-in; retain method, restricted sample and caveat."]],
  "lock": [1,"only the shaded benches"],
  "refuse": [["covered only the shaded benches","covered the benches","Fluent but removes the sample restriction."]]
}
```

### Math, citekey and a separate equation proposal

```json
{
  "id": "equation",
  "source": ["Here, $m$ is mass and $v$ is speed.","The index was computed as $m v$ [@mock:cart]."],
  "candidate": ["Here, $m$ is mass and $v$ is speed.","We computed the index as $m v$ [@mock:cart]."],
  "edits": [[2,"The index was computed","We computed the index","Use active voice without changing notation or citation."]],
  "refuse": [["$m v$","$m/v$","Math is outside the style authorization."],["@mock:cart","@mock:track","The citekey is outside the style authorization."]],
  "equationReview": {"authorizedSpan":[2,"$m v$"],"candidate":["Here, $m$ is mass and $v$ is speed.","We computed the index as $m v + q$ [@mock:cart]."],"defined":[[1,"$m$"],[1,"$v$"]],"query":[2,"q","What does the newly introduced q denote?","open"]}
}
```

The equation reviewer is authorised to review the separate formula proposal, not to approve its adoption. The symbol list and finding are reviewer declarations; no symbol parser is used.

### H3 citation anchors

```json
{
  "id": "anchors",
  "source": ["### Main bench","The test run matched the log [@mock:panel].","### Spare bench","The test run ended early [@mock:baseline].","Bibliography: @mock:panel; @mock:baseline."],
  "candidate": ["### Main bench","The trial matched the log [@mock:panel].","### Spare bench","The trial ended early [@mock:baseline].","Bibliography: @mock:panel; @mock:baseline."],
  "edits": [[2,"test run","trial","Use the agreed term in Main bench."],[4,"test run","trial","Use the same term in Spare bench."]],
  "refuse": [["matched the log [@mock:panel].\n### Spare bench\n","matched the log.\n### Spare bench\n[@mock:panel] ","Panel citation moved to Spare bench despite an unchanged bibliography."]],
  "h3": [[1,"### Main bench",[[2,"[@mock:panel]"]]],[3,"### Spare bench",[[4,"[@mock:baseline]"]]]]
}
```

### Repeated caveat opener

```json
{
  "id": "caveat-opener",
  "source": ["A limitation is that the racks were indoors, so the count describes indoor racks only [@mock:racks].","","A limitation is that the readings ended at dusk, so night readings are unknown [@mock:dusk]."],
  "candidate": ["A limitation is that the racks were indoors, so the count describes indoor racks only [@mock:racks].","","Because the readings ended at dusk, night readings are unknown [@mock:dusk]."],
  "edits": [[3,"A limitation is that the readings ended at dusk, so","Because the readings ended at dusk,","Vary only the second opener and retain the reason, limitation and citekey."]],
  "refuse": [["night readings are unknown","night readings follow the same pattern","Reverses the limitation without changing its citekey."]]
}
```

### Navigation-only opener scope

```json
{
  "id": "navigation",
  "source": ["## Bench checks","This section describes the checks. This section outlines the checks below. The tray was checked at dawn.","","The evening log was filed separately."],
  "candidate": ["## Bench checks","The tray was checked at dawn.","","The evening log was filed separately."],
  "edits": [[2,"This section describes the checks. This section outlines the checks below. ","","Both sentences repeat navigation without adding evidence; scope is the opening paragraph only."]],
  "lock": [4,"The evening log was filed separately."],
  "refuse": [["The evening log was filed separately.","We filed the evening log separately.","Unrelated paragraph outside the approved opener."]]
}
```

### Venue cuts and a proposed overclaim correction

```json
{
  "id": "venue",
  "source": ["For the benefit of the reader, the trays dried faster on the upper shelf [@mock:shelf]. The test used only empty trays. This comparison is the subject of this note."],
  "candidate": ["The trays dried faster on the upper shelf [@mock:shelf]. The test used only empty trays."],
  "edits": [[1,"For the benefit of the reader, the","The","Cut introductory padding without removing claim shelf-speed."],[1," This comparison is the subject of this note.","","Cut the closing signpost and retain claim empty-trays."]],
  "refuse": [["The trays dried faster on the upper shelf","Empty trays dried faster on the upper shelf","Scope correction is proposed but awaits independent review; do not silently adopt it."]],
  "venue": {"rule":"Tray Notes requires at most 15 whitespace-delimited words, counting citekeys.","cap":15,"before":29,"after":15,"claims":[["shelf-speed",1,"The trays dried faster on the upper shelf [@mock:shelf]."],["empty-trays",1,"The test used only empty trays."]]},
  "query": [1,"trays dried faster","Should shelf-speed be limited to empty trays in this trial? Review the proposed narrowing independently.","open"]
}
```

### British spelling with protected titles

```json
{
  "id": "spelling",
  "source": ["The team analyzed the color labels using sodium chloride as the reference.","The cited manual was ‘Color Labels in Field Work’ [@mock:manual].", "It may account for the shift."],
  "candidate": ["The team analysed the colour labels using sodium chloride as the reference.","The cited manual was ‘Color Labels in Field Work’ [@mock:manual].", "It may account for the shift."],
  "edits": [[1,"analyzed","analysed","Apply the requested British spelling to prose."],[1,"color","colour","Apply the house spelling to prose, not the cited title."]],
  "lock": [2,"‘Color Labels in Field Work’"],
  "refuse": [["‘Color Labels in Field Work’","‘Colour Labels in Field Work’","Cited title must retain its original spelling."]],
  "query": [3,"It","Does ‘It’ refer to the label coding or to the reference?","open"]
}
```

### Located Chinese edits

```json
{
  "id": "chinese",
  "source": ["关于本次测量，热电偶在室温下记录了 18 °C。需要指出的是，读数仅来自空箱。","","下一次测量尚未开始。"],
  "candidate": ["本次测量中，热电偶在室温下记录了 18 °C。读数仅来自空箱。","","下一次测量尚未开始。"],
  "edits": [[1,"关于本次测量，","本次测量中，","简化段首，不改测量条件。"],[1,"需要指出的是，","","删除套语，保留空箱限制。"]],
  "lock": [3,"下一次测量尚未开始。"],
  "refuse": [["下一次测量尚未开始。","下一次测量仍在等待启动。","Adjacent paragraph is outside the approved range."]]
}
```

### Confidence, units and author query

```json
{
  "id": "confidence",
  "source": ["The mean difference was found to be 4 ms (95% CI 1–7 ms).","The intake form lists PT."],
  "candidate": ["The mean difference was 4 ms (95% CI 1–7 ms).","The intake form lists PT."],
  "edits": [[1,"was found to be","was","Use a direct verb; preserve the estimate, confidence level, bounds and units."]],
  "lock": [1,"4 ms (95% CI 1–7 ms)"],
  "refuse": [["1–7 ms","1–7 s","Bounds are unchanged but the unit is not."],["lists PT","lists prothrombin time","An unconfirmed expansion of PT is not a line edit."]],
  "query": [2,"PT","Does PT mean prothrombin time or physical therapy on this form?","open"]
}
```

### Register with an unsupported specific fact

```json
{
  "id": "register",
  "source": ["The cessation of data acquisition preceded reopening of the hatch.","The log records the event order but no elapsed time."],
  "candidate": ["Recording stopped before the hatch reopened.","The log records the event order but no elapsed time."],
  "edits": [[1,"The cessation of data acquisition preceded reopening of the hatch.","Recording stopped before the hatch reopened.","Use the approved plain-language register for the first paragraph only."]],
  "refuse": [["stopped before the hatch reopened","stopped five minutes before the hatch reopened","The log does not support a specific elapsed time."]]
}
```

<a id="section-argument-and-reverse-outline"></a>

## Plan a section argument and reverse-outline the draft

Use this pre-draft and pre-merge check with a pinned draft, the stated research question, the held evidence, and the subsection's approved citation keys. This is a review pass, not permission to rewrite the draft or change its citations.

1. **Before drafting, give each paragraph a job.** Record its intended point, exact evidence locator, task, endpoint or metric, and test constraint. State which rows directly test the question and which only motivate it. If two studies use different conditions, give each a distinct role and add a synthesis paragraph that explains the difference. Keep an untested comparison open; two indirect rows do not become direct evidence when cited together.
2. **Read the opening independently of the claim register.** Enumerate the Abstract and Introduction assertions from the text, not from the declared list. For each, check whether it was listed and whether a recorded experiment measures the asserted endpoint under the claimed conditions. A listed claim can still be unsupported. Record the precise sentence, what the evidence measured instead, and what remains open.
3. **Reverse-outline before merging.** In each subsection, capture its opening thesis (or flag its absence), then record each paragraph's topic sentence and what it contributes to the stated question. A reported observation is not necessarily a thesis. Mark irrelevant topics and any conclusion that does not follow from the preceding evidence at their own locators. Name the missing premise; transition words alone neither supply it nor measure coherence.
4. **Compare, then check coverage.** In comparison prose, bind each study's task, metric and constraint to the appropriate approved key. State what cannot be inferred, not which method wins unconditionally. Recheck the draft against the plan: did both roles and the synthesis appear, were indirect rows kept indirect, and are omitted evidence or unresolved gaps still visible? Return located findings with the exact draft revision and leave the approved citation occurrences unchanged in the reviewed draft.

### Offline replay: two fictional tile-sorting studies

The held study cards below are the entire evidence set. They are fictional and do not represent papers or completed experiments outside this fixture. The `locators` are JSON pointers within the cards block.

```json
{
  "question": { "metric": "moves", "matchedConditions": true, "routines": ["Lark", "Reed"] },
  "approvedKeys": ["squareLog", "stripLog"],
  "listedOpeningClaims": ["Lark recorded 8 moves.", "Lark sorts tiles faster than Reed."],
  "studies": [
    { "key": "squareLog", "locators": "/studies/0", "routine": "Lark", "task": "sort square tiles", "metric": "moves", "value": 8, "constraint": "one-tray limit" },
    { "key": "stripLog", "locators": "/studies/1", "routine": "Reed", "task": "sort strip tiles", "metric": "seconds", "value": 11, "constraint": "two-tray limit" }
  ]
}
```

```text
# Abstract
Lark recorded 8 moves. Lark uses less energy than Reed.

# Introduction
Lark sorts tiles faster than Reed.

## Results
### Test conditions
Under a one-tray limit, Lark sorted square tiles in 8 moves [@squareLog].

Under a two-tray limit, Reed sorted strip tiles in 11 seconds [@stripLog].

However, Lark always beats Reed.

### Bench paint
Therefore, the bench was painted blue.
```

The first study supplies a move-count baseline; the second shows why an elapsed-time result from another task and tray limit is not a comparison against it. The synthesis must say a shared-condition move-count comparison is still missing. The Abstract adds an unlisted energy claim; the Introduction claims a speed comparison even though only Reed was timed. Neither opening comparison is supported. The first paragraph of **Test conditions** reports a result but does not introduce the subsection's argument. Its last paragraph makes a leap to universal superiority, and **Bench paint** does not answer the stated question. Keep both valid study citations where they are; for a *separate proposed comparison*, reuse those same keys with their actual conditions.

From the checkout root, opt in with `node --test test/research-manuscript-drafting/assets/section-argument-and-reverse-outline.test.mjs`. The replay reads just this asset, extracts locators from its controlled English fixture, evaluates the explicit study dimensions, and constructs a separate comparison. It does not extract claims or judge entailment in arbitrary prose, verify real studies, authorize citation edits, or approve a draft.

### Bounded contribution review

Pin the draft and its Abstract inventory together with the located comparisons, Results, objective and citation-to-assertion mappings. Test a universal gap against held near-neighbors; then test the narrowed gap and objective against that narrower scope. Keep the same bounded contribution at the end of Related Work and in the Introduction, and check its Abstract counterpart. For each contribution locate the mapped experiment, distinguish planned, missing and completed work, and give the locator of contradictory or omitted null evidence. For every prior-work citation identify method category, assertion role, exact passage and reason. A candidate rewrite is not approved wording; a bounded absence is not independently verified novelty.

- In the [tray replay](references.md#introduction-keep-novelty-and-contribution-claims-separate), a held wide-tray comparison defeats the universal gap. Ask the narrower question only if the held comparisons leave it open. A planned experiment cannot support a proven contribution.
- In the [Spanish draft](references-2.md#align-the-introduction-abstract-and-related-work), a stale Abstract, a missing mapped experiment and two unsupported sentences are separate findings. Give each sentence its own proposed, unrun search instead of adding citations. Return a scope disagreement or unresolved term to the author.
- In the [shelf fixture](references.md#contribution-and-related-work), limit the replacement to two shelves, one room and seven days. A located preprint passage can contradict the gap even while the bibliography key remains unresolved. Keep the omitted null comparison visible without calling it equivalence; check citation resolution and anonymization separately. The tagged records remain at the original path.

### Reverse outline handoffs

Read the frozen draft in order. Record paragraph ID, locator, role and citation keys; map each introduction promise from its exact text to a located answer. Topic overlap or a partial answer leaves the promise open. Report unused keys separately. Match declared claim scope to the results playing each role; route orphan results to the owner, keep a material null ablation as a limit, and check headline and conclusion wording for the observed population. See the [sequence](references-2.md#venue-style-evidence-readiness-and-substantive-review) and [orphan-result](references-2.md#separate-archive-closure-build-records-and-argument-review) cases. This compares annotations, not prose entailment. Keep any build record separately pinned to the draft and route label collisions to [static preflight](references-2.md#static-preflight-only).

### Study transition and Discussion

Map each opening question or follow-up motivation to the exact prior result and each discussion assertion to its numbered result, scope, units and role. Name rivals the follow-up actually tested; a locator mismatch leaves the rationale open, and an untested rival cannot be ruled out. When comparing prior work, retain its stance (including contradiction) and what the design difference prevents you from inferring. Keep unmeasured mechanisms as hypotheses and untested predictions as follow-up.

The [two-study record](#introduction-and-discussion) keeps the omitted prespecified null result alongside a positive primary result. The [bilingual discussion handoff](references-2.md#discussion-and-conclusion) instead has a null primary and positive secondary result: keep both without reversing their roles or widening the population. Explain the inference each limitation weakens (no follow-up limits persistence claims, not evidence of no persistence). A proposed replication remains future work, not a completed mitigation. Confirm wording and translated meaning with a reviewer against the same evidence; reconciliation of declared fields is not that review.

<a id="section-evidence-readiness"></a>

## Section evidence readiness

Use this check to review an evidence-linked section plan while sources, adjudication, or figures are still outstanding. It can accept a review record for planning without marking the draft ready. It does not draft, render, verify scientific support, or authorize publication.

```text
node scripts/check-section-evidence-readiness.mjs EVIDENCE_PLAN MANUSCRIPT_PLAN CLAIMS SOURCE [PLANNING_REVIEW]
```

Use regular files on trusted local storage. The checker reuses the manuscript plan checker for section allocations, claim and source file digests, UTF-8 byte spans, and display placement and ownership. The planning overlay and review each accept up to 64 KiB of UTF-8 JSON. Digests identify exact bytes, including whitespace and final newlines.

### Planning overlay

Set `kind` to `section-evidence-plan`, `schemaVersion` to `1`, and `manuscriptPlanSha256` to the SHA-256 of the exact manuscript plan file. Set the supplied integer `pageLimit`. In `allocations`, give each plan section exactly one `{id, quarterPages}` row. For an eight-page Introduction / Results / Discussion plan, `8 + 16 + 8` quarter-pages fit exactly. These are estimates; `renderedPages` remains `null`.

In `figures`, give each manuscript-plan display a row such as `{"id":"figure-2","render":null}`. Give Figure 2 its section and owner in the manuscript plan. A display can have a current source span and still have no render; a `null` source is a separate condition. This planning checker only accepts explicitly unrendered figures.

In `claims`, give each manuscript-plan claim one binding. For example:

```json
{
  "id": "C2",
  "words": 250,
  "outcomes": [{"id":"future-tray-count","evidenceIndex":null}],
  "figureIds": ["figure-2"],
  "review": {"id":"review-C2","stance":"disputed","adjudication":"pending"},
  "wording": null
}
```

`words` is a planned allocation, not a word count; the sum of claim allocations must fit the owning section. For a result with evidence, use its zero-based index in that claim's manuscript-plan `evidence` array. Each span must be assigned once. Use `null` for an unfilled result; the manuscript-plan claim must name an owner and reason in `open`. Each `figureIds` entry must match a known display. Use `supported` with `not-required`, or `pending` or `disputed` with `pending` and a named open item. The checker does not adjudicate disputes. If supplied, `wording` must exactly match the UTF-8 bytes of the pinned claim span.

### Review and handoff

Record a review in a separate JSON file with `kind: "section-evidence-plan-review"`, `schemaVersion: 1`, `evidencePlanSha256` (the exact overlay's digest), `reviewerId`, and `decision` (`accepted`, `pending`, or `declined`). The overlay pins the manuscript plan, which pins the claim and source files. A recorded acceptance applies only when the budgets fit, the provided locators are current, and unresolved claims and proposed figures are visible and assigned. `locatorsCurrent` describes provided locators; it does not mean that an explicitly missing result has evidence.

- Exit `0`: `recorded-review-accepted` for planning. `draftReady` is still `false`; consult `draftBlockers`.
- Exit `1`: `not-accepted`; consult `planningBlockers`.
- Exit `2`: invalid input or checker failure; no handoff emitted.

`reviewedWording` contains only explicitly supplied, supported wording with current locators and no open claim item or missing result, and only after planning acceptance. Pending and disputed claims retain their IDs, evidence slots, owning section, figures, and review dispositions, not their proposed wording. Keep bookkeeping fields such as section titles and open-item reasons free of candidate prose; this is a structured projection, not a general text redactor. A review record is a declaration, not authenticated approval or permission to use the wording as final manuscript text.

#### Route coverage gaps before drafting

Seed bindings by subsection and evidence slot from the reviewed notes; count distinct sources whose locators match current notes, not repeated citations. On reseed preserve reviewed rows and recheck their locators. A single-source exception records subsection, slot, source, decision and reason. Route available unbound coverage to mapping and absent extracted coverage to extraction. For chapter-level review give each requirement a priority and owner and name the exact conclusion that depends on an essential requirement. Unverified central table evidence blocks its conclusion; a missing decorative illustration remains visible without blocking it. A display used as evidence is not optional. See the [subsection](references.md#subsection-evidence-readiness) and [chapter](references-2.md#venue-style-evidence-readiness-and-substantive-review) cases. Neither replaces the plan's claims and source-span checks.

### Chapter revision handoff

Against an agreed chapter roster, compare exact editable text, in-scope source availability and revisions, and agreed versus permitted figure inventory per chapter. Track duplicate edit claims separately from evidence and composition. Resolve edit conflicts first, then coverage gaps and stale bindings. In the [chapter handoff exercise](references-2.md#manuscript-draft-and-handoff-checks), a changed source invalidates only the dependent bindings, not permissions for unrelated figures. A recorded claim grants no editing rights.

<a id="section-merge-and-frozen-approval"></a>

## Section merge and frozen approval

Use this optional pre-draft check to compare a frozen section plan with a proposal. It verifies an explicitly named two-subsection merge, reports evidence gaps, and tells you when the existing review no longer applies. It never rewrites a plan, retrieves a source, or grants draft clearance.

### Run the check

```text
node skills/research-manuscript-drafting/scripts/check-section-merge-and-frozen-approval.mjs BASE BASE_SHA256 PROPOSAL PROPOSAL_SHA256 REVIEW REVIEW_SHA256 [LEFT RIGHT NEW_ID]
```

Use regular files on trusted local storage. Supply independently recorded SHA-256 pins for the exact bytes of all three files; whitespace and line endings count. Each record is UTF-8 JSON (no BOM, duplicate keys, or extra fields), at most 64 KiB and 12 levels deep.

- For a current-plan check, provide the same file and pin as both `BASE` and `PROPOSAL`.
- For a general comparison, give two revisions and omit the last three arguments. This diagnoses the proposal without claiming it is a valid bounded merge.
- For a merge check, name the two adjacent H3 IDs in order and a new H3 ID. The proposal must replace the pair in place. Concatenate the old evidence needs and claims in order, retaining their exact IDs, request text, and bindings. Supply the merged focus and update the parent lead's H3 list if a lead is present. No other field may change in this check. The report lists every old subsection and need, including identity mappings for unchanged subsections. The old ID map and review do not apply to the proposal.

### Record the inputs

Both plan files have `kind: "section-merge-plan"`, `schemaVersion: 1`, and:

- `sourceIds`: zero to 64 distinct local source IDs.
- `taxonomy`: one to eight `{chapterId, label}` entries. The chapter IDs must match the skeleton in order.
- `chapters`: one to eight `{id, synthesis, lead, subsections}` entries. `synthesis` is declared text or `null`; `lead` is `{obligation, subsectionIds}` or `null`. The lead's IDs must cover the full H3 order. Use `null` to record a missing synthesis or obligation explicitly.
- Each `subsections` list has one to twelve `{id, focus, needs, claims}` entries. `needs` holds one to twelve `{id, request}` entries. `claims` holds zero to 24 `{id, kind, needIds, bindings}` entries. `kind` is `single` or `comparison`; name at least one local need (at least two for a comparison), up to twelve. A claim has up to 24 `{needId, sourceId, tier}` bindings, with no duplicate need/source pair. `tier` is `title` for metadata only or `full` for a full evidence binding as declared by the reviewer. Chapter, subsection, need, and claim IDs are unique within their own types across the plan. IDs use up to 64 ASCII letters, digits, dots, underscores, or hyphens and start alphanumeric; prose fields are nonblank single lines of up to 240 characters.

For example, one H3 declaration could be:

```json
{
  "id": "H3-2",
  "focus": "Check the count record",
  "needs": [{"id": "N2", "request": "Locate a dated count with its unit."}],
  "claims": [{
    "id": "C2", "kind": "single", "needIds": ["N2"],
    "bindings": [{"needId": "N2", "sourceId": "Count", "tier": "title"}]
  }]
}
```

The separate review has `kind: "section-merge-review"`, `schemaVersion: 1`, `planSha256` equal to `BASE_SHA256`, `reviewerId`, and `decision` (`accepted`, `pending`, or `declined`). An accepted declaration covers only the exact base bytes; it is not a signature or evidence of reviewer authority. If taxonomy, skeleton, source assignments, or any plan bytes change, keep the reviewed files and request a separate review. After that review, use the new plan and review for a current-plan check; do not replace the old review in place.

### Read the report

- **H2 card:** The report restates the declared synthesis and ordered lead obligation. It can flag an incomplete card, but does not write or judge a synthesis.
- **Title-only evidence and comparisons:** A claim is `limited` when it has bindings but at least one need lacks a full binding; it is `blocked` when it has no bindings. Keep the original H3 and claim IDs until a merge is explicitly declared. `missingEvidence` lists the exact requests needed for reconsideration. A comparison is reported as unsupported if any of its required needs lacks a full binding.
- **Chapter retrieval:** Any H3 need without a full declaration anywhere in that H3 produces `hold-for-retrieval` on its chapter. `no-declared-retrieval-gap` means only that this check found no such gap; it does not authorize decomposition.
- **Source reuse and overlap:** Reuse counts distinct claim IDs per source, including title bindings; multiple bindings of the same source in one claim count once. Equal, nonempty declared source sets within one chapter trigger an overlap warning. The suggested distinction confines each H3 to its own nonshared, exact request text. If either side has no such request the distinction is `null`. This does not measure partial similarity or establish substantive differences.

Exit `0` means current declared review with no reported card, claim, retrieval, comparison, or overlap blockers. Reuse is informational. Exit `1` emits the report with at least one blocker or no current accepted review; exit `2` rejects the input without a report. All successful reports set `draftReady: false`. Check source holdings, evidence quality, whether the lead actually synthesizes the briefs, and reviewer authority separately.

### Assemble reviewed H3s

Use this [separate downstream check](references-2.md#assemble-pinned-h3-sections-in-outline-order) after frozen-merge review, not as another operation of the merge checker. Start with a separately reviewed ordered manifest of section IDs, exact UTF-8 section pins and scoped allowed keys, plus any opt-in `includeTransition`. Supply separate `{id, text}` sections, with H3 first and exact comparison and limitation lines in the fixture. Its comparison requires two distinct allowed keys and its limitation at least one; cite supporting passages, not just a key quota. Use the [frozen citation coverage check](references.md#frozen-section-citation-coverage) to review citation scope separately.

Resolve missing, excess, duplicate and stale sections, evidence gaps, and template markers separately. A `reviewed` label clears none of them; changed bytes require a new independent review. Withhold all assembled text on any finding. Otherwise join sections in approved outline order, remove role markers, exclude the internal table and include a transition only when opted in. This works on declared fixture lines, not general Markdown, and does not validate entailment or grant authority to submit.

<a id="section-rename-conflict"></a>

## Competing section renames

Use this example when two local collaborator exports rename the same section and also edit the same formula. Keep both exports intact. A preview may carry uncontested edits while leaving disputed text at the base; it is not a resolved manuscript or a build approval.

1. Freeze the base and both exports. Keep their exact SHA-256 pins and the pin of the reviewed proposal plan separately from the paths being checked. In the [frozen edit preview](references.md#frozen-edit-preview), assign export A to `local` and export B to `collaborator`. Anchor both renames to the same section heading and both formula edits to their exact, intersecting byte spans in the base. Each export's proposals must reconstruct that export byte for byte.
2. Run `--inspect`. Record both overlap pairs in the review log. Do not choose a title by export order or assign ownership implicitly. Avery Quinn is the fictional formula reviewer; the assignment is not a decision. Leave section ownership unassigned until the collaborators agree who will decide the title.
3. Selecting both proposals in either pair blocks all preview bytes. Select only `a-labels` and `b-tray` with `--preview` to produce the candidate below at a fresh path. The title and formula remain at their base values; keep both rows open alongside the candidate. A preview without selected conflicts does not mean the source overlaps were resolved.
4. Run the existing `check-manuscript-build.mjs` preflight with the candidate's input directory and manifest. Each old log, render, and pinned review is current only against its own export. Replaying an export's full evidence set against the candidate reports `changed-input` and `stale-output`. Using the candidate manifest instead reports `stale-build-input-binding` and `stale-output`. Retain the old evidence with its own export; do not copy a receipt or rewrite its pins to make it pass. Resolve the open rows first, then check a fresh build, render, and review bound to the resolved bytes. A current build check is not release approval.

### Open review log

| Issue | Competing proposals | Status | Review owner |
| --- | --- | --- | --- |
| Section title | a-title, b-title | open | Unassigned |
| Formula | a-formula, b-formula | open | Avery Quinn |

### Frozen base

~~~~tex
\section{Tile counts}
\label{sec:tiles}
We counted the tiles by row.
\[ S = x + y \]
The samples sat in a tray.
~~~~

### Export A

~~~~tex
\section{Row totals}
\label{sec:tiles}
We counted the labeled tiles by row.
\[ S = 2x + y \]
The samples sat in a tray.
~~~~

### Export B

~~~~tex
\section{Tray inventory}
\label{sec:tiles}
We counted the tiles by row.
\[ S = x + z \]
The samples sat in a shallow tray.
~~~~

### Unresolved candidate

~~~~tex
\section{Tile counts}
\label{sec:tiles}
We counted the labeled tiles by row.
\[ S = x + y \]
The samples sat in a shallow tray.
~~~~

In a full checkout, run `node --test test/research-manuscript-drafting/section-rename-conflict.test.mjs` from the repository root. The test reads the examples as text and uses synthetic recorded build evidence. It does not run TeX, inspect a PDF, or contact a collaboration service.

<a id="source-bounded-style-review"></a>

## Source-bounded style review

Use a writing sample only for the stylistic purpose its owner authorized. In this worked example the permission covers **sentence rhythm only**, on one exact sample revision. The manuscript and its cited evidence, not the sample, determine what the edited passage may claim. Do not use the review to infer or disguise authorship or to optimize for a detector.

1. Pin the original draft, proposed revision, and sample separately by SHA-256. Record the sample's allowed use with its pin. If authorization is absent or does not cover those exact bytes and that use, edit without the sample or ask for authorization.
2. Before editing, mark the claim, hedge, interval with units, endpoints, limitation, and citation together with the clause it supports. In Methods, mark the design, factual details, and what is still planned. Record exact original and candidate quotes with zero-based, half-open UTF-8 byte ranges `[start, end)` in the corresponding revisions. An omission can be located using its surrounding candidate text. If a citation moves, locate both the old and new claim context, not just the key.
3. Compare every declared span and read the revised passage in context. Remove empty framing and replace vague evaluation with specifics already in the draft. Reject imported facts, stronger judgments without support, changed or broadened citation scope, and wording that turns a plan into a completed action. Record every issue; one rejection does not dispose of the others.
4. Use the existing copyedit verifier to check that the approved edit records reconstruct the exact candidate. A clean literal check does not establish that wording preserves meaning, that a citation supports a claim, or that the sample was authorized. Keep editorial review separate and obtain fresh review if the draft, proposal, or sample changes.

### Worked example

The synthetic route-pilot draft has two endpoints (median transit time and return rate), a one-second estimate with a 95% interval of −2 to 3 seconds, a citation limited to the pilot estimate, and a weekend-route exclusion. The sample illustrates a short opening; its statement about glass trays is not evidence about the draft. The accepted edit shortens the opening while retaining `the pilot suggests`, replaces vague evaluation with the two named endpoints, and clarifies that missing scans **will** be logged for both arms of the paired design. It retains the timing rule, the commitment to keep paired runs, and the Results limitation. An independent comma-only control checks grammar separately from the style pass.

The negative proposals locate an altered hedge, a lost unit, a changed citation key, a sample-only fact, a stronger evaluation, the unchanged key moved to a fleet-wide claim, and a change from `we will log` to `we logged`. The fixture recognizes only these declared changes; it does not claim to find paraphrased facts or arbitrary semantic drift. All records and permissions in the fixture are synthetic.

From the checkout root:

```sh
node --test test/research-manuscript-drafting/source-bounded-style-review.test.mjs
```

### Structure-only exemplar coaching

Before looking for a move, bind the exact exemplar revision to explicit permission for that rhetorical purpose. Record the label, exact source line and digest, and a no-copy note. Import only the abstract rhetorical move; draft with project evidence and project citation keys alone. Log the draft revision, sentence locator, before/after text and project evidence ID; retain a rejected transfer and why it was excluded.

In the [fictional library exercise](references.md#worked-exercise-a-fictional-library-check), transfer question → bounded observation → limitation without borrowing results, wording, certainty or citation trail. In the [move audit](references-2.md#manuscript-draft-and-handoff-checks), recognize only the declared gap sentence shape. Reject an unlabeled phrase and emit no located card for stale permission. Permission for rhetoric does not permit examination for another purpose or confer permission to copy evidence.

<a id="spanish-plan-revision"></a>

## Revisar un plan de manuscrito en español

La aprobación de la estructura fija el orden de las subsecciones y la ubicación de los elementos visuales para una revisión concreta. No convierte una afirmación sin respaldo en un resultado ni autoriza la redacción. Este ejemplo usa un inventario ficticio; no genera figuras ni texto de manuscrito.

### Conciliar el informe de ideas con la fuente

Compare las afirmaciones del informe con la versión vigente de la fuente **antes** de pedir aprobación. En este caso, el recuento de la bandeja A no cambió; la bandeja B pasó de cuatro fichas a dos. Marque `bandeja-b` como desactualizado y corrija la afirmación antes de fijar las subsecciones. Los diez lavados no constan en ninguna versión: mantenga `duracion` sin evidencia y deje el pendiente a cargo de `equipo-ensayos` hasta que haya un registro.

| Subsección | Afirmaciones | Ubicación del elemento visual |
| --- | --- | --- |
| Alcance del recuento | `bandeja-a`; `duracion` (pendiente, fuera del elemento visual) | `tabla-a`: recuento de la bandeja A |
| Recuento de la bandeja B | `bandeja-b` (corregida) | `figura-b`: esquema previsto de la bandeja B, limitado al recuento vigente |

Registre la nueva versión del plan con SHA-256 de los archivos completos y de cada tramo de bytes UTF-8 que ancla una afirmación o una fuente. Un cambio en el archivo fuente invalida el vínculo del plan anterior aunque algunos tramos sigan idénticos. Comparar esos tramos anteriores con los actuales ayuda a localizar el cambio, pero no renueva la aprobación. Si no hay fuente para un elemento visual, deje `source` en `null` y conserve su responsable; no lo trate como listo por tener una ubicación.

### Revisar y archivar

Desde la raíz del repositorio, con registros locales propios:

```sh
node skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs plan.json ideas.txt recuento.txt
node skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs plan.json ideas.txt recuento.txt revision.json
```

`revision.json` declara `kind: "manuscript-plan-review"`, `schemaVersion: 1` y una lista `decisions` con `planSha256`, `reviewerId` y `decision`. La persona revisora debe registrar `approved` para el SHA-256 de los **bytes exactos** del plan revisado. No reconvierta una aprobación anterior cambiando el hash; hasta quitar un salto de línea requiere una nueva declaración. El comprobador verifica la declaración registrada, no la identidad ni la autoridad de la persona revisora.

Si hay una aprobación exacta, los anclajes están vigentes y la revisión de estructura y ubicación no presenta incidencias, archive una copia byte por byte del plan aprobado junto con la declaración y las versiones de los insumos. Mantenga los pendientes en esa copia. En el ejemplo, solo quedan `missing-evidence` y `open-claim-item` para `duracion`: se archiva la **estructura revisada**, pero el informe sigue en `not-ready` (código de salida 1). Una figura sin fuente (`display-proposed`) impide archivar este plan como estructura revisada. El comprobador solo emite el informe: no archiva el plan ni escribe el manuscrito.

Para reproducir el caso sintético desde una copia de trabajo del repositorio, ejecute `node --test test/research-manuscript-drafting/spanish-plan-revision.test.mjs`. La prueba ejecuta el comprobador existente y no requiere compiladores, cuadernos ni servicios externos. El paso de archivo se simula en un directorio temporal con una declaración ficticia; no es una aprobación real.

<a id="stale-base-peer-preview"></a>

## Stale-base peer preview

Compare an unchanged local base, a local working snapshot derived from that base, and a supplied peer export. The checker reports conflicts and comment-only changes without producing a draft, editing the inputs, or transferring files. It does not fetch or authenticate the peer export. Use snapshots already supplied through your approved process.

### Prepare three pinned snapshots

Use generated JSON: `JSON.stringify(value, null, 2)` followed by one LF, encoded as UTF-8 without a BOM. Each file must be a regular file of at most 65,536 bytes. Use trusted local storage, including the parent directories; the checker cannot establish whether a mount or parent points elsewhere.

```json
{
  "schemaVersion": 1,
  "sections": [
    {
      "id": "total",
      "prose": "Report the adjusted tile count.",
      "formula": "total = n + 2",
      "comment": ""
    }
  ]
}
```

Keep the same 1–32 unique section IDs in the same order in all three files. Additions, deletions, and reordering require separate review. Each section has three explicit string fields; use an empty string for absent material. Put only non-publishing annotations in `comment`. Represent each section's formula content as one opaque string; the checker does not infer comments from manuscript markup or evaluate formula equivalence. IDs and the formula review owner's ID start with an ASCII letter or digit, use only ASCII letters, digits, dots, underscores, or hyphens, and are at most 64 characters long. Supply the ID of the person or role responsible for the formula review, not a person inferred from document metadata.

Retain each file's lowercase SHA-256 separately at capture time. Use those pins in the comparison; do not replace a mismatched pin with one calculated from an unexpectedly changed file. Exact bytes count, including line endings and whitespace.

### Inspect and review

From the repository checkout root, with Node.js 22 or later and retained pins in the three environment variables (Bash syntax):

```sh
node skills/research-manuscript-drafting/scripts/check-stale-base-peer-preview.mjs \
  base.json "$BASE_SHA" local.json "$LOCAL_SHA" peer.json "$PEER_SHA" methods-reviewer
```

The checker emits one JSON report on stdout, never manuscript or draft bytes. A valid report echoes the three verified pins. Exit `0` means inspected, not approved; exit `1` means open conflicts; exit `2` means invalid arguments or unverified inputs.

- `baseStatus` compares the frozen base to the peer's exact bytes. Any difference makes the base stale relative to that export, even if the only change is a comment.
- `commentOnly` lists each section and side whose comment changed without that side changing prose or formula in the same section. A comment accompanying a substantive edit on that side is not classified as comment-only.
- `sectionConflicts` blocks divergent substantive changes by both sides in the same section, even if one side touched only prose and the other only the formula. Identical substantive results do not conflict. `formulaConflicts` separately lists divergent formula edits to the same section, with the supplied owner and status `open`. The checker never selects a winner.
- `buildReceipt` is always `withheld`. Preserve the old receipt as evidence for its original bytes only. A current build needs new evidence for the reviewed revision's exact inputs; editing only the manifest cannot rebind an earlier build log and review.

Keep all three originals unchanged. After conflicts have been adjudicated, use the frozen-edit preview workflow for explicit selections against a separately pinned revision and the manuscript build preflight to verify newly recorded build evidence. The peer preview does not replace either check.

### Verify in a checkout

```sh
node --test test/research-manuscript-drafting/scripts/check-stale-base-peer-preview.test.mjs test/research-manuscript-drafting/frozen-edit-preview.test.mjs test/research-submission-packaging/scripts/check-manuscript-build.test.mjs
```

The stale-base test uses bounded synthetic records and exercises the existing build preflight with an opaque output fixture. It checks that a receipt valid for the old bytes is rejected against the peer bytes. It does not compile TeX or verify a rendered PDF.

<a id="study-narrative-and-abstract"></a>

## Replay manuscript transitions, discussion and abstracts

Use this offline replay with fictional room-sign observations. From the repository root run `node --test test/research-manuscript-drafting/study-narrative-and-abstract.test.mjs`. The replay compares supplied, declared records: it does not extract claims from arbitrary prose, validate a scientific conclusion, authenticate a revision or reviewer, or authorize finalization or submission.

### Introduction and discussion

For each introduction transition, identify the first study's result and the follow-up's actual motivation. List the rivals that the second study tested rather than assuming that a follow-up rules out whatever alternative the introduction names. If the first result does not match the rationale locator, leave the rationale link open. If the rival was not tested, remove the exclusion claim and connect the two studies using the observed result and actual question.

For each discussion result, record its locator, the comparable prior work and its stance, and the design limit. Include prespecified null results even when the primary finding is positive. Keep an unmeasured mechanism in a hypothesis field rather than a conclusion, and put an untested prediction in a follow-up field. The crosswalk is an edit proposal; verify the corresponding prose separately.

```json
{
  "transition": {
    "studies": [
      {"id":"E1","locator":"E1/Table 1/turns","observation":"Visitors took fewer wrong turns on color-labeled routes."},
      {"id":"E2","locator":"E2/Protocol/question","testedRivals":[],"motivation":{"result":"E1/Table 1/turns","question":"Does the E1 pattern also appear when routes have more junctions?"}}
    ],
    "draft":{"first":"E1","followUp":"E2","ruledOut":"prior route familiarity","sentence":"Experiment 2 rules out prior route familiarity as an explanation for Experiment 1."}
  },
  "discussion": {
    "evidence": {
      "results":[
        {"locator":"E1/Table 1/turns","role":"primary","outcome":"Fewer wrong turns on color-labeled routes.","priorWork":[{"locator":"Fictional note A/Table 2/turns","stance":"consistent"}],"designLimit":"Route assignment was observational."},
        {"locator":"E1/Table 1/completion","role":"prespecified secondary","outcome":"No clear difference in completion time; the interval included zero.","priorWork":[{"locator":"Fictional note B/Table 3/completion","stance":"conflicting","result":"Shorter completion time with labels."}],"designLimit":"Completion time was recorded in one building only."}
      ],
      "measuredMechanisms":[],
      "testedPredictions":[]
    },
    "draft": {
      "results":[{"locator":"E1/Table 1/turns","priorLocators":["Fictional note A/Table 2/turns"]}],
      "mechanism":{"id":"memory","as":"conclusion","text":"Color labels may help visitors remember route branches."},
      "prediction":{"id":"new-building","as":"result","text":"Test whether the pattern recurs in a different building."}
    }
  }
}
```

### Abstract

Use the existing extractive review for ordered headings, declared body-word limit and exact source excerpts. Extend the replay only where needed:

- For a joint title and abstract revision, keep the design and comparison explicit. For this fixture, replace the causal title and select the pinned observational excerpts together. Derive title and index terms from the same design, comparison and outcome. The checker compares the title to this declared proposal; it is not a general causality detector or keyword generator.
- When the venue workflow requires readiness, pin the exact supplied Method and Experiments text separately. Keep an unresolved component blocking even if its digest matches and all abstract result excerpts pass. If the component changes, record a new pin. The replay also compares each required Method or Experiments excerpt to an exact line in its pinned component. It does not validate the declared method or infer that a component is complete.
- Apply the citation-free rule only for the seeded venue profile. The marker check recognizes `[@key]`, `[1]`, and `\cite{key}`; it is not a citation parser. Match the localized headings and evidence text literally; the replay does not assess translation quality.
- To trim, remove optional excerpts first. Retain the primary result, uncertainty and scope. A candidate within the cap still fails if its units or qualifications do not match the held passage. Body words in the English and Spanish profiles are whitespace-separated tokens, not headings or title. If required excerpts alone exceed the cap, leave the length issue open instead of deleting evidence.

```json
{
  "source": {
    "resultLocator":"Experiments/E1/Table 1/turns",
    "passages":[
      {"locator":"Introduction/1","role":"background","required":true,"en":"We examined wayfinding on color-labeled and plain routes.","es":"Comparamos la orientación en rutas con señales de colores y sin ellas."},
      {"locator":"Method/1","role":"method","required":true,"en":"We observed visitors on existing routes without assigning signage.","es":"Observamos a visitantes en rutas existentes sin asignar la señalización."},
      {"locator":"Experiments/E1/Table 1/turns","role":"result","required":true,"en":"Color-labeled routes averaged 1.2 fewer wrong turns per visit (95% CI: 0.4 to 2.0 fewer).","es":"Las rutas con señales de colores registraron 1,2 giros equivocados menos por visita (IC del 95%: de 0,4 a 2,0 menos)."},
      {"locator":"Discussion/1","role":"limitation","required":true,"en":"The study was observational and limited to one building.","es":"El estudio fue observacional y se limitó a un solo edificio."},
      {"locator":"Conclusion/1","role":"conclusion","required":true,"en":"Color labels were associated with fewer wrong turns on the observed routes.","es":"Las señales de colores se asociaron con menos giros equivocados en las rutas observadas."},
      {"locator":"Method/appendix","role":"method","required":false,"en":"Additional route descriptions cover junction labels, hallway names, building entrances, floor numbering, and evening opening hours."}
    ]
  },
  "metadata": {
    "title":"Color-labeled routes and wrong turns: an observational comparison",
    "indexTerms":["wayfinding","color-labeled routes","wrong turns","observational comparison"],
    "rationale":"The observations compare existing routes without assigning signage; report an association, not a causal effect."
  },
  "components": {
    "Method":{"state":"complete","text":"Method revision M2\nWe observed visitors on existing routes without assigning signage.\nObservamos a visitantes en rutas existentes sin asignar la señalización.\nObservers recorded one route per visit."},
    "Experiments":{"state":"complete","text":"Experiments revision E3, E1/Table 1/turns\nColor-labeled routes averaged 1.2 fewer wrong turns per visit (95% CI: 0.4 to 2.0 fewer).\nLas rutas con señales de colores registraron 1,2 giros equivocados menos por visita (IC del 95%: de 0,4 a 2,0 menos)."}
  },
  "unresolvedMethod":{"state":"unresolved","text":"Method revision M1\nWe observed visitors on existing routes without assigning signage.\nObservamos a visitantes en rutas existentes sin asignar la señalización.\nObserver recording procedure still unspecified."},
  "initialTitle":"Color labels prevent wrong turns",
  "initialConclusion":"Color labels prevent wrong turns in buildings."
}
```

<a id="synthetic-subsection"></a>

### Paired fixture results (synthetic draft)

This subsection describes a synthetic fixture, not an inferential sample.

For the 3 synthetic pairs, the mean candidate-minus-baseline difference was 1 fixture units.

The candidate improves outcomes in the broader population.

<a id="taxonomy-section-questions"></a>

## Taxonomy to subsection brief

Before drafting, turn each retained taxonomy leaf into reader questions, evidence requirements, and pass conditions. Keep an unsupported subsection visible rather than treating a fitting word budget, a placed display, or a recorded approval as a substitute for evidence.

### Synthetic example: tile sorting

| Subsection and focus | Reader questions | Required evidence | Pass condition |
| --- | --- | --- | --- |
| Methods: tile sorting | How was tile sorting performed? What inputs and decision rules were used? | Dated procedure covering the inputs and sorting and tie rules. | A reader can reconstruct the procedure and its boundaries, and every claim has current evidence and no open dispute. |
| Synthesis: coverage across tile sets | What do the records show about coverage across tile sets? Where does the evidence stop or disagree? | Pinned comparisons identifying the observed sets, coverage limits, and any counterexamples. | The conclusion stays within the observed cases and acknowledges disagreements or missing coverage. Every claim has current evidence and no open dispute. |

The Methods procedure table is placed in Methods and has a pinned source for the sorting and tie claims. The coverage table is placed in Synthesis for the disputed “every set” claim but has no source. The Synthesis editor owns both the unresolved claim and the unfulfilled table; the Synthesis subsection has no supporting source. Do not fill either gap by inference.

Remove the tag appendix in a declared scope reduction and retain the reviewed Methods and Synthesis sections with their order, allocations, claims, and pins unchanged. A recorded approval of the base plan does not carry over. Even a fresh plan approval does not remove the evidence and display blockers; the revised allocation is 220 of 250 words.

#### Roster gated support and dissent

Use the [classification replay](references-2.md#manuscript-draft-and-handoff-checks) to check the supplied placements against the supplied category roster. Exclude a misplaced record from the subsection evidence pack without silently reassigning it. Give dissent its own locator and block only sections that lack a correctly placed supporting record. Roster agreement does not appraise the record, assign new work or prove actual approval.

### Run the check

```sh
node skills/research-manuscript-drafting/scripts/check-taxonomy-section-questions.mjs TAXONOMY BASE_PLAN REVISED_PLAN CLAIMS SOURCES [REVIEW]
```

`BASE_PLAN`, `REVISED_PLAN`, and optional `REVIEW` follow the [manuscript plan checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs). Both plans pin the same local `CLAIMS` and `SOURCES` files and use exact byte spans. Supply a UTF-8 JSON `TAXONOMY` record (up to 16 KiB) with these fields:

- `kind`: `taxonomy-section-questions`; `schemaVersion`: `1`.
- `revision`: `basePlanSha256`, `revisedPlanSha256`, `reason`, `removedSectionIds`, and `reviewedSectionIds`. Use SHA-256 of the exact plan bytes. The revised section sequence must be the base sequence minus only the declared removals. The checker compares each declared reviewed section's complete plan record.
- `sections`: ordered leaves, each with `sectionId`, `category` (`methods` or `synthesis`), and a plain-text `focus`. Supply one leaf per revised section.
- `displayDecisions`: ordered placements, each with `displayId` and `claimIds` belonging to the display's section. The plan provides the section, owner, and exact source pin, or `null` for an unfulfilled display.

Exit `0` means no checked blockers; `1` gives a JSON handoff with blockers and owners; `2` rejects invalid records or mismatched revision pins. The handoff reports the taxonomy digest separately. A plan approval applies only to the plan bytes. The checker verifies pins and structural coverage; a reviewer must still judge whether the text actually supports the assertions and meets the stated pass conditions.

<a id="tex-quarto-edit-preview"></a>

## TeX prose into a Quarto draft

This synthetic example uses two representations of one frozen revision, a TeX prose revision, and a Quarto working draft. The test declares paragraph correspondences explicitly. It does not infer that TeX commands or layout have Quarto equivalents.

- **Recording:** carry the selected TeX edit into the Quarto prose, using the declared wording for `\emph{...}` and Markdown emphasis.
- **Coverage:** both revisions changed the same paragraph. Report the overlap and leave the TeX wording out of the preview. The Quarto wording is retained explicitly, not chosen by an automatic merge.
- **Print layout:** the TeX-only paragraph has no declared Quarto destination. Report it as unmatched; do not insert it.
- **Live chunk:** keep the edited Quarto fence, options, and body byte-for-byte. No TeX or Quarto is rendered or executed. The preview is separate from all inputs and nothing is synchronized.

### Frozen TeX

~~~~tex
\begin{document}

We recorded the tiles in \emph{tray order}.

The inventory covers the east shelf.

The print layout includes a spacer page.

\end{document}
~~~~

### Edited TeX

~~~~tex
\begin{document}

We recorded the tiles in \emph{label order}.

The inventory covers the east and north shelves.

The print layout omits the spacer page.

\end{document}
~~~~

### Frozen Quarto

~~~~qmd
## Tile inventory

We recorded the tiles in *tray order*.

```{r}
#| label: tile-counts
#| echo: false
c(2L, 4L)
```

The inventory covers the east shelf.

End of inventory.
~~~~

### Working Quarto

~~~~qmd
## Tile inventory

We recorded the tiles in *tray order*.

```{r}
#| label: tile-counts
#| echo: true
c(2L, 4L, 7L)
```

The inventory covers the west shelf.

End of inventory.
~~~~

<a id="translation-fidelity"></a>

## Synthetic translation fidelity check

A fictional draft says “The mean changed by 0.2 seconds; the interval includes zero. The design cannot rule out a staffing change.” The working translation keeps the value but turns the result into “a proven improvement” and drops the staffing caveat. It also changes one citation key.

Find the omission by comparing the frozen source with the target paragraph. Find the strengthened claim by checking the target back against the source evidence. Preserve the units and citation key exactly; flag any glossary ambiguity for the author. Keep the segment open until a bilingual reviewer checks the revised paragraph against the same source and glossary revisions.

This is a review example, not a translation engine or a tested accuracy result.

### Pinned text fidelity examples

Pin source and derivative bytes independently. Compare named protected tokens and exact anchored passages; report both locators and return to the authoritative original. Use page-text anchors, not assumed equal page numbers. These are modeled excerpts, not actual PDFs or a layout observation.

- In the [offline manuscript fixture](references-2.md#offline-manuscript-checks), the first JSON block distinguishes a prose-only TeX replacement from changed label, citation and math sign. Its separate page-text example follows the stable paragraph and locates the figure reference before and after reflow. The second block records mapped pages and a strengthened claim, plus separate proof and fictional eligibility checks. Their phrase checks require a unique literal match on both sides; route unknown or ambiguous wording and the unresolved bracketed term to a human. No accepted translation follows.
- In the [excerpt handoff](references-2.md#manuscript-draft-and-handoff-checks), follow the passage across shifted pages and compare the certainty phrase, math sign and citation key independently. A [native PDF replay](references-2.md#expected-assertions) is a separate observer, not established by these text records. Actual visual layout and bilingual meaning review remain open.

<a id="two-audience-result-handoff"></a>

## Two-audience result handoff

This first-party synthetic example is a local manuscript-drafting exercise, not a report of a real study. Pin the held result and the two original drafts separately. Allow wording and emphasis to change by audience, but carry the comparison, value, and qualification together. A draft can match the held result and still be on hold.

Keep the proposed parent-facing angle in the decision record, not in either draft. Ask the toy editorial reviewer for a decision on the angle; keep the parent draft out of release while that decision is pending. The toy audience labels are not people, addresses, or delivery targets. No requests or drafts were sent. Neither rendering nor passing a check approves an angle or authorizes release.

### Held source and decision

```json
{
  "id": "toy-token-delay:r1",
  "origin": "first-party-synthetic",
  "status": "held",
  "delaysSeconds": {
    "fixed": [11, 13, 12],
    "batched": [10, 11, 9]
  },
  "qualification": "This describes three toy runs only; it is uncertain whether the difference would recur.",
  "angle": {
    "audience": "toy-parent-group",
    "proposal": "Lead with what batching would mean for school pickup.",
    "decision": "pending",
    "requestedReviewer": "toy-editorial-reviewer",
    "reason": "The toy result does not establish any effect on school pickup."
  },
  "release": "withheld",
  "delivery": "not-sent"
}
```

### Original: researchers

```markdown
## Researcher draft (toy researcher group)

Mean delay was 2 s lower with batching than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Check the paired inputs before considering a larger evaluation.
```

### Original: parents

```markdown
## Parent draft (toy parent group)

With batching, the wait was 2 seconds shorter on average than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Treat the comparison as an example, not a reason to change a schedule.
```

### Consolidated review copy

```markdown
# Held local review copy

Result reference: toy-token-delay:r1.

## Researcher draft (toy researcher group)

Mean delay was 2 s lower with batching than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Check the paired inputs before considering a larger evaluation.

## Parent draft (toy parent group)

With batching, the wait was 2 seconds shorter on average than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Treat the comparison as an example, not a reason to change a schedule.

## Decision and delivery

Decision requested from toy editorial reviewer: parent-facing angle pending. Parent draft withheld. No delivery attempted.
```

Check each original on its own. In the consolidated copy, check both complete draft sections, in order, and the pending decision separately. Do not count the repeated result as new evidence or take the presence of a decision note as approval. Return a changed result, missing qualification, causal headline, unapproved quote, or included pending angle for review; do not rewrite the held source.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Review an author’s editorial profile](references.md#editorial-preference-replay)
- [Evidence-linked abstract review](references.md#evidence-linked-abstract-replay)
- [Adapt one held result for outreach](references.md#held-result-outreach-formats)
- [Abstract coaching and exact-candidate build checks](references.md#abstract-coaching-and-build-diagnostics)
- [Plan a section argument and reverse-outline the draft](#section-argument-and-reverse-outline)
- [Review a section without rewriting it](references-2.md#multilingual-section-review-and-bridge)
- [Check three manuscript handoffs against frozen evidence](references.md#frozen-manuscript-handoffs)
- [Rehearse revision-bound manuscript handoffs](references-2.md#revision-bound-manuscript-preflight)
- [Check held manuscript derivatives and Methods provenance](references.md#derivative-and-methods-provenance)
- [Replay manuscript transitions, discussion and abstracts](#study-narrative-and-abstract)
- [Offline manuscript checks](references-2.md#offline-manuscript-text-and-page-checks)
- [Local manuscript handoff checks](references.md#editorial-and-results-readiness)
- [Evidence handoffs for manuscript drafts](references-2.md#manuscript-evidence-handoffs)
- [Drafting preflight and outreach handoff](references.md#draft-preflight-and-outreach)
- [Review manuscript revision handoffs](references-2.md#manuscript-revision-evidence)
- [Review contribution, Methods and outline changes](references.md#contribution-methods-and-outline-review)
- [Manuscript draft and handoff checks](references-2.md#manuscript-revision-handoffs)
- [Native draft PDF checks](references-2.md#native-draft-pdf-evidence)

### Manuscript handoff methods

- [Abstract slot, title and package reviews](references.md#annotated-slot-review) and [held derivative fidelity](references.md#held-derivative-review)
- [Synchronized review scaffold](references-2.md#synchronized-review-scaffold) and [section argument review](#bounded-contribution-review)
- [Comparative Results](references.md#comparative-results-handoff), [Methods reconciliation](references-2.md#methods-plan-and-run-reconciliation) and [reporting crosswalk](references-2.md#reporting-crosswalk)
- [Venue order preview](references.md#versioned-venue-order-preview) and [static preflight](references-2.md#static-preflight-only)
- [Structure-only coaching](#structure-only-exemplar-coaching) and [pinned translation text](#pinned-text-fidelity-examples)

### Edition excerpt provenance

Use the [non-IMRaD edition paragraph](references-2.md#preserve-provenance-and-separate-it-from-interpretation) as the fixed example. Keep each edition, translator, page, line and revision locator separate. Recheck the quotation against each exact pinned excerpt; do not treat one page as a correction of another. Welcome and hesitation are interpretations, not source text. Leave an unconfirmed match open; no independent corpus lookup was done.

### Offline metrics and seeded tutorial

- **Narrow counting.** Use the metrics prose and key in the first section and first JSON block of the [offline manuscript fixture](references-2.md#offline-manuscript-checks). The fixture counts ASCII alphanumeric words with allowed internal apostrophes and punctuation-run sentence boundaries; it includes a final unterminated word-bearing segment. Keep the empty receipt distinct. Words per sentence is just the seeded proxy, not a readability grade, multilingual counter or authorship measure.
- **Seeded tutorial.** In that same first block, use the separate worked and exercise keys. Recompute rows from the supplied toy table and check both answers and the generated Markdown order and caveat. No live dataset or reuse rights were observed.

### Checkout replays

From the checkout root, run `node --test test/research-manuscript-drafting/editorial-and-results-readiness.test.mjs test/research-manuscript-drafting/scripts/check-editorial-preference-replay.test.mjs test/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.test.mjs test/research-manuscript-drafting/assets/two-audience-result-handoff.test.mjs`. Keep the optional two-audience rendering variables unset for the offline run. Fixture inputs and entry points remain where the local tests read them. The checks record findings and handoffs, not edits, render observations or release decisions.
