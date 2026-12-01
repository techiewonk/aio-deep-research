# research-manuscript-drafting references

Worked examples and method guides for the research-manuscript-drafting skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="located-copyedit-review"></a>

## Located copyedit review

Use this workflow to review a frozen draft for clarity without silently changing its claims. Keep the original file, a separate candidate, and a worklist. For each suggestion, record a unique ID, the exact source literal (`before`), a zero-based UTF-8 byte range (`start` inclusive, `end` exclusive), the proposed replacement (`after`), and a separate `decision` (`approved`, `declined`, or `pending`). Record why you declined or deferred a suggestion; keep those rows in the worklist.

Use the version 1 `scoped-copyedit-worklist` envelope with `schemaVersion: 1`, `sourceSha256`, `candidateSha256`, and `edits`. From the installed skill directory, run:

```sh
node scripts/verify-copyedit.mjs SOURCE CANDIDATE WORKLIST
```

The checker is read-only. It checks that each location matches the frozen source, that only approved edits reconstruct the candidate, and that selected math, number, and citation tokens are intact. For each reviewer-selected literal that must remain unchanged (such as a hedge, unit, or scope restriction), add its `{start, end, before}` as `protectedSpan`. Use one worklist per protected span with the same source, candidate, and edits. Run all the checks and stop if any fail; a matching literal elsewhere does not protect the selected occurrence. A replacement that overlaps a protected span must be narrowed, even if the replacement repeats the literal. Do not substitute a byte check for reviewing the scope of a claim or the evidence attached to it.

### Worked cases

- **Word budget:** Count whitespace-separated tokens in the same passage before and after, including a citation key as one token. The synthetic checkout fixture reports **220 before, 180 after, target 180**. It removes redundant text without touching the control-group exception or its accompanying `[@local:pilot]` marker. If safe cuts cannot meet the budget, report the target and actual counts, the located exception and citation, and why further cuts would change the meaning. Leave the protected wording intact.
- **Agreement and notation:** Approve `is` → `are` in “The values is bounded by $x_i$ [@local:proof].” Decline `$x_i$` → `$x_j$` as a distinct suggestion. The candidate keeps the notation and citation; approving the math change instead fails token verification.
- **Sentence split:** Split after the citation in “The median was 4 ms lower than the baseline in the sampled sites [@local:log], and the sample had gaps, and those gaps were logged.” Keep the comparison, `4 ms`, scope restriction, and citation together. Decline deletion of the restriction; run a protected-span check on that exact occurrence.
- **Common gate:** Changing `was` to `were` passes in the synthetic source “Résumé: The counts was higher. The difference may reach 4 ms [@local:log].” Separately test `may` → `will` at bytes `[48, 51)`, deletion of ` ms` at `[59, 62)`, and `[@local:log]` → `[@local:other]` at `[63, 75)`. Each must flag its exact source range. Reviewers select these spans; the checker does not discover hedges or units.

#### Literal concision and scoped prefix examples

For a [venue concision request](#review-a-venues-concision-request), align source and candidate lines under exact revision pins. Removing only the declared filler prefix passes the literal check; changing `associated with` to `caused` and dropping the exact subgroup clause are separate located findings. Other changed lines remain unclassified. A separate meaning and scope review is required.

The [offline manuscript fixture](#offline-manuscript-checks) keeps its scoped-copyedit input in the second JSON block. Its one anchored prefix deletion leaves the claim and unrelated Methods and Notes bytes unchanged. This is a proposal, not evidence of human approval.

### Review-only example

Freeze the source below (UTF-8, LF line endings, with a final LF). The following diagnostics are reviewer-supplied and attached to that exact revision, not judgments about who wrote the text.

```text
Résumé
The first second check, which was the check after the reset, came before it.
They recorded the count after it changed.
The log was short. The note was short. The table was short.
```

```json
[
  {"id":"event-order","severity":"high","start":9,"end":85,"before":"The first second check, which was the check after the reset, came before it.","reason":"Conflicting timing makes the order of the checks unclear."},
  {"id":"unclear-referent","severity":"high","start":86,"end":127,"before":"They recorded the count after it changed.","reason":"The reader cannot tell what changed."},
  {"id":"repeated-cadence","severity":"low","start":128,"end":187,"before":"The log was short. The note was short. The table was short.","reason":"Three consecutive sentences repeat the same cadence."}
]
```

Keep these diagnostics separate from any rewrite. To verify their locations in review-only mode, put them in `edits` with `after` equal to `before` and `decision` set to `pending`, and use an exact copy of the source as the candidate. The expected result is `not-ready` with `author-decisions-pending` only. A mismatched span or a changed candidate is an additional failure, not a suggestion to apply the rewrite. The verifier checks the spans and unchanged candidate, not the severity, reason, or completeness of the review.

From the repository checkout, run `node --test test/research-manuscript-drafting/located-copyedit-review.test.mjs` to verify these synthetic cases. The fixture does not evaluate live prose, infer authorship, or certify citation support.

<a id="manuscript-evidence-handoffs"></a>

## Evidence handoffs for manuscript drafts

Use these handoffs after the [manuscript plan](SKILL.md#check-an-evidence-linked-plan-before-drafting) and before substantive review. The companion module takes reviewer-prepared records for local consistency checking; it neither interprets manuscript prose nor verifies evidence, authorization, compliance, or builds. Use frozen local manuscript and evidence revisions and keep their exact locators with the handoff. The examples below refer only to fictional records.

From the source checkout, run `node --test test/research-manuscript-drafting/manuscript-evidence-handoffs.test.mjs` for the shared fixture. Import the named functions from `skills/research-manuscript-drafting/scripts/check-manuscript-evidence-handoffs.mjs` for the structured checks. Empty findings mean the supplied fields reconciled, not that the manuscript is ready.

### Results table and narrative

1. Start with the prespecified comparison. In the table, keep the primary, sensitivity, ablation, and generalization rows separately identified. Record each row's comparison baseline, value, metric, analysis role, domain, lineage, and exact local locator. Do not substitute an original measurement for a reproduced result; keep both rows and state which is which.
2. For each narrative contrast, record the result row, locator, role, domain, and delta. `comparativeHandoff` reconciles these with the ledger and table. The example uses integer counts: absolute change is `observed − baseline` in the original units; relative change divides that difference by a nonzero baseline and is represented as a fraction, not percentage points. Use the existing ledger for uncertainty and any other reporting units; this check does not convert them.
3. Give a reason for each table-only row. Keep redundant detail available for lookup without making the reader parse the full table again. Keep any adverse primary result in the lead. Keep a favorable sensitivity check explicitly subordinate.
4. Classify assertions by meaning before checking them. A planned count is not a measured result. A measured assertion in a proposal without a linked ledger item stays unsupported at its locator. Inventory declared display references and report absent destinations separately. A matched result ID or display label is not a test of claim support or of a rendered reference.

**Worked draft.** Table 1 contains ten rows. Start with: “In the prespecified small-board comparison, eight tiles fit versus ten on the reference board, a decrease of two tiles” (`toy-ledger#first`). Continue: “The original and repeated frame-removal checks differed from their reference by three and four fewer tiles, respectively” (`toy-ledger#omit-frame`, `toy-ledger#repeat-frame`). “On the separate wide-board test, fourteen tiles fit versus fifteen on its own reference board” (`toy-ledger#wide-board`). These observations describe only the named boards. Keep the five repeated descriptive rows and the alternate sensitivity row in Table 1: the former add lookup detail and the latter does not answer the primary question. A missing wide-board baseline blocks that contrast; it cannot be borrowed from the small-board rows.

### Venue style, evidence readiness, and substantive review

- **Venue style.** Begin with the existing [editorial permission and uncertainty gate](references.md#editorial-profile-uncertainty-gate). Feed only its permission-filtered `proposedRules` to `venueProfile`; pair each with its exact excerpt locator and digest. Retain conflicting candidates. The versioned profile belongs to one venue and guidance revision. For the narrow `previewVenueOrder` operation, record acceptance of one candidate against the exact profile and draft digests. Here, `digest` hashes the UTF-8 JSON serialization, not a file on disk. Candidate rules specify an order of existing paragraph IDs (for example, `finding > setting > limit`). Only that order may change in the preview. Keep the original, compare the paragraph payloads exactly, and ask a reviewer to check that the new context does not strengthen a claim or detach a qualification. A venue or guidance change makes the profile stale; a change to draft or profile invalidates the recorded selection. The local record does not authenticate the person making a decision.
- **Chapter readiness.** Extend [section evidence readiness](references-3.md#section-evidence-readiness) with a priority and owner for each requirement. Name the exact conclusion dependent on each essential item. `chapterReadiness` returns unresolved items for the report notes: an unverified central table blocks its named conclusion; a missing optional illustration stays visible with no conclusion blocker. Do not classify an illustration used as evidence as optional.
- **Reverse outline.** Read the frozen draft in order and enter each paragraph's ID, locator, role, and citations. For each introduction promise, cite the exact opening text and review the later answer at its own locator. A topic match or partial answer does not close a promise. `reviewParagraphSequence` retains the supplied order, unresolved promise locators, and a separate unused-key list. It does not compile the draft or create a build receipt. If a build record exists, retain it as a separate artifact pinned to the same draft. A clean build is not substantive review.

### Discussion and conclusion

In `discussionHandoff`, link the opening question to the numbered results, including the null primary and the positive secondary result if both are present. Preserve the roles, sample, quantities, units and result locators; do not promote a secondary result or move from the observed sample to a wider population. Say how a difference in design limits comparison with prior work. For each relevant limitation, write what inference it weakens. For example, lack of follow-up weakens an inference about persistence; it is not itself evidence of no persistent effect. Record a concrete proposed replication as `future-work`, not as a completed mitigation. Apply the same handoff in translation and have a reviewer assess meaning against the frozen result and draft. The checker compares declared fields, not the substantive adequacy of a limitation or the wording of a conclusion.

### Reporting crosswalk

Choose a route based on manuscript design, not just a field that happens to be populated. `reportingCrosswalk` keeps case-release and indirect-identifier questions under the case route and analysis population and denominator reconciliation under the trial route. Check written release and possible indirect identifiers through the appropriate independent review; don't infer either from a local record. For a trial with 50 randomized and 47 analyzed, the analysis denominator of 50 conflicts with the analyzed flow count. If the analysis population or denominator is missing, say exactly which one. This is a minimal check on fictional aggregate fields; it makes no compliance or sign-off decision.

### Narrow Markdown normalization preview

With `normalizationPreview`, supply UTF-8 Markdown and one-based line numbers of manually identified prose gaps. It removes only spaces and tabs from selected whitespace-only lines, preserves line endings and all other text, and records changed lines. It rejects selections inside recognized leading `---` front matter, top-level backtick and tilde fences, and standalone `$$` blocks. This is not a full Markdown parser. Do not select gaps in indented, nested, or other unrecognized structures. Citekeys, inline math, deliberate hard breaks, and untouched blocks remain byte-identical in the fixture. Apply the same selections again to check idempotence. Unsupported formats, including Word tracked-changes input, are returned unchanged; no converter is launched. Review the preview separately before applying any edit.

### Theory-only blueprint

Stage a local versioned venue template or requirements descriptor first. Reuse the existing manuscript plan for the section order and word allocations. In `theoryBlueprint`, pass that plan summary, the staged venue cap, and a theory overlay with each section's predecessors, evidence mode, notation uses, and empty measured-result list. Keep each definition before its dependent use and retain a canonical token across sections. Distinguish theoretical implications from observed performance. In the fixture, definition, derivation and implication allocate 150, 270 and 180 words under a 600-word cap. A different venue cap or template requires restaging and review; passing the overlay neither grants plan approval nor measures page count.

<a id="manuscript-module-evidence"></a>

## Reconcile planned modules with code evidence

Two code definitions support a bounded methods description; they do not establish that the notebook ran. This synthetic handoff records where two displays belong and leaves one module explicitly **unimplemented**. The plan is **not ready for drafting**.

| Idea module / claim ID | Section | What the notebook establishes |
| --- | --- | --- |
| `normalize` | Methods | Code cell `normalize` defines whitespace trimming for toy tokens. No run is claimed. |
| `tally` | Results | Code cell `tally` defines counting by length. No count or measured result is claimed. |
| `export` | Results (withheld) | Unimplemented in this snapshot. No code evidence, empty `evidence` array. `export-owner` must supply the implementation and evidence for export, or ask the plan reviewer to remove the claim. |

### Keep layout decisions separate from source format

The fixture reviewer declares approval of the exact plan revision: Methods followed by Results, with the following two placements. This is a synthetic layout decision, not approval to draft or proof that either display exists.

| Display ID | Declared placement | Evidence and proposed presentation | Owner |
| --- | --- | --- | --- |
| `figure-normalize` | Figure 1, Methods | Cell `normalize`: a flow schematic directly labeled “raw tokens → trim whitespace → normalized tokens.” Caption it as intended behavior, not an observed result. | `methods-owner` |
| `table-tally` | Table 1, Results | Cell `tally`: a table with `Input` and `Count definition` columns, describing normalized tokens and their list length. Do not insert observed values. | `results-owner` |

The evidence artifact is a Jupyter notebook (`.ipynb`, UTF-8 JSON). A figure or table placement is not a choice of source format, and the notebook format is not a choice of manuscript format (Markdown or LaTeX). No chart, notebook output, or manuscript is rendered here.

### Exact synthetic inputs

The fenced bodies are the two snapshot files: UTF-8, LF line endings, exactly one LF after the last content line, no BOM. The fence lines are not part of either file.

#### Idea report (`idea.txt`)

```text
Toy tokens — planned modules
Normalize trims whitespace from toy tokens.
Tally counts the normalized tokens.
Export writes the tally to a file.
```

#### Code snapshot (`modules.ipynb`)

```json
{
  "nbformat": 4,
  "nbformat_minor": 5,
  "metadata": {},
  "cells": [
    {"id":"normalize","cell_type":"code","metadata":{},"execution_count":null,"outputs":[],"source":"def normalize(tokens):\n    return [token.strip() for token in tokens]"},
    {"id":"tally","cell_type":"code","metadata":{},"execution_count":null,"outputs":[],"source":"def tally(normalized):\n    return len(normalized)"}
  ]
}
```

### Replay the handoff

In a checkout, run:

```sh
node --test test/research-manuscript-drafting/manuscript-module-evidence.test.mjs
```

The replay checks the saved SHA-256 pins for the idea report, notebook and plan before invoking the [manuscript plan checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs) with a separate review record. It anchors each full idea sentence and each present cell’s serialized `source` value by zero-based, end-exclusive UTF-8 byte offsets. The export row has no evidence span and no display. The checker should return exit `1` (`not-ready`) with `missing-evidence` and `open-claim-item` for `export`, while preserving the matching approval and the two placements. A notebook byte change and a placement edit invalidate different pins; neither is fixed by copying an old approval onto a new plan.

For another local case, reconcile each declared module by inspection, use only the observed code as evidence, and archive the reviewed bytes and their pins separately from the working copies. Give the reviewer the exact plan file, with both display decisions and the owned gap, before recording a fresh declaration. The checker reads bytes without executing code or authenticating the reviewer. It does not discover missing modules, decide whether code supports a claim, or confer release approval.

### Visible notebook provenance

Use the [tagged notebook fixture](references.md#reconcile-the-design-protocol-and-run) at its original location. The handoff exposes three dated entries; put only those visible locators in the reproducibility appendix and use the recorded entry dates rather than manuscript edit dates. Record that an inaccessible restricted attachment was not used. Do not infer or retrieve its contents or rely on it to complete the draft. This visibility check does not execute or inspect an unavailable notebook.

### Code-line Methods crosswalk

For the [two-module crosswalk](references.md#prepare-a-two-module-methods-crosswalk), retain the ordered IDs, localized prose, exact code symbols, distinct bottlenecks and questions, and rationale with `untested` or `not-stated` status. Each anchor includes revision, file, whole-file digest, one-based line and exact excerpt. Compare a claimed implementation difference at its declared line, not by searching other lines. Hand off interface mismatches with the chapter revision and both code locators. Keep literal `from`/`to` IDs and matching `output`/`input` strings separate from the objective: each distinct identifier in the fixture's simple ASCII expression, including the left-hand symbol, needs a definition. A missing definition blocks that objective independently. This is not execution, type checking, evaluation of the expression, proof of rationale or performance evidence.

<a id="manuscript-page-plan"></a>

## Six-page manuscript plan

Check an abstract-to-appendix allocation before drafting. The page plan records **planned space**, not the length of a built manuscript. No files are rendered, compiled, or modified.

### Prepare the records

First prepare the evidence-linked `manuscript-plan` JSON, the claim snapshot, and the evidence snapshot used by `check-manuscript-plan.mjs`. Give both figures a section, an owner, and an exact source span. For an unsupported scaling claim, leave `evidence` empty and record the missing experiment or analysis and its owner in the claim's `open` item. A planned experiment is not a result.

Create a UTF-8 JSON page plan with four fields:

- `kind`: `manuscript-page-plan`
- `schemaVersion`: `1`
- `manuscriptPlanSha256`: the independently recorded lowercase SHA-256 of the exact manuscript plan file. That file, in turn, pins the claim and evidence snapshots.
- `sections`: 2–24 ordered `{ "sectionId": "…", "quarterPages": 1 }` records. Use unique IDs. Begin with `abstract` and end with `appendix`. Reserve space for any claim-free sections here, and include every section from the evidence-linked plan in its original order. Each allocation is a positive whole number of quarter-pages; all must sum to 24. Include the figures' space in their respective section allocations.

For example, a synthetic six-page outline could use:

| Section ID | Quarter-pages | Notes |
| --- | ---: | --- |
| `abstract` | 1 | Summary |
| `introduction` | 3 | Scope |
| `methods` | 4 | Figure 1: setup |
| `results` | 8 | Figure 2: bounded observations |
| `discussion` | 4 | Scaling claim withheld; `analysis-owner` still needs to run the scaling experiment |
| `references` | 2 | References |
| `appendix` | 2 | Supplementary detail |

Inspect the plan and its findings before recording a decision. Keep the declaration in a **separate** UTF-8 JSON file with `kind` set to `manuscript-page-plan-review`, `schemaVersion` set to `1`, and fields `pagePlanSha256`, `reviewerId`, and `decision`. Use the independently retained SHA-256 of the exact reviewed page-plan bytes, the declaring reviewer's ID, and `approved`, `pending`, or `declined`. Do not refresh a stale pin to bypass review. Changes to the allocation bytes, including whitespace, need a new declaration; changes to the manuscript plan also need a new page-plan pin. A declaration is not authenticated and cannot clear evidence findings.

#### Separate figure and prose allotments

In the [venue overlay example](references.md#evidence-and-manuscript-preflight), track prose and figure quarter-pages separately before adding them (up to eight figure quarter-pages within 24 total). Reconcile the sum with the section allocations above without counting figure space twice. Check each section against its own allotment even when the total fits. Map each planned figure to an adjudicated claim and exact supporting locator; preserve unresolved figures as owned blockers, not drafts or silently omitted rows. This is planned space with no rendered observation. The overlay does not add fields to the page-plan schema above.

### Run the check

```sh
node skills/research-manuscript-drafting/scripts/check-manuscript-page-plan.mjs page-plan.json manuscript-plan.json claims.txt evidence.txt
node skills/research-manuscript-drafting/scripts/check-manuscript-page-plan.mjs page-plan.json manuscript-plan.json claims.txt evidence.txt page-review.json
```

Use trusted local paths. Each page-plan or page-review record is limited to 32 KiB; the underlying checker limits its inputs to 256 KiB each. Extra fields and duplicate JSON keys are rejected. Exit `0` means the declared plan-review gate passed, `1` returns a JSON report with blockers, and `2` indicates an invalid input or checker error. The report separates `plannedPages` from `renderedPages` (always `null` here). For actual page count and placement, measure the final venue-formatted render separately; this check is not a submission or release decision.

<a id="manuscript-revision-evidence"></a>

## Review manuscript revision handoffs

From the checkout root, run `node --test test/research-manuscript-drafting/scripts/check-manuscript-revision-evidence.test.mjs`. These are fictional, in-memory records. The test uses annotated text, not an independent search, human review, compiler run, rendered visual inspection, or scientific validation. Those observations remain open. A matching SHA-256 binds exact supplied bytes, not the truth or authority of a record.

### Preserve provenance and separate it from interpretation

In a non-IMRaD discussion, keep the quoted line separate from what it might mean. For “The lantern waited by the door,” preserve **Workshop edition / Translator A / p. 14** and **Pocket edition / Translator B / p. 39** as separate pinpoint citations; neither page is a correction of the other. The text can be read as welcome; the pause can also be read as hesitation. Label both as interpretations. Compare the quote against each pinned edition excerpt at its own line, and keep an unconfirmed match open.

For a writing-pattern audit, count distinct permitted survey snapshots, not mentions. Record the exact source digest, section and line for each declared occurrence. In the replay, two of three samples place scope before cataloging; a comparison table appears in one. “Consider stating scope first” is template advice, not a fourth observation or a prescription inferred from three samples. Do not examine a withheld sample or treat the replay's permission flag as proof of rights.

### Separate archive closure, build records and argument review

Start at the declared archive entry point and traverse reachable input/include directives in the archive inventory. The supported fixture form is a single literal `\input`, `\include` or `\includegraphics` with an explicit relative path and extension on its own line, optionally followed by a comment. Paths are relative to the containing member in this fixture, not a claim about TeX working-directory rules. Report the exact reference and member line for missing members, root escapes and cycles. Never resolve against the author's working tree. `declared-references-resolved` is limited to these literal directives; check other syntax and runtime dependencies separately. A clean build has not been run.

For located diagnostics, pin the ordered `[file, sha256]` pairs of the held source graph, a normalized log snapshot, and the output bytes when a successful attempt records an output digest. In the fixture the unresolved label is a warning and malformed math an error; both retain the source-member digest and line. A repaired revision's log and output digest must match that revision. A stale log, a mismatched output or any unresolved diagnostic keeps it not ready. `held-records-current` is not a build or release decision. For the existing failed-attempt/stale-PDF preflight replay, run `node --test test/research-submission-packaging/scripts/check-manuscript-build.test.mjs`; in that report the stale file's observed digest is distinct from the failed attempt's absent recorded output digest.

Reverse-outline in the supplied section order using the exact claim and result locators. Identify which result plays which role in each claim and return unrelated or orphan results to the draft owner. An existing PDF clears neither an orphan result nor a duplicate label. Report duplicate literal labels separately as static assembly findings; the checker is not a general TeX parser. Keep a material null ablation visible and give it a limiting role. State the supported population in the headline and conclusion; do not broaden the claim to trays not studied. The checker compares annotated topics and scopes, not natural-language entailment.

### Align the Introduction, Abstract and Related Work

Use `node --test test/research-manuscript-drafting/scripts/check-frozen-manuscript-handoffs.test.mjs` for the existing universal-gap and planned-as-proven replay. The shared fixture adds a Spanish Introduction with a stale Abstract novelty statement, a contribution without a mapped experiment and two unsupported sentences. Propose one distinct, unrun search per sentence and block finalization rather than inserting citations. Preserve each related-work reference's method category, assertion role and locator; a close wide-tray counterexample rules out “first ever,” but a replication rationale for narrow trays is consistent with the held records. Keep the candidate rationale separate from approval. Return an unresolved term and any scope disagreement to the author. Neither section order nor a localized wording change can clear a finding.

### Prepare a public summary without overstating the result

Map each audience question to a specific held result or mark it open. In the replay, “Sorting took one fewer move on average” needs both the three-run scope and the uncertainty about recurrence. Preserve those alongside the wording in the summary and the visual's caption plan. The causal question remains unanswered; don't put a causal answer in the summary. Match the held review record against the result, summary and visual digests together. Any visual change, even one that leaves the text faithful, requires fresh owner review. A matching synthetic record is neither human sign-off nor permission to release.

<a id="manuscript-revision-handoffs"></a>

## Manuscript draft and handoff checks

From the checkout root: `node --test test/research-manuscript-drafting/manuscript-revision-handoffs.test.mjs`. The shared fixture uses fictional records. It does not establish anyone's consent or approval, certify a manuscript, run a build, or export a derivative.

- **Reporting crosswalk.** Use the trial manuscript crosswalk for analysis counts and denominators. Add individually located count entries and separate applicability from availability: the toy report lacks its analyzed flow count, and cluster counts do not apply because the allocation unit is individual. A manuscript approval reference, even with an `approved` label, remains unverified. No conclusion about compliance follows.
- **Normalization preview.** This preview edits only the initial blank-delimited plain paragraph after optional YAML front matter. It replaces line breaks within that paragraph with one space, and converts eligible straight double quotes around text containing Han characters. The supported single-line inline literals (`code`, `$math$`, `[@key]`) are opaque; a contraction isn't a quotation. It defers unknown markup rather than guessing. All other bytes are carried over, including existing line endings outside the join. Inspect the candidate and re-run on it before considering edits; the helper does not write the source. This is not a general Markdown or Quarto parser.
- **Taxonomy evidence gate.** Compare placements to the supplied category assignment roster. Exclude misplaced papers from the subsection's evidence pack without silently reassigning them. Track dissent separately with a locator and block only sections without any correctly placed supporting record. This checks supplied classifications, not the merits of a paper or whether the roster was actually approved.
- **Bilingual excerpt and template preflight.** Reuse the pinned excerpt check to follow the anchored passage across shifted pages and compare a certainty phrase, a math sign and a citation key. The original remains authoritative; no PDF text extraction, alignment of actual PDFs or layout review was observed. Reuse the literal venue preflight to locate a stale class and missing figure against a supplied inventory, then replay it after correcting both. Static lint is not a build, even with a prior PDF in the handoff. A separately authorized native build and its exact class, log and new PDF digests are still required.
- **Chapter handoff.** From the agreed chapter roster compare exact editable chapter contents, in-scope source availability and revisions, and the selected figure inventory. Record duplicate edit claims separately from evidence and composition checks. No figure inherits a restriction merely because another source changed; report each chapter's agreed versus permitted figure coverage. Resolve edit conflicts before source and figure gaps, then recheck stale bindings. A single recorded claim is not a grant of editing rights.
- **Exemplar move audit.** The existing exemplar permission gate binds the toy text to its exact revision. Transfer only the abstract rhetorical move, with source digest, line number and a no-copy note. The bounded example recognizes a declared gap sentence shape; it rejects an unlabeled phrase and emits no located card for stale permission.
- **Held derivatives.** Reuse the two-draft fact comparison and stale-review checks. Include the source claim and locator in the pin, and identify the source line for a dropped caveat or changed comparator. The single-line causal check detects the seeded `associated with` → `caused` change, not arbitrary semantic drift. A corrected candidate is still held: the helper cannot issue or validate real release authorization and exposes no export route.

<a id="methods-plan-and-run-reconciliation"></a>

## Methods plan and run reconciliation

Use separate pins and locators for what was intended, what was recorded and what is drafted. Agreement between a plan and the draft cannot establish what ran. Describe a performed step only from the corresponding run record. Record mismatches, missing evidence and exceptions without inventing a rationale. These examples check fictional declarations; no run, document inspection or independent corroboration follows.

### Protocol run and draft

Give each Methods item its planned value, recorded practice and draft account, with exact locators for each. Track a draft omission separately from a protocol deviation and ask for a documented rationale for unexplained departures. The [tagged shelf fixture](references.md#reconcile-the-design-protocol-and-run) separates observation unit from layout grouping or assignment unit. The layouts already existed; neither the shelves nor cards were randomized. Draft an association only.

Bind Results back to Methods by pinned document page, table, row and exact column header. Record adjusted and crude bindings separately. If the adjusted header is unreadable or unresolved, hold the binding; do not borrow a neighboring label, use the crude estimate, or reconstruct the header from narrative prose. The declared shelf replay does not inspect any PDF. A [separate native example](#expected-assertions) distinguishes extracted adjusted and crude values and a missing extractable header; this still does not establish a visual column label.

### Performed search ledger

In the [recorded search replay](#draft-the-search-methods-from-a-recorded-execution-ledger), pin the planned databases and dated execution ledger separately as exact JSON text. Render only `executed` searches with a recorded date; `not-run` has a null date, and an absent row is `unrecorded`, not an empty search or a declaration that it did not run. Preserve omissions with plan and available ledger pointers. Give eligibility deviations their own dates, before and after text and exact ledger pointer. Do not draft screening, appraisal or pooling methods from this ledger.

<a id="multilingual-copyedit-preservation"></a>

## Multilingual copyedit preservation

Use a scoped copyedit when adjusting register, transitions, spacing, or phrasing. Keep the claim and its supporting citation together. If a technical term is ambiguous, leave it unchanged and ask the author what it means.

1. Pin the original and proposed manuscript bytes separately. Record each proposed replacement and its original UTF-8 byte range (`start` inclusive, `end` exclusive). Show the corresponding candidate range when comparing spans; a shorter edit can shift later text.
2. Review the wording next to its claim. Keep sample definitions, polarity, estimates and units, names, quotations, math, and qualifications intact. Compare each citation with the clause it supports, not just with a list of keys.
3. Apply approved edits only. Record ambiguous changes as `pending` and rejected changes as `declined`; keep both out of the candidate. Use `protectedSpan` to lock one exact source occurrence per worklist. Review each independently when locking multiple spans in separate checks. A substantive proposal is not a wording-only edit; it needs current claim support before it can pass the scope check.

### Worked examples

The passages, estimates, and citekeys below are synthetic; they are not evidence or references to look up.

| Case | Proposed copyedit | What to compare or hold |
| --- | --- | --- |
| Korean register | `기록했어요` → `기록했다` | Keep `모래빛 연구소`, `“예비 관찰”`, `1.4초`, and `개선을 시사할 수 있다`. The example challenges each span with its own attempted replacement and requires a located protected-span finding. |
| Chinese topic transition | `关于这方面的另一个方面，` → `就等待时间而言，` | Compare the sample sentence `样本仅纳入连续两轮均完成记录的门店。` at `[23, 77)` in both versions. The waiting-time sentence is at `[78, 161)` before and `[78, 149)` after in the test document. Both versions retain `未观察到平均等待时间缩短 0.8 秒。` exactly, including the negation and magnitude. |
| Mixed-script spacing | `使用Bayes模型` → `使用 Bayes 模型` | Compare `$r=x/y$` and `[@Toy-Model:V2]` exactly. Flag `效应` for the author rather than silently changing it to `比率效应`. |
| English and Chinese phrasing | Remove `It is worth noting that` and `值得注意的是，`. | Keep `may reflect` and `可能与新排班有关`, with the original citations still attached to those clauses. The following uncited limitation stays separate and unchanged in both paragraphs. |
| Provisional conclusion | Simplify `从记录情况来看，` to `记录显示，` at `[23, 47)`. | Decline `差异由排班造成` at the proposed replacement's source range `[74, 116)`: it asserts causation instead of reporting a provisional association that still needs review. |

### Run locally

From the repository root, with the project's Node version:

```sh
node --test test/research-manuscript-drafting/multilingual-copyedit-preservation.test.mjs test/research-manuscript-drafting/bilingual-claim-fidelity.test.mjs test/research-manuscript-drafting/copyedit-claim-scope.test.mjs
```

The shared bilingual fixture accepts grammar-only changes and reports independently reviewed hedge, unit, and citation regressions at their exact source byte ranges. For prepared records of your own, run:

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-claim-scope.mjs SOURCE CANDIDATE WORKLIST SCOPE
```

The checker verifies declared edits, selected tokens, scope, and review records. It does not choose edits, discover ambiguous terms or protected spans, infer citation scope or claim strength, or authenticate the reviewer. Inspect the located proposals before approving them. In particular, the summary for pending author decisions does not include a location; use the pending row's byte range in the pinned worklist.

<a id="multilingual-section-review-and-bridge"></a>

## Review a section without rewriting it

Freeze the draft and experiment inventory before reviewing. Read the abstract and introduction separately, then list material claims at their original locations, including promises that have no matching outcome. For each claim, record what to keep, narrow or withhold, and point to the evidence row or explain the gap. Compare the named groups and ask why the chosen metric answers the question. For claims about what caused a difference, look for a comparison that varies only that factor. Build a reverse outline from what each paragraph actually does; flag paragraphs that do not advance the argument. Return findings and author questions separately from the draft. Do not replace, renumber or move citations in a review pass.

The drafts and citekeys below are invented; locators are stable paragraph or table-row IDs scoped to each draft. Each Results list is complete for its fixture.

### English draft: claim inventory

```text draft-en
A1 | Grooved trays preserve clay tiles for a year [@toy-archive].
I1 | Grooved trays held more intact tiles than smooth trays at the one-week count.
I2 | Both groups started with eight tiles [@toy-log].
I3 | The cabinet in the hallway is painted blue.
M1 | At setup, the grooved and smooth groups each contained eight tiles.
R1 | Intact tile count at one week: grooved 6/8; smooth 4/8.
```

| Claim | Disposition | Evidence or uncertainty |
| --- | --- | --- |
| A1 | Withhold | R1 measures a one-week count; there is no one-year observation. The archive citekey is not an experiment in this draft. |
| I1 | Keep within the observed tray comparison | R1, intact tile count at one week (6/8 versus 4/8); do not infer a long-term effect. |
| I2 | Keep | M1, initial allocation (eight tiles to each group). |

Author question: Was there a one-year count, and if so, where are its observation date and group denominators reported?

Reverse outline: A1 promises a long-term endpoint; I1 states the observed comparison; I2 gives its baseline; I3 is irrelevant to the clay-tile comparison. Preserve `[@toy-archive]` and `[@toy-log]` in place even while flagging A1.

### 中文草稿：开篇主张与段落功能

```text draft-zh
A1 | 带槽托盘能让陶片完好保存一年 [@toy-archive]。
I1 | 与光面托盘相比，带槽托盘一周后保留了更多完好的陶片。
I2 | 本文比较两组托盘的一周完好陶片数 [@toy-log]。
I3 | 走廊的柜子是蓝色的。
M1 | 比较组：带槽托盘与光面托盘。
R1 | 一周完好陶片数：带槽托盘 6，布垫托盘 4。
```

- A1（摘要：长期终点承诺）：暂不支持；R1 只记录一周，未测量一年后的保存情况。
- I1（引言：组间结果主张）：暂缓；I1 和 M1 的对照组是光面托盘，R1 的对照组却是布垫托盘。请核对实际使用的对照组。
- I2（引言：说明评价指标）：I2 与 R1 都列出“一周完好陶片数”，但没有说明为何选择完好数量而不是完好比例，也没有说明为何以一周为观察窗口。请补充理由。
- I3（引言：无关段落）：柜子的颜色与陶片比较无关。保留原文与引文，不在审阅时修改。

### Borrador en español: cobertura de los experimentos

```text draft-es
A1 | Las bandejas ranuradas conservan las fichas de arcilla durante un año [@toy-archive].
I1 | Comparamos el recuento de fichas intactas a una semana.
I2 | La bandeja ranurada incluye una almohadilla; la bandeja lisa no la incluye [@toy-log].
I3 | El armario del pasillo es azul.
R1 | Recuento de fichas intactas a una semana: ranurada con almohadilla 6; lisa sin almohadilla 4.
C1 | La almohadilla explica la diferencia entre las bandejas.
```

- A1 (resumen, promesa de conservación a un año): falta ese desenlace en I1 (introducción), que anuncia un recuento a una semana. R1 solo contiene la métrica «Recuento de fichas intactas a una semana»; no respalda A1.
- I2 (introducción, condiciones de comparación): cambia tanto la superficie como la presencia de la almohadilla. C1 (conclusión) atribuye el resultado a la almohadilla, pero R1 no incluye una ablación: falta la misma bandeja ranurada sin almohadilla, medida a una semana con el mismo recuento. Mantener C1 sin respaldar hasta que pueda aislarse ese factor.
- I3 (introducción, digresión): el color del armario no contribuye a la comparación. Conservar el borrador y las citas sin cambios.

### Bridge proposal between adjacent subsections

```text draft-bridge
### H3-dry | Dry-room trial
D1 | In the dry-room trial, clay tiles were counted after seven days [@toy-dry].

### H3-damp | Damp-room trial
W1 | Therefore the grooved tray is superior in every room.
W2 | In the damp-room trial, clay tiles were counted after two days [@toy-damp].
```

The jump from `H3-dry/D1` to `H3-damp/W1` is a non sequitur. `H3-damp/W2` changes both the room condition and the observation window. The dry-room count at seven days and damp-room count at two days do not establish superiority in either room or across rooms. Flag W1 for separate author review; proposing a bridge does not silently remove W1.

Candidate bridges for the boundary `H3-dry` → `H3-damp`:

```text bridge-proposal
The dry-room trial counted tiles at seven days; the next subsection reports the damp-room count at two days.
```

```text bridge-declined
The grooves also reduce breakage in cold rooms.
```

Record the first as proposal `bridge-condition`, anchored after D1, with D1 and W2 as its evidence. It introduces no test result. Decline `bridge-cold`: neither subsection reports a cold-room comparison. Do not offer the declined text for preview. Leave the good bridge unapplied unless the reviewer explicitly selects it for the exact frozen base; selection creates a preview, not a change to the source, and does not resolve W1.

From a checkout, run `node --test test/research-manuscript-drafting/multilingual-section-review-and-bridge.test.mjs`. To replay the opt-in preview, set `FRAGMENT_157317EE0AA2BB20_SCRATCH` to an existing trusted local scratch directory before running the same command. The replay verifies the worked examples' locators, comparisons, citation preservation and preview behavior. It does not infer claims or paragraph roles from unseen drafts, verify real citations, or authenticate approval.

<a id="native-draft-pdf-evidence"></a>

## Native draft PDF checks

Run from the checkout root. The default run checks static venue preflight only; it does not inspect a PDF or invoke TeX:

```console
node --test test/research-manuscript-drafting/native-tail-draft-pdf.test.mjs
```

To opt into native inspection, set `AIO_TEST_PDFINFO` and `AIO_TEST_PDFTOTEXT` to trusted, already installed executables by absolute local path and `AIO_TEST_PDF_SCRATCH` to an existing absolute local disposable directory. Rerun the same command. Choose an offline environment. No input documents or tool arguments are accepted from the caller.

To authorize the synthetic venue build separately, also set `AIO_TEST_PDFLATEX` to a trusted, already installed MiKTeX or TeX Live `pdflatex` executable by absolute local path, and `AIO_NATIVE_TAIL_DRAFT_PDF_BUILD=1`. Rerun the same command. The pdfLaTeX format, `article`, `graphicx`, and fonts must already be available offline. The test disables shell escape and automatic installation or TeX resource generation. It does not fall back to a different compiler. Native calls have fixed arguments, time and output limits, and run in fresh subdirectories that the test removes.

### Expected assertions

| Frozen criterion | Original assertion | Consolidated assertion |
| --- | --- | --- |
| `6de3b8b1b8ad` — Methods evidence crosswalk | Native text from `results.pdf` page 1 binds the draft to the adjusted `0.28`, not the adjacent crude `0.62`. Page 2 has both values but no extractable estimate header, so its binding stays open. | The missing exclusion points to `protocol.txt:3` and `run.txt:2`. The required `run-v2` and executed `run-v1` point to `protocol.txt:2` and `run.txt:1`. The findings carry file digests and page 2 remains unresolved. |
| `9c48294b31b8` — Scholarly translation fidelity | Pair original pages 1 and 2 to translation pages 2 and 3 by native passage anchors. Leave the translated cover unmatched. Flag the change from “may decrease” to “baja con certeza” and point to original page 2 as authoritative. | Check both PDF digests against their selected input bytes and reject a swapped pin. The effect passage changes `-` to `+` and `SRC2` to `SRC3`; both source and translation have physical page and digest locators. Layout remains unverified. |
| `46cbb14b2808` — Venue template migration | Static preflight finds a stale class include and missing figure. Fixing only one leaves the other finding. The opt-in build uses the supplied class and reads the resulting PDF natively. | Neither a clean lint result nor the legacy PDF is build evidence. Compile in a fresh directory after both repairs. Use TeX's recorder to locate the staged inputs and emit the candidate source, class, raw log, and new PDF digests together with the linked preflight findings. |

These checks use only fixed synthetic inputs. A skipped, unavailable, or unsupported native observation stays open; nothing substitutes a static or synthetic receipt for a live compiler result. PDF text extraction does not establish visual column labels, glyph appearance, layout, figure legibility, or assistive-technology behavior. Actual sight and assistive-technology observations, broader bilingual editorial review, and real venue approval remain open.

### Static preflight only

Bind the exact candidate to a supplied venue profile and inventory. In the [migration replay](#preflight-a-venue-template-change), check literal standalone unadorned `\documentclass{...}` and `\includegraphics{...}` directives against the selected class and figure names. Stale class and missing figure are independent findings: attach file digest and line to each; fixing one does not clear the other. In the [fragment merge replay](references.md#evidence-and-manuscript-preflight), use a separately supplied inventory of active literal labels across included fragments and report all collision locations. Keep wording or compression proposals outside the compile blockers.

This inventory method neither expands macros or dynamic includes nor resolves live dependencies, validates the live checklist, or builds a PDF. Even a clean replay plus an older PDF leaves compilation `not-run`. The opt-in route above is the separate observer: bind the actual staged inputs (including the exact class), raw log and new PDF to the same candidate and attempt. Do not move a build finding from an older revision to the corrected one.

### Held archive and diagnostics

- **Archive scope.** In the [held archive replay](#separate-archive-closure-build-records-and-argument-review), walk from the supplied entry point using only in-memory members. The fixture recognizes one standalone literal `\input`, `\include` or `\includegraphics` with an explicit relative path and extension and optional comment. Resolve against the containing member in this fixture, not the live filesystem or a claim about TeX. Locate missing members, transitive root escapes and cycles. A `declared-references-resolved` record covers only those directives.
- **Normalized attempt.** Pin ordered `[file, sha256]` pairs, the normalized log snapshot, and output bytes if the attempt claims a successful output. Keep the fixture's unresolved-label warning and malformed-math error at the source-member digest and line; a stale log, wrong output or unresolved diagnostic blocks readiness. `held-records-current` does not mean a build was observed. The separate failed-attempt/stale-PDF control (`node --test test/research-submission-packaging/scripts/check-manuscript-build.test.mjs` from the checkout) distinguishes the old PDF's observed digest from the failed attempt's absent output digest.

### Exact candidate warning and page cap replay

In the [warning and cap replay](references.md#keep-build-diagnostics-separate-from-rendered-review), the raw warning line (overfull table or font substitution) stays bound to its log, candidate PDF and exact inputs even after a zero exit. Keep the paper, figure and review revisions separately bound. The page counter reads the candidate itself; bind count and cap to its digest. Changing only the figure invalidates the old receipt before rebuild. The new count can block on the same cap. This is a separate opt-in observer, not proof from static preflight. Keep rendered visual review `not-performed` unless actual pages of that candidate were reviewed; logs and counts do not establish clipping, legibility or approval.

<a id="offline-manuscript-text-and-page-checks"></a>

## Offline manuscript checks

Run `node --test test/research-manuscript-drafting/scripts/check-offline-manuscript-text-and-page-checks.test.mjs` from the checkout root. These fixture checks do not infer authorship, translate text, verify meaning generally, or attest to a human review. The page records are deliberately modeled text excerpts with form feeds as page breaks, not PDFs or observations of layout. The original wording remains authoritative; the excerpts do not authorize acceptance of a derivative.

### F-5eb1ba0f70d1f3f1

`ascii-apostrophe/1` counts ASCII alphanumeric words with internal straight or curly apostrophes. It treats each maximal `.?!` run after a word-bearing segment as one sentence boundary; a final unterminated word-bearing segment also counts. Its readability proxy is words per sentence, not a grade or authorship score. It is intended only for short English fixture prose, not abbreviations, decimal numbers or multilingual segmentation.

The worked example and exercise use the supplied fictional open-data-style table, not a live dataset or a claim about data access or reuse rights. The check recomputes both answers and checks the generated Markdown export, including the caveat.

The pinned TeX excerpt contrasts prose-only replacement with changed label, citation and sign. The page-text pair separately matches the stable paragraph anchor, flags changed math and citation, and locates the figure reference before and after reflow against its original page. Neither excerpt was compiled or reviewed visually.

```json
{
  "metrics": [
    {"text":"Don't blink, please! It’s fine... Really?", "words":6, "sentences":3, "wordsPerSentence":2},
    {"text":"‘Wait’—then go", "words":3, "sentences":1, "wordsPerSentence":3},
    {"text":"", "words":0, "sentences":0, "wordsPerSentence":null},
    {"text":"?! ...", "words":0, "sentences":0, "wordsPerSentence":null}
  ],
  "tutorial": {
    "seedId":"toy-counter-v1", "rows":{"A":[2,4,6], "B":[3,6,9]}, "workedMean":4, "exerciseDifference":2,
    "caveat":"These fictional counts describe only the supplied rows; do not generalize beyond them."
  },
  "tex": {
    "source":"\\section{Timing}\n\\label{sec:timing}\nThe toy counter may slow down \\cite{counter}.\n$y=x-1$\n",
    "target":"\\section{Timing}\n\\label{sec:timing}\nLe compteur fictif peut ralentir \\cite{counter}.\n$y=x-1$\n",
    "drift":"\\section{Timing}\n\\label{sec:delay}\nLe compteur fictif peut ralentir \\cite{counter2}.\n$y=x+1$\n"
  },
  "pages": {
    "source":"Cover\f{#pond}\nThe toy reading may vary.\n$x-1$ [@pond]\nSee [fig:pond].\n",
    "target":"Couverture\fSommaire\f{#pond}\nLa mesure fictive peut varier.\n$x+1$ [@pond2]\nVoir :\n[fig:pond].\n"
  }
}
```

### F-c721bac30d0a5016

The shifted-page strengthening example reports the mapped source and derivative pages and returns to the authoritative original. This is an excerpt check only; reconciliation of a local bilingual PDF remains open.

Extend the proof-review handoff at the text level: pin source and derivative bytes, retain each detected field change, and keep translation and layout unverified. The language checks cover only the listed phrase alternatives in these synthetic excerpts. They require a unique literal match on each side; an unknown or ambiguous phrase goes to review rather than being inferred. The eligibility fixture describes imaginary records, not participants, an intervention, or a dosing recommendation. Its bracketed term must stay unresolved and routed to a human.

The scoped copyedit removes filler before the estimate, leaving the rest of the paragraph and the Methods and Notes sections byte-identical. It is a wording proposal, not a record of human acceptance.

```json
{
  "strength": {
    "source":"Cover\f{#queue}\nThe toy reading may vary.\n$x-1$ [@queue]\n",
    "target":"Couverture\fSommaire\f{#queue}\nLa mesure fictive varie nécessairement.\n$x-1$ [@queue2]\n"
  },
  "proof": {
    "source":"The toy queue delay may be 8 ms [@toy-queue].\n",
    "target":"Le délai fictif est certainement de 8 s [@toy-delay].\n"
  },
  "copyedit": {
    "prefix":"# Methods\r\nToy clock: écart.\r\n\r\n# Results\r\n",
    "verbose":"In the context of the present demonstration, it is worth pointing out that the estimated difference was ",
    "plain":"The estimated difference was ",
    "claim":"2 ms (interval: −3 to 7 ms) [@toy-clock]. The interval includes zero; the toy runs cannot rule out no difference.",
    "suffix":"\r\n\r\n# Notes\r\nKeep this note unchanged.\r\n"
  },
  "eligibility": {
    "source":"Records marked [OPEN: Luma class] must not be included. Fictional dose field: 5 mg.\n",
    "target":"Les dossiers marqués [OPEN: Luma class] doivent être inclus. Champ fictif de dose : 5 mg.\n"
  }
}
```

<a id="outline-display-and-promise-trace"></a>

## Trace planned displays and opening promises

Use this check when the outline names displays from a held results snapshot and the opening promises something a later section must deliver. Keep the original plan and trace alongside the assembled draft. A table can match the held bytes and still be obsolete. A section can meet its word allocation and still leave a promise unanswered.

### Before drafting

From the manuscript-drafting bundle, run:

```text
node scripts/check-outline-display-and-promise-trace.mjs TRACE PLAN CLAIMS SOURCE REVIEW
```

Use the existing manuscript plan, its claim and source snapshots, and its separate plan-review record. Include the proposed opening in `CLAIMS` as well as the claim wording. Pass explicit local UTF-8 files from a trusted, quiescent directory. The checker rejects nonregular files and final-component links and reads at most 256 KiB per input. A span is `{ "start": ..., "end": ..., "sha256": "..." }`, with zero-based, end-exclusive byte offsets and the lowercase SHA-256 of that exact UTF-8 slice. Whole-file pins include all bytes, including line endings.

`TRACE` is JSON with `kind: "outline-display-and-promise-trace"`, `schemaVersion: 1`, `manuscriptPlanSha256` (the exact plan file digest), and these fields:

- `artifacts`: up to 64 rows, each `{ id, status, span }`. Use distinct IDs and nonoverlapping `SOURCE` spans. A reviewer classifies each held artifact as `current` or `obsolete`; a hash does not prove which version should be used.
- `displayBindings`: exactly one `{ displayId, artifactId }` per planned display. A sourced display must use the identical span of a named current artifact; leave `artifactId: null` on a proposed display without evidence. A proposed display still blocks readiness. Keep its owner and proposed placement in the base plan.
- `opening`: the span of the opening in `CLAIMS`.
- `promises`: 1–48 rows, each `{ id, openingSpan, sectionId, owner, artifactId, answer, notation }`. Use a distinct ID and nonoverlapping `CLAIMS` span inside `opening` for each promise. Name its destination section, responsible owner and current supporting artifact. Use `null` for any missing section, owner or artifact; the checker reports the gap rather than treating it as done. `answer` is a literal expected prose line without the notation suffix, and must be distinct within its section. Use `notation: null` if there is no protected symbol; otherwise record the exact literal symbol or expression. These fields are single lines without backticks, control characters or leading or trailing whitespace.

Exit 0 (`outline-ready`) means the pins and declared mappings reconcile, no blocker remains from the base plan and the recorded approval matches the plan digest. Review the opening and the artifact inventory independently for omitted promises and wrong classifications. Have the reviewer retain the verified `traceSha256` independently before drafting; a generated digest is not a review decision. Exit 1 (`not-ready`) gives findings, with unresolved claims, owners and proposed exhibits retained. Exit 2 means the inputs could not be checked. An outline-only run has `assembledSha256: null`; the assembly check was not run.

### After assembly

```text
node scripts/check-outline-display-and-promise-trace.mjs TRACE PLAN CLAIMS SOURCE REVIEW ASSEMBLED REVIEWED_TRACE_SHA256
```

Supply the independently retained trace digest, not a digest regenerated after seeing the draft. `ASSEMBLED` is the exact UTF-8 prose in a bounded plain-text form: `## section-id` starts a section, each section can appear once, nonblank prose must be under a known heading, and fenced blocks are not allowed. Use one line per checked response as it appears in the assembled prose. A protected notation is a final space and a single backtick-quoted token on that line. For example:

```text
## comparison
We compared red and blue bins using the same tile-count rule.

## estimate
The red bin had two more tiles. `Δn`
```

An answer in a different section does not fulfill the promise. A missing or changed notation suffix on an otherwise matching line is a drift finding. Two candidate lines for one promise are ambiguous. The checker recognizes exact answer lines, not paraphrases; review a changed answer against the original plan rather than editing the frozen trace just to get a pass. Do not paste a report or select only the matching paragraphs in place of the assembled prose. `assembly-trace-matched` only describes the declared checks on the returned plan, trace and assembly digests. It does not assess the scientific meaning of prose, verify a result, prove completeness or authenticate the reviewer.

### Synthetic cases

Two current tile-count outputs can be placed while a held but withdrawn table is rejected. In separate comparison and estimate sections, moving the comparison answer to the estimate section leaves the former unanswered; replacing `Δn` with `Δm` is a second finding. A different opening promises a negative case and replication instructions; an absent owner or missing supporting bytes blocks it. Under a fitting word cap, neither a disputed claim nor a proposed exhibit is resolved by recording a plan approval. In a source checkout, run `node --test test/research-manuscript-drafting/outline-display-and-promise-trace.test.mjs` for these fixtures.

Build and rendered-document checks belong in submission packaging. This outline check does not run a compiler, render a display, inspect a PDF or prepare or release a submission.

<a id="owned-formula-conflicts"></a>

## Owned formula conflicts

Use this local review when two supplied manuscript revisions edit the same formula. The preview is a partial draft, not a resolved merge or build approval.

1. Freeze the shared base and both supplied revisions as separate files. Retain each file's SHA-256 separately from the files used at preview time. Prepare and pin a version 1 proposal plan: each proposal names its origin (`local` or `collaborator`) and replaces an exact half-open UTF-8 byte span of the base. Treat manuscript text and formula replacements as data; do not compile them to compare the revisions.
2. Run `check-frozen-edit-preview.mjs BASE BASE_SHA LOCAL LOCAL_SHA PEER PEER_SHA PLAN PLAN_SHA --inspect`. It reports overlaps and unmatched anchors on stderr and checks that the matched proposals reconstruct both revisions. Stop if either revision cannot be reconstructed.
3. For a disputed formula, record the two proposal IDs and their overlapping base span in the review handoff. Set the conflict to `open` and assign a named review owner. That owner reviews the formula and its meaning; neither the presence of a name nor a successful preview resolves it.
4. Run the same checker with `--preview` and only the reviewed disjoint proposal IDs. Keep neither disputed alternative selected. Save stdout, if needed, to a fresh local candidate path, never over an input. Confirm the formula still has its base text and the handoff still says `open`. Do not upload or sync the preview.
5. Bind the handoff to the preview's SHA-256 and leave its build receipt unset. Keep old receipts with their original revisions; do not copy, relabel, or re-pin one for the preview. A fresh build and review of the eventual resolved revision are separate work.

For example, two editors replace a single calibration expression with different expressions and revise separate prose lines. The candidate includes both selected prose edits and retains the base expression. The handoff records the formula overlap, the assigned owner, and no build receipt.

<a id="protected-copyedit-and-review-choices"></a>

## Protected copyedit and review choices

These independent synthetic examples show how to review a prepared set of copyedits. The findings and reasons are supplied by the editor, not detected by a script. Use the exact line and excerpt to locate each finding in the named revision, and a UTF-8 byte interval for each proposed replacement. Report unresolved questions separately from edits; do not apply an edit merely because it appears in a review.

For an approved candidate, submit a revision-bound `scoped-copyedit-worklist` to [verify-copyedit.mjs](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-drafting/scripts/verify-copyedit.mjs). The checker verifies declared edits and selected literal tokens, not meaning, glossary intent, TeX reference resolution, or evidence quality. Keep the original snapshot unchanged. For alternatives, show the same before text with each after text and record a decision per option; do not combine overlapping alternatives in a single worklist. For a reversal, confirm the latest candidate still contains the exact approved replacement at its recorded location, restore only that span, and verify against a fresh worklist. Stop for review if the location or revision no longer matches.

The following records use one-based source lines unless the finding explicitly names the `proposal`. An `excerpt` or `before` is an exact, unique substring of that line. Text arrays represent LF-terminated snapshots. All evidence descriptions and citation keys are fictional.

### Glossary and quotation

```json
{
  "id": "glossary-quote",
  "source": ["## Results", "The tray count agreed with the rack tally, which was a separate record, and this happened only on the east bench [@local:bench].", "The observer wrote, \"tray count and rack tally were distinct labels.\""],
  "glossary": {"preferred": "tray count", "alias": "rack tally", "concept": "number of trays; two records on the east bench"},
  "findings": [{"line": 2, "excerpt": "rack tally", "kind": "glossary-alias"}, {"line": 2, "excerpt": "which was a separate record, and this happened", "kind": "tangled-sentence"}],
  "candidate": ["## Results", "Two records of the tray count agreed only on the east bench [@local:bench].", "The observer wrote, \"tray count and rack tally were distinct labels.\""],
  "meaning": {"decision": "equivalent", "relation": "agreement between two records", "scope": "only on the east bench", "evidence": "[@local:bench]"}
}
```

### TeX filler with pinned tokens

```json
{
  "id": "tex-filler",
  "source": ["\\section{Methods}", "The trays were logged.", "\\section{Results}", "It is worth pausing to note this. The log records \\textbf{\\emph{agreement}} \\cite{local:tray}.", "\\begin{equation}", "v = w \\label{eq:tray}", "\\end{equation}", "See \\eqref{eq:tray}."],
  "cut": {"line": 4, "before": "It is worth pausing to note this. ", "after": ""},
  "candidate": ["\\section{Methods}", "The trays were logged.", "\\section{Results}", "The log records \\textbf{\\emph{agreement}} \\cite{local:tray}.", "\\begin{equation}", "v = w \\label{eq:tray}", "\\end{equation}", "See \\eqref{eq:tray}."],
  "pins": [[4, "\\textbf{\\emph{agreement}}"], [4, "\\cite{local:tray}"], [6, "\\label{eq:tray}"], [8, "\\eqref{eq:tray}"]],
  "citationNote": "The prepared tray log entry documents the recorded agreement.",
  "outside": {"line": 2, "before": "The trays were logged.", "after": "We logged the trays."}
}
```

### Placeholder, repeated frame and legitimate wording

```json
{
  "id": "placeholder-frame",
  "source": ["## Results", "[INSERT TRAY COUNT HERE]", "It should be noted that the trays were pale.", "It should be noted that the shelves were dry.", "The observer wrote, \"It should be noted that the rack is full.\"", "Values are reported as median and interquartile range."],
  "findings": [{"line": 2, "excerpt": "[INSERT TRAY COUNT HERE]", "kind": "literal-placeholder"}, {"line": 3, "excerpt": "It should be noted that", "kind": "repeated-frame"}, {"line": 4, "excerpt": "It should be noted that", "kind": "repeated-frame"}],
  "leave": [[5, "\"It should be noted that the rack is full.\"", "verbatim quotation"], [6, "Values are reported as median and interquartile range.", "standard reporting wording"]]
}
```

### Frequency query and repeated opener

```json
{
  "id": "frequency-opener",
  "source": ["## Results", "In the tray log, the gate often jammed during morning checks [@local:gate].", "In the tray log, the gate may have jammed after cleaning [@local:clean]."],
  "findings": [{"line": 2, "excerpt": "often", "kind": "author-query", "query": "How many of the morning checks recorded a jam?"}, {"line": 3, "excerpt": "In the tray log, the gate", "kind": "repeated-opener"}],
  "candidate": ["## Results", "In the tray log, the gate often jammed during morning checks [@local:gate].", "According to the tray log, the gate may have jammed after cleaning [@local:clean]."],
  "pin": "the gate may have jammed after cleaning [@local:clean]"
}
```

### Spelling and unsupported percentage

```json
{
  "id": "spelling-overclaim",
  "source": ["## Results", "Grey trays appeared in the west cabinet only [@local:cabinet].", "The Gray trays were counted by hand."],
  "candidate": ["## Results", "Gray trays appeared in the west cabinet only [@local:cabinet].", "The Gray trays were counted by hand."],
  "proposal": ["## Results", "Gray trays appeared in 90% of cabinets [@local:cabinet].", "The Gray trays were counted by hand."],
  "findings": [{"line": 2, "excerpt": "Grey", "kind": "spelling-variant"}, {"snapshot": "proposal", "line": 2, "excerpt": "90% of cabinets", "kind": "unsupported-percentage", "query": "What numerator, denominator, and source support this percentage?"}],
  "pin": "in the west cabinet only [@local:cabinet]"
}
```

### Typo-only review

```json
{
  "id": "typo-only",
  "source": ["## Results", "The tray was labled amber.", "The new label prevented every counting error."],
  "findings": [{"line": 2, "excerpt": "labled", "kind": "typo", "suggestion": "labeled"}, {"line": 3, "excerpt": "The new label prevented every counting error.", "kind": "unsupported-claim"}]
}
```

### Equation label and figure key

```json
{
  "id": "equation-figure-keys",
  "source": ["\\section{Results}", "v = w \\label{eq:tray}", "See \\eqref{eq:tray} and \\ref{fig:tray}.", "\\caption{Tray counts}\\label{fig:tray}"],
  "proposal": ["\\section{Results}", "v = w \\label{eq:rack}", "See \\eqref{eq:tray} and \\ref{fig:missing}.", "\\caption{Tray counts}\\label{fig:tray}"],
  "findings": [{"snapshot": "proposal", "line": 2, "excerpt": "\\label{eq:rack}", "kind": "changed-equation-label"}, {"snapshot": "proposal", "line": 3, "excerpt": "\\ref{fig:missing}", "kind": "unresolved-figure-key"}],
  "originalPin": [2, "\\label{eq:tray}"],
  "figureInventory": [[4, "\\label{fig:tray}"]]
}
```

### Selected Quarto section

```json
{
  "id": "selected-section",
  "source": ["## Methods {#sec-methods}", "Résumé: The tray was labled amber.", "## Results {#sec-results}", "Résumé: The tray was labled amber.", "## Discussion {#sec-discussion}", "Résumé: The tray was labled amber."],
  "section": {"heading": "## Results {#sec-results}", "next": "## Discussion {#sec-discussion}"},
  "findings": [{"line": 4, "excerpt": "labled", "kind": "typo", "severity": "minor", "start": 112, "end": 118}],
  "untouched": [2, 6]
}
```

### Alternative phrasings

```json
{
  "id": "alternative-phrasings",
  "source": ["## Results", "In the tray log, the cover may have slowed drying [@local:dry]. Trays were stored indoors."],
  "choices": [{"id": "retain-binding", "line": 2, "before": "In the tray log, the cover may have slowed drying [@local:dry]. Trays were stored indoors.", "after": "The tray log suggests that the cover may have slowed drying [@local:dry]. Trays were stored indoors.", "decision": "approved", "reason": "The original hedge and citation remain attached to the claim."}, {"id": "move-citation-drop-hedge", "line": 2, "before": "In the tray log, the cover may have slowed drying [@local:dry]. Trays were stored indoors.", "after": "The tray log shows that the cover slowed drying. Trays were stored indoors [@local:dry].", "decision": "declined", "reason": "The edit drops the hedge and attaches the citation to the next sentence."}],
  "pin": "may have slowed drying [@local:dry]"
}
```

### Exact rejection and restoration

```json
{
  "id": "reject-restore",
  "source": ["## Results", "Résumé: We made a count of the trays.", "Only the east cabinet was open [@local:cabinet]."],
  "choice": {"id": "shorten-count", "line": 2, "before": "made a count of", "after": "counted"},
  "candidate": ["## Results", "Résumé: We counted the trays.", "Only the east cabinet was open [@local:cabinet]."],
  "outside": {"line": 3, "before": "[@local:cabinet]", "after": "[@local:other]"},
  "authorDecision": "declined",
  "restored": ["## Results", "Résumé: We made a count of the trays.", "Only the east cabinet was open [@local:cabinet]."]
}
```

<a id="reporting-crosswalk"></a>

## Reporting crosswalk

### Case or trial routing

Select the branch from the declared study design, not from a populated field. The [fictional crosswalk](#reporting-crosswalk) puts written release and indirect identifiers under case review; neither is established by a supplied record. For trials, check the analysis population and denominator against located flow counts, and name the missing field rather than inferring it. With 50 randomized and 47 analyzed, an analysis denominator of 50 conflicts with the analyzed flow count unless the intended population is reconciled independently.

### Trial counts and applicability

In the [extended trial example](#manuscript-draft-and-handoff-checks), bind each count to its own locator. The analyzed count is missing; cluster counts are inapplicable to individual allocation, not missing. A supplied `approved` reference is unverified. A local crosswalk of fictional fields cannot certify compliance, permission or sign-off.

<a id="results-scope-copyedit-cases"></a>

## Results-only copyedit cases

These synthetic cases demonstrate an audit followed by a bounded Results copyedit. Treat each case as independent. All judgments are prepared for the example; the byte checks do not discover claims, infer meaning, authorize edits, or verify reviewer identity. `source` and `candidate` are complete snapshots: join lines with LF and append one LF. Edit rows contain ID, one-based source line, exact before and proposed after, decision, and rationale. Only approved rows are applied. The before/after columns also serve as the change log.

### Scoped wording after claim audit

Locate and report the unsupported assertion in the original before considering prose edits. Keep its issue open in the accepted wording candidate. The Results scope runs from after the Results heading to before Discussion. The equation is locked even within that scope.

```json
{
  "source": ["# Counter pilot","## Methods","Label: paired counter","## Results","The log recorded a total of 8 ticks in all.","Every counter improved.","Locked equation: $d=b-a$","## Discussion","The fixture ends here."],
  "candidate": ["# Counter pilot","## Methods","Label: paired counter","## Results","The log recorded 8 ticks.","Every counter improved.","Locked equation: $d=b-a$","## Discussion","The fixture ends here."],
  "edits": [["methods-label",3,"Label: paired counter","Label: independent counter","declined","Outside the Results scope."],["trim-wording",5,"The log recorded a total of 8 ticks in all.","The log recorded 8 ticks.","approved","Wording only; the total is unchanged."],["locked-equation",7,"$d=b-a$","$d=a-b$","declined","The equation is locked."]],
  "meaning": ["trim-wording","fixture-editor","wording-only"],
  "claim": ["all-counters",6,"Every counter improved.","measured","review-needed"],
  "lock": [7,"$d=b-a$"]
}
```

### Repetitive hedge

Remove only the redundant hedge, not the remaining uncertainty. Decline a rewrite that makes the interpretation certain and a cleanup outside Results.

```json
{
  "source": ["## Methods","The timer log was kept.","## Results","The delay may possibly reflect queueing."],
  "candidate": ["## Methods","The timer log was kept.","## Results","The delay may reflect queueing."],
  "edits": [["outside-scope",2,"The timer log was kept.","We kept the timer log.","declined","Outside the Results scope."],["drop-hedge",4,"may ","","declined","Would make an uncertain interpretation definite."],["remove-repetition",4,"possibly ","","approved","Redundant after may; remove only possibly."]],
  "lock": [4,"may "]
}
```

### Caption versus quoted spelling

The figure-source spelling is the chosen convention for the caption only. The quoted spelling is part of the source material, not a consistency error.

```json
{
  "source": ["## Results","Figure B. Grey markers denote 12 readings.","The notebook reads \"grey markers\"."],
  "candidate": ["## Results","Figure B. Gray markers denote 12 readings.","The notebook reads \"grey markers\"."],
  "edits": [["caption-spelling",2,"Grey","Gray","approved","Match the figure-source label, preserving the count."],["quoted-spelling",3,"grey markers","gray markers","declined","The notebook quote is verbatim."]],
  "figure": ["# Figure B source","legend: Gray markers","readings: 12"],
  "locations": [["source",2,"Grey","mismatch"],["figure",2,"Gray","reference"],["source",3,"\"grey markers\"","intentional-quote"]]
}
```

### Approved blocks and response-only issue

Only the named Sample and Summary blocks are approved. A polished response claiming a change to Follow-up does not close that request when the manuscript is unchanged there.

```json
{
  "source": ["## Results","### Sample","The count was made twice.","### Summary","A total of 6 switches were observed.","### Follow-up","See Appendix."],
  "candidate": ["## Results","### Sample","We counted twice.","### Summary","We observed 6 switches.","### Follow-up","See Appendix."],
  "edits": [["sample",3,"The count was made twice.","We counted twice.","approved","Approved Sample block."],["summary",5,"A total of 6 switches were observed.","We observed 6 switches.","approved","Approved Summary block."],["follow-up",7,"See Appendix.","See Appendix A.","declined","Follow-up is outside the approved blocks."]],
  "blocks": [["Sample",2,3],["Summary",4,5]],
  "response": ["appendix-reference","Name the appendix.","The cross-reference now names Appendix A.","open"]
}
```

### Protected unit, quotation and name

Show the accepted style change alongside independent refusals. The values, unit, quotation and proper name remain as supplied.

```json
{
  "source": ["## Results","The reading was recorded during the test.","The log lists 4 ms.","The status was \"ready now\".","The station was Alder Bay."],
  "candidate": ["## Results","We recorded the reading during the test.","The log lists 4 ms.","The status was \"ready now\".","The station was Alder Bay."],
  "edits": [["active-voice",2,"The reading was recorded during the test.","We recorded the reading during the test.","approved","Use active voice without changing the event."],["unit",3,"ms","s","declined","Changing the unit changes the measurement."],["quotation",4,"\"ready now\"","\"ready\"","declined","Do not shorten verbatim material."],["proper-name",5,"Alder Bay","Alder Cove","declined","Keep the recorded station name."]]
}
```

### Parallel wording and causal strength

The paired snapshots show both local wording changes. Preserve the association wording and defer the undefined term to the author.

```json
{
  "source": ["## Results","At the east desk, we observed a shift.","At the west desk, we observed a shift.","The shift accompanied the schedule change."],
  "candidate": ["## Results","We observed a shift at the east desk.","We observed a shift at the west desk.","The shift accompanied the schedule change."],
  "edits": [["east-word-order",2,"At the east desk, we observed a shift.","We observed a shift at the east desk.","approved","Use direct word order."],["west-word-order",3,"At the west desk, we observed a shift.","We observed a shift at the west desk.","approved","Match the parallel sentence."],["causal-strength",4,"accompanied","resulted from","declined","An association does not justify a causal upgrade."]],
  "query": [4,"shift","Does shift refer to an elapsed-time change or a staffing period?","open"]
}
```

### Citekey, confidence and author query

Pair the original with the revised passage. Do not change the citekey, turn tentative wording into certainty, or silently choose a referent for the ambiguous phrase.

```json
{
  "source": ["## Results","We found that the change may be a reset [@mock:counter].","The other reading was excluded."],
  "candidate": ["## Results","The change may be a reset [@mock:counter].","The other reading was excluded."],
  "edits": [["trim-reporting-frame",2,"We found that the","The","approved","Remove the redundant reporting frame."],["confidence",2,"may be","is","declined","Preserve the confidence qualifier."],["citekey",2,"[@mock:counter]","[@mock:other]","declined","Retain the supplied citekey."],["unconfirmed-referent",3,"other reading","evening reading","declined","The source does not specify which reading."]],
  "query": [3,"other reading","Which reading was excluded?","open"]
}
```

### Adequate paragraph stays untouched

Leave the first paragraph byte-identical. Remove only the empty reporting frame from the second. Compare reference keys and restrictions in both paragraphs after the cut.

```json
{
  "source": ["## Results","The comparison covers only the sampled desks [@mock:desks].","","It is worth mentioning here for the sake of completeness that the log covers only the morning checks [@mock:log]."],
  "candidate": ["## Results","The comparison covers only the sampled desks [@mock:desks].","","The log covers only the morning checks [@mock:log]."],
  "edits": [["cut-empty-frame",4,"It is worth mentioning here for the sake of completeness that the","The","approved","Cut the redundant reporting frame; retain the limit and citekey."]],
  "preserve": [[2,"only the sampled desks [@mock:desks]"],[4,"only the morning checks [@mock:log]"]]
}
```

<a id="review-narrative-evidence-coverage"></a>

## Keep the supported review narrative separate from provisional claims

Freeze the work IDs before drafting. Give each ID one access disposition, including works that contribute no usable passage. In the synthetic replay, an abstract can be held and pinned without qualifying as inspected full-text evidence.

| Frozen work ID | Verified fixture state | Narrative use |
| --- | --- | --- |
| `work-rill` | Held and inspected; line 2 has a recorded appraisal. | Supports only the declared description of the inspected tray. |
| `work-scree` | Abstract only; abstract bytes are pinned but no full-text passage was appraised. | Remains in the coverage record; cannot support the narrative. |
| `work-dell` | Inaccessible; no held snapshot. | Remains in the coverage record; cannot support the narrative. |

The supported narrative is: “In the inspected tray, 3 of 8 clay tiles split.” It links to `work-rill`, `Tray log, line 2`: “Three of eight clay tiles split in this tray.” The review binds the exact passage to the held source digest, locator, passage digest, and draft revision. “Half of the tiles split in every tray” stays in a separate provisional list. The abstract and inaccessible work cannot substantiate it, and the appraised passage describes only one tray.

### Replay in a checkout

From the repository root, run:

```sh
node --test test/research-claim-audit/review-narrative-evidence-coverage.test.mjs
```

The replay checks the frozen IDs against the mixed-source packet, checks the extracted excerpt against independently specified bytes, and passes it to the appraisal checker. The claim-coverage check then verifies the declared links: `tray-description` has `recorded-support` and `all-trays` has `review-needed` because both attempted links are `ineligible-evidence`. The overall claim worklist intentionally returns `not-ready`. Substituting a different passage in the same source revision makes the support declaration stale. The test passes when those limits are preserved, not when every assertion is supported.

All inputs and reviewer declarations are synthetic. This replay does not search for omitted works or claims, perform an independent appraisal or entailment review, or approve a manuscript. If the draft, held source, or appraised passage changes, reopen review for that revision rather than reusing the old declaration.

### Synchronized review scaffold

Build the narrative and table from a single frozen inclusion snapshot. Give each included study one row and keep the role-specific text, reporting field IDs and source locators. For a systematic review, pair eligibility and appraised synthesis with effect and appraisal rows. For a scoping review, pair scope and evidence mapping with concept and coverage rows. These fields do not replace a reporting standard, and inclusion alone does not make unappraised text evidence. Use the [outline handoff](#synthetic-example) for blocked claims.

In the [two-study replay](references.md#review-scaffold-build-both-outputs-from-one-inclusion-set), a carried-forward three-row table blocks the handoff: compare its declared count and actual row count with the newly generated narrative count. Equal counts alone cannot certify parity of the old and new sets. Flag identical text after whitespace normalization; inspect differently worded overlaps in purpose separately. No render was checked.

<a id="review-outline-evidence"></a>

## Check a review outline before drafting

Use this planning check when the input is review evidence and no new data collection is proposed. Declare both facts explicitly; the checker does not infer them from manuscript text. It does not select or check a proposal or empirical manuscript route.

From the manuscript-drafting skill directory, run:

```text
node scripts/check-review-outline-evidence.mjs review-evidence no-proposed-data-collection PLAN CLAIMS SOURCE [REVIEW]
```

Use the local `manuscript-plan` and optional `manuscript-plan-review` v1 records described in [the drafting skill](SKILL.md). The helper delegates their validation to `check-manuscript-plan.mjs`; the whole-file SHA-256 pins for `CLAIMS` and `SOURCE`, exact UTF-8 byte anchors, budget, owned open items, and optional approval of the exact `PLAN` bytes still apply. The helper does not edit any input or record an approval.

- Use canonical IDs `review-question`, `review-methods`, `appraisal`, `limitations`, `discussion`, and `conclusion` as applicable. Name each theme `theme-<id>`. Appraisal, limitations, and at least one theme must have separate slots. Titles are for readers: a proposal-only `data-collection` slot cannot become appraisal by changing its title.
- In theme claims, use `evidence` pins only for sources the reviewer has identified as primary support for those claims. Keep secondary context in a non-theme slot. If primary evidence is missing, leave `evidence` empty and use `open` to record an owner and reason. The claim and its theme's word allocation remain visible; the theme is `blocked`. The checker validates the recorded pins, not the source's role or claim support.
- Slots outside the review outline are reported in `excludedSectionIds`; they and displays assigned to them are omitted from the returned review outline. `submittedWords` counts the submitted plan's allocations; `allocatedWords` counts the review outline's allocations. Exclusions are blockers, not silent corrections: revise the plan and request approval for its new bytes.

### Synthetic example

A toy archive contains a primary record for Tray A and an inventory of the archive's coverage, but no primary record for Tray B. The outline assigns 120 words to Tray A, 100 to Tray B, and 40 to a separate limitations slot. The two placed displays are the Tray A table and an inventory table in limitations. Of the three seeded claims, only Tray B's is unsupported; `archive-reviewer` owns the open item. The inventory supports a statement about record coverage, not a claim about Tray B's contents. In the incomplete outline the checker selects `review`, reports missing appraisal, preserves Tray B's 100 words and blocked disposition, and leaves the outline `not-ready` even with a matching approval declaration.

#### Located support and bounded gap

Carry exact appraised passages into supporting themes; use the [narrative coverage example](#review-narrative-evidence-coverage) for the appraised “Three of eight clay tiles split in this tray” (Tray log, line 2). In the [mixed-depth outline replay](references.md#evidence-and-manuscript-preflight), the observed claim has `Results, line 2`. Preserve the bounded gap there: “The held Tray A record has no repeat count for that tray.” The other item's `Abstract, line 1` documents reading coverage, not the uninspected mechanism; leave that theme blocked with its owner. Neither record shows that the broader literature lacks evidence.

Exit 0 means `recorded-review-ready` for the supplied records, not authorization to draft or a scientific appraisal. Exit 1 means blockers remain or the input declarations do not select the review route. Use `other-evidence` or `proposed-data-collection` in the corresponding argument when either declaration does not hold. Exit 2 means the inputs could not be checked.

<a id="revision-bound-manuscript-preflight"></a>

## Rehearse revision-bound manuscript handoffs

From the repository checkout root, run:

```sh
node --test test/research-manuscript-drafting/scripts/check-revision-bound-manuscript-preflight.test.mjs
```

All examples are fictional. The helpers process in-memory inputs only and do not read paths, run a build or search, or authenticate a review. Use the outputs to route findings, not as approval to release a manuscript.

### Preflight a venue template change

Supply the selected profile's literal class name and held figure-name inventory. On the restricted fixture syntax (one unadorned `\documentclass{...}` or `\includegraphics{...}` directive per line), the preflight ties mismatches to the source digest and line. The corrected candidate has no findings against that inventory. The check does not resolve actual TeX dependencies, verify an installed class, validate the venue's live checklist, or inspect a figure or PDF.

The build observation remains **open**. If a build is separately authorized, preserve the exact corrected source revision, class bytes, build log and newly generated PDF; record their SHA-256 digests together and confirm the output belongs to that run. Do not use the static result or a prior PDF as a build receipt.

### Assemble pinned H3 sections in outline order

1. Retain an independently approved ordered manifest of section IDs, exact UTF-8 section digests, allowed citation keys and optional `includeTransition: true`. Do not regenerate pins from whatever text happens to be delivered.
2. Supply each section as a distinct `{id, text}` record. In the exercise the first line is an H3; `Comparison: ` and `Limitation: ` mark one line each. Use `[@key]` citations scoped to that section: two distinct allowed keys for comparison and at least one for limitation. Cite the exact evidence that supports the text, not merely two sources to satisfy the count. The test's paper and felt counts refer to the same fictional tray.
3. Resolve assembly findings (missing, excess, duplicate or stale sections), evidence findings (sparse claims or out-of-scope citations), and editing findings (such as `{{...}}`, `TODO` or `TBD` template markers) separately. A `reviewed` label clears none of these. Any changed section bytes require an updated pin and independent review. The helper withholds all draft output while any finding remains.
4. In this fixture the internal table is a single `Internal table: ` line and a transition is a single `Transition: ` line. Always omit the internal table; keep the transition only if opted in. On a clean assembly, role tags are removed and text is joined in outline order. The helper does not parse general Markdown, determine entailment or independently identify all boilerplate.

### Review a venue's concision request

Pin the source digest and declare the exact removable filler prefix and exact subgroup clause. Compare aligned source and candidate lines. An exact filler-only deletion passes this literal check; replacing `associated with` with `caused` and removing the subgroup limit are separate findings with line locators and both revision digests. Other changed lines are unclassified, not silently accepted. Perform a separate meaning and scope review before taking any edit into the manuscript.

### Draft the search Methods from a recorded execution ledger

Keep the planned database names and the dated execution ledger as separate pinned JSON texts. In the ledger, distinguish `executed` with a date from `not-run` with a null date; an absent row stays `unrecorded`, not `not-run` or a zero-result search. Render only the recorded executed searches as performed. Keep every omission alongside its plan pointer and, where available, its ledger pointer. Record each eligibility deviation with its date, before/after text and exact ledger pointer. The fixture checks the crosswalk against exact input digests; it does not corroborate the ledger or draft screening, appraisal or pooling methods.
