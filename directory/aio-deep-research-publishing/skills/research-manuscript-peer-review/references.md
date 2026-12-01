# research-manuscript-peer-review references

Worked examples and method guides for the research-manuscript-peer-review skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="applicability-and-critical-review-gate"></a>

## Applicability and critical review gate

Apply `manuscript-review-v1` to an exact draft and a complete set of reviewer judgments. A high numeric score is not a readiness decision: an open critical finding forces `revision-required` and `withheld` without changing the score. Use the gate on a bounded internal review, not as a verdict on publication readiness.

### Frozen rubric

Use the same anchors on every applicable criterion: **0** = absent or contradicted in the assessed passage; **1** = present but missing material detail; **2** = explicit and usable within the stated scope. Select the anchor by reading the located passage and its context. Do not use `0` for a criterion that does not apply.

| Criterion ID | Weight | Applies to | What to check |
| --- | ---: | --- | --- |
| `contribution` | 15 | Both | Identify the contribution and what it adds. |
| `framing` | 10 | Both | State the question and delimit its scope. |
| `reasoning` | 20 | Both | Give the inference or derivation and its assumptions. |
| `support` | 20 | Both | Link the claim to an observation, argument or proof. |
| `limitations` | 10 | Both | State where the claim may not hold. |
| `reporting` | 10 | Both | Define terms and make the result traceable in the draft. |
| `empirical-methods` | 10 | Empirical only | Describe sampling and observation procedures. |
| `data-access` | 5 | Empirical only | Specify the data location or a usable access process. |

This rubric distinguishes drafts with observations supporting claims (`empirical`) from drafts scoped to theoretical argument (`theoretical`). A proof counts toward reasoning and support; it is not empirical data. For a mixed draft, scope the review explicitly before choosing a kind; the gate cannot determine which kind applies. If the review is empirical and access is absent, score that absence against the data-access anchor rather than marking it inapplicable. An omitted applicable assessment is invalid for either kind.

Sum `score × weight` over applicable criteria and divide by `2 × sum(applicable weights)` to get the proportion. The high band starts at 85%, compared before rounding. For a theoretical draft, both empirical-only rows are returned as `inapplicable` with `score: null`; their weights contribute to neither the numerator nor the denominator. An open major or minor finding stays visible but does not trigger this specific critical gate.

### Review and replay

1. Record `rubricVersion`, then a `draft` object with `kind`, `lines` (the exact draft passages in order, one string per line), and `revision`. Compute `revision` as the lowercase SHA-256 hex digest of the UTF-8 bytes of JavaScript `JSON.stringify([kind, lines])`, or use the checker's exported `draftRevision(kind, lines)`.
2. Supply `assessments`, one `{ id, score, evidence }` per applicable criterion. An `evidence` locator is `{ revision, line, quote }`, with a one-based line number and the exact full line. Use the point in the draft where missing material would be expected when recording an absence.
3. Supply `findings` as `{ id, severity, state, closureCheck, evidence }` rows. Severity is `critical`, `major`, or `minor`; state is `open` or `closed`. Use `critical` for an issue that invalidates a core claim or otherwise makes readiness untenable. State an observable closure check. Keep a critical finding open until a reviewer checks the stated condition on the assessed revision; a `closed` row also requires `closureEvidence` in the same locator format. Do not delete an open finding to obtain a ready result.
4. Send the JSON worklist to [the bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-peer-review/scripts/check-applicability-and-critical-review-gate.mjs) on stdin. From the skill directory, for example, run `Get-Content -Raw worklist.json | node scripts/check-applicability-and-critical-review-gate.mjs` in PowerShell. The checker prints a JSON receipt and exits `0` for `ready` or `1` for `withheld`. Invalid input exits `2` with a diagnostic and no receipt.

The receipt keeps applicability, exact evidence, weighted score, open critical IDs, overall disposition and readiness separate. `high` / `ready` requires a score in the high band and no open critical finding; a lower score without blockers yields `below-high` / `withheld`. The checker validates supplied judgments and locators; it cannot detect an omitted finding, judge a proof, verify data access, or decide whether a closure quotation actually meets the closure check. Keep the reviewer judgments and prior revisions alongside the receipt.

### Bounded synthetic examples

- **Empirical fold-guide report:** the data-access passage identifies Appendix A, rows 1–12. All eight criteria apply; the limitation is mentioned but not explained, so it scores 1 and the others score 2. The result is 190/200 (95%). An open minor limitation finding does not block `high` / `ready`.
- **Theoretical two-state parity paper:** there is no sampling and no dataset, so empirical methods and data access are inapplicable. Reasoning scores 1 because the draft claims an equivalence but gives only the even-parity direction; the other five applicable criteria score 2. The score is 150/170 (about 88.24%). The open critical finding for the missing converse still yields `revision-required` / `withheld`. The closure check is to narrow the claim to the proved direction or supply the missing proof.

<a id="causal-wording-and-methods-alignment"></a>

## Causal wording and methods alignment

Use this crosswalk during an internal manuscript review, after the body and supporting records are available. Work from an exact revision. Record a locator for each side of a discrepancy and a check for the next revision; a proposed rewrite is not verification. If a required record is missing, leave the corresponding check open.

| Review pass | Read together | What to retain or withhold |
| --- | --- | --- |
| Identification | Design memo, Methods, estimator comparison rows | Align target population, comparison eligibility, outcome definition, time window and assumptions. If the fitted comparison violates eligibility, name the likely bias and withhold causal interpretation pending a rerun or a justified new design. |
| Results and robustness | Methods, Results, baseline and sensitivity rows | Spell out the estimand; keep point estimate, unit and interval together. A restricted sample is a separate comparison, not a same-target robustness conclusion. |
| Magnitude and replication | Estimate, uncertainty, practical benchmark and replication note | A narrow interval excluding zero does not make an effect large. Match outcome and measurement before calling a result a replication. |
| Introduction and abstract | Completed body, nearest supplied study and supplied venue policy | Do not promise a wider target than the body estimates or claim a shared method as novel. Count the abstract under the supplied policy's convention; do not infer policy currency. |
| Methods-paper coverage | Theorem target, assumptions and simulation metric | Match the estimand, conditioning and nominal level before reporting simulation performance as evidence for the theorem. A match alone does not validate a performance claim. |

### Fixed fictional review

From this skill directory, run `node scripts/check-causal-wording-and-methods-alignment.mjs` to replay the located findings below. The checker uses only the embedded records, not manuscript prose or external data. It does not fit an estimator, verify assumptions, test a mechanism, validate a theorem, or establish actual venue rules or review outcomes.

```review-fixture.json
{
  "revision": "hold-desk-review-r1",
  "draft.Abstract": "We estimate the population effect of desk timers on pickup and introduce a new matched comparison method for branch studies.",
  "draft.Introduction": {"estimand": "ATE", "population": "all branches", "novelMethod": "matched branch difference-in-differences"},
  "draft.Body": {"status": "complete", "estimand": "ATT", "population": "matched adopting branches", "method": "matched branch difference-in-differences", "setting": "hold-desk pickup"},
  "design.Memo": {"estimand": "ATT", "population": "matched adopting branches", "outcome": "share of holds picked up within seven days", "unit": "percentage points", "window": "first month after adoption", "eligibleComparators": ["not-yet-adopting", "never-adopting"], "assumptions": ["parallel untreated trends", "no anticipation", "no spillovers", "stable measurement"]},
  "draft.Methods": {"estimand": "ATT", "population": "matched adopting branches", "outcome": "share of holds picked up within seven days", "unit": "percentage points", "assumptions": ["parallel untreated trends", "no anticipation", "no spillovers", "stable measurement"]},
  "analysis.Estimator": {"comparator": "already-adopting", "window": "first month after adoption"},
  "draft.Results": {"estimand": "ATE", "mechanismClaim": "Reminders explain the change.", "robustnessClaim": "The restricted run confirms the same estimand."},
  "analysis.Table1.main": {"sample": "all matched adopters", "n": 40, "estimate": 0.8, "unit": "percentage points", "level": 95, "interval": [-0.4, 2]},
  "analysis.Table1.restricted": {"sample": "matched weekday-only adopters", "n": 18, "estimate": 0.7, "unit": "percentage points", "level": 95, "interval": [-0.6, 2]},
  "analysis.Table2.secondary": {"outcome": "share of holds picked up within seven days", "estimate": 0.2, "unit": "percentage points", "level": 95, "interval": [0.1, 0.3]},
  "draft.SecondaryResults": {"magnitudeClaim": "large"},
  "design.PracticalBenchmark": {"minimum": 2, "unit": "percentage points"},
  "analysis.ReplicationNote": {"outcome": "share of holds renewed within seven days", "claim": "direct replication"},
  "analysis.MechanismChecks": {"performed": []},
  "nearestStudy.Methods": {"method": "matched branch difference-in-differences", "setting": "returns desk"},
  "suppliedPolicy.AbstractRule": {"maxWords": 18, "countRule": "whitespace-separated tokens"},
  "methodsAppendix.Theorem1": {"target": "population effect", "conditioning": "none", "nominalCoverage": 95, "assumptions": "independent draws from the target population"},
  "methodsAppendix.SimulationMetric": {"target": "conditional effect", "conditioning": "fixed branch-size stratum", "nominalCoverage": 95}
}
```

<a id="criteria-crosswalk-and-merged-survey-preflight"></a>

## Fixed-packet manuscript review

Replay a fictional manuscript review with the bundled checker:

```sh
node skills/research-manuscript-peer-review/scripts/check-criteria-crosswalk-and-merged-survey-preflight.mjs
```

The checker reads no external inputs. It emits an evidence-only receipt with exact artifact, heading, excerpt and SHA-256 locators. For this fixture the hashes cover UTF-8 JSON serializations in fixture key order; they are not hashes of external manuscripts. This example is not peer review, venue policy, scientific support, submission, or approval. No analysis is rerun.

### Criteria crosswalk

Use a versioned checklist appropriate to the draft. For each item distinguish **present**, **missing**, **unclear**, and **inapplicable**. Point to the scope statement when justifying an inapplicable item. For a missing item cite the inspected section, not an invented passage. If a disclosure is found only in a supplement, record it there without implying it is in the manuscript. Rank actionable repairs and keep critical omissions visible.

The original fictional venue-year checklist is supplied by the fixed packet. Its reviewed rows locate the seed policy, missing code route and units, supplement-only disclosure, missing source dates, unclear eligibility threshold and inapplicable physical calibration. The screening receipt independently reconciles `10 − 4 = 6`; the figure shows `7`. The checker compares the manuscript digest when deciding whether to reuse a receipt. An edit makes the old receipt stale, even if the edited section did not own the finding. No independently authorized checklist excerpt is supplied; do not substitute the fictional checklist for one.

### Merged survey preflight

Compare the merged definitions with the frozen taxonomy and the exhibit headings with the outline. Route the definition conflict to the taxonomy editor, the placeholder row to the table curator, the missing table to the exhibit editor and the template note to the discussion editor. The receipt preserves both sides of each comparison where present, the exact owners and matching before/after input digests. It does not edit or resolve the findings. Its exact-string and marker checks apply only to this fixture.

### Simulated critique round

Preserve both labeled simulated perspectives verbatim, including dissent. A simulated reader is not a reviewer of record. A separate human disposition must bind to the current manuscript and round; a missing or stale record keeps approval withheld. A structural match alone does not authenticate a person or establish approval. No human disposition is present in this packet.

<a id="econometric-and-computational-review"></a>

## Econometric and computational manuscript review

Use this local profile when the manuscript's headline goes beyond its design or evaluation. Start with an exact draft revision and the supplied analysis outputs, design notes, and venue constraints. Keep observations, missing comparisons, and decisions separate. An open finding needs a locus, a consequence, and an observable next check.

### Econometric review

1. Trace the estimating equation to the reported table. Reconcile indices, legends, and units; separately record omitted identifying assumptions and the consequence for the estimand. Put identification or inference blockers ahead of notation fixes.
2. Compare the unit of assignment with the level used for uncertainty. Record numerical reproduction separately from any causal assessment. Retain the estimate and replay locators alongside the pre-trend diagnostic; neither numerical agreement nor one lead alone establishes identification.
3. Record mock desk fit separately from the referee's measurement and identification checks. Show what would change a conditional internal recommendation. A fit decision is not a scientific clearance or a venue decision.
4. Trace the mechanism and sensitivity arguments to separate exact outputs. An exploratory association does not establish mediation; a sign reversal bounds the directional claim to the specification that produced it.

In the fictional district library pilot, the four-cell contrast yields 4 as reported in Table 2, while the lead in Fig. 1 is adverse and school assignment is paired with student-level uncertainty. The causal interpretation remains unsupported. The mock desk finds topical fit; measurement and first-stage concerns independently require revision.

### Computational review

Bind each headline claim to the exact table and the conditions actually reported there. Distinguish end-to-end matched-workload evidence, a scale sweep (vary resources), a load sweep (vary offered load at fixed resources), and an ablation (vary one design factor). Do not turn a latency difference on changed request mixes into a speedup. Budget space for each required comparison under the supplied cap; keep unrun comparisons visible rather than inventing results or dropping gaps to make the plan fit.

The companion queue manuscript reports one low-load condition and one worker configuration per arm. Baseline and candidate request mixes differ. The proposed six-page plan uses four pages outside evaluation and half a page for each of the four unrun comparisons. In the supplement, the three-seed mean lacks dispersion, the ledger omits seed 17, the claimed ablation has no results, compute is unknown, and the README pointer does not identify the exact run artifacts. Record each gap against its own locator. Request a direct run-manifest/output link pinned to a revision and digest; do not infer an artifact identity from a generic pointer.

### Local replay

From the source checkout root:

```sh
node skills/research-manuscript-peer-review/scripts/check-econometric-and-computational-review.mjs
node --test test/research-manuscript-peer-review/scripts/check-econometric-and-computational-review.test.mjs
```

The replay pins `fictional-district-library-pilot-r1` and uses original synthetic records only. Tests preserve separate original and consolidated observations. The checker does not run experiments, authenticate an artifact link, verify any human decision, or assess submission readiness.

<a id="editorial-sample-chapter-triage-and-referee-drafts"></a>

## Local manuscript review gates

Use these checks on fictional local records. They record what a bounded review observed, not whether anyone approved a manuscript or whether it is ready to submit.

From the source checkout root, run the focused replays and neighboring fixtures with `node --test test/research-manuscript-peer-review/editorial-sample-chapter-triage-and-referee-drafts.test.mjs test/research-manuscript-peer-review/scripts/check-frozen-draft-panel-and-econometric-handoff.test.mjs test/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.test.mjs test/research-revision-verification/manuscript-review-closure.test.mjs`.

### Editorial samples and full drafts

- Declare the inventory, strata, ordered sample IDs, strict major-error threshold and critical-stop rule before inspection. The initial plan covers every type. Report per-type reviewed/total counts and actual sampled IDs. Two major errors exceed a threshold of one and request an expanded review; they do not review anything else. A critical poster finding stops immediately, including before a still-planned lay summary. Mark every unevaluated ID `unreviewed`.
- For chapter reconciliation, compare the outcome definitions across chapters and check each required synthesis slot. The fixture uses explicit `Outcome:` and `Synthesis:` lines, with `[missing]` to record an inspected empty slot. Retain exact chapter, line, quote and content digest. A repaired chapter export stays open until a current record covers both checks; it does not replace the separate full-draft review.
- Freeze the draft before collecting independent first looks. Keep both original reports, their finding IDs and source passages. Reconcile related IDs without erasing a material disagreement. In the separate packet replay, an absent comparison, a missing first look and a stale first look each block the handoff. The repaired bytes require a new first look before reconciliation; a remaining material issue still stays open.

### Rapid triage and confidential drafts

- Rapid triage ranks supplied, line-anchored credibility observations only. Address identification and unsupported mechanisms before measurement or precision, with at most three actions. A sound contribution statement is not evidence of novelty. Exclude novelty and mechanics; record novelty search and full review as unperformed.
- For confidential referee drafts, follow the [shared mock invitation and draft rules](#gate-a-mock-invitation-before-reading-an-attachment). Unlike the fixed-attachment replay, `separateRefereeDrafts` takes a callback returning a supplied fictional review: `draft`, `findings`, and a separate `editorDisclosure`. Supply distinct finding IDs, severity, exact draft line and quote, author-safe concern text, and an optional remedy. The editor recommendation requests revision and cites the major finding IDs when present; otherwise it requests clarification and cites the supplied finding IDs.

### Fixture scope

The acceptance prompts use source metadata only; the fixtures are local and fictional. No upstream body was used.

<a id="frozen-draft-panel-and-econometric-handoff"></a>

## Frozen manuscript review rehearsal

This fixed, fictional internal review uses a text export with page markers, one prior revision and one repaired candidate, a synthetic comparison contribution and a set of declared review events. It is not a real manuscript review, submission, editorial decision, scientific result or release. The checker uses only bundled fixture bytes; it does not open a PDF, OCR a scan, use a venue site, or verify reviewer identity, timing, independence or the truth of a finding.

From this skill directory, run `node scripts/check-frozen-draft-panel-and-econometric-handoff.mjs` with a trusted local Node.js. The command takes no input, writes a JSON receipt to stdout and does not contact providers. A successful run means the rehearsal produced a receipt, not that the draft was cleared.

### Adjudicate on a frozen draft

1. Freeze the draft and list expected sources and sections. On this fixture, Methods, Results and Appendix have locations on pages 1–3. The separately expected Supplement is unavailable; an extracted Appendix heading does not imply the sensitivity table exists.
2. Record separate first looks against the frozen bytes before disclosing earlier findings. Keep each report's original finding IDs and methods assessment. Here `r-alpha` and `r-beta` disagree on methods; their scores 0 and 2 are retained, not averaged. `r-gamma` follows disclosure, so its report is non-independent. Retain its distinct estimand concern `f-07` on its own evidence.
3. Validate each quote against its pinned source before deciding whether to merge it. `f-01` is the canonical inference concern; `f-02` and `f-03` merge into it. `f-05` is rejected because it quotes the earlier revision; `f-06` is unverified because the Supplement is unavailable. This register is not a later fix-verification record.
4. Build the section and severity views from the canonical IDs, preserving the section links contributed by duplicates. `f-01` spans Methods and Results but has one severity. The distinct Appendix blocker is `f-04`. The disposition is provisional and the methods assessment remains uncertain until the open conditions are addressed.

### Review the estimand, inference and timing separately

- Compare the estimand in Methods line 3, the weighted mean implementation at analysis line 1, and the equal-weight assumption at derivation line 1. Require either an implementation consistent with equal student weights or a revised estimand and derivation consistent with the weights actually used. Then require a rerun.
- Compare the assignment in Methods line 4 with the uncertainty in Results line 8. A school receives one assignment; treating students as independent assignment units cannot establish design-aligned uncertainty. Request a result based on the documented school assignment scheme that accounts for the small number of schools, or report a descriptive contrast without causal clearance. The bundled weighted and unweighted arithmetic both match the advertised 6-point contrast; this does not resolve either objection.
- Rank the staggered-adoption fixed-effects objection as major, below the inference blocker. Ask for cohort-by-time effects using not-yet-treated schools where possible, and mark comparisons that have no eligible control cohort. The arithmetic replay is not a fixed-effects rerun or an identification check.

### Check the full-draft handoff before reconciliation

For the fictional venue rule, verify that Results contains the mandatory early-versus-later comparison. Confirm that the assembler had the full original worker reply, not just a summary, and account for failed assignments. On the original draft, the comparison and reply are absent and the final review references earlier bytes. Each is enough to withhold readiness.

On the repaired draft, check the restored comparison and the full reply. Require a distinct final-reader label to record located findings on the full candidate before audit disclosure, then reconcile those finding IDs against the separately pinned audit on the same draft. A stale review, self-review, empty first-look findings or out-of-order record cannot stand in. The repaired fixture records reconciliation but keeps its Appendix finding open and delivery withheld. The event order is a rehearsal of the check, not proof of real isolation, access or delivery.

<a id="frozen-draft-qa-and-mock-referee-packets"></a>

## Frozen-draft QA and mock referee packets

Use this local R35 replay before handing off findings or proposed edits. It contains one original fictional draft; it is not a checker for arbitrary files or an authorization mechanism for real invitations. It is not manuscript submission, peer review, scientific support, or release evidence.

### Review the frozen text before proposing edits

1. Freeze the source bytes and record their SHA-256. Anchor each finding to a paragraph ID where present, one-based line and column, and exact quoted span with a zero-based UTF-8 byte range. For mismatches, record both the affected span and the comparison span.
2. Review technical terminology, first use and later expansions of abbreviations, references and delimiters, table-note notation, and claim qualifications. In this replay, distinguish restoring the defined term from choosing between two conflicting expansions. Treat the table note’s redefinition of the equation symbol as a meaning mismatch, not a style fix. Keep the minor wording suggestion separate.
3. Locate the literal `Equation ??` placeholder in the source and the equation with no matching label. Record the orphaned math opener as **source-observed/compiler-unconfirmed**. Neither observation establishes what a rendered page looks like. No TeX compiler is used in this replay.
4. Keep proposals separate from verification on a later preview. The toy preview restores the defined term, pairs the equation reference with a label, and applies the cosmetic change; it leaves the equation body and the definition untouched. Decline the unsupported `may reduce` → `does reduce` edit. Verify the preview against its frozen source and declared decisions; a stronger candidate with unchanged math must still fail. A passing byte-level receipt does not resolve the abbreviation conflict, symbol mismatch, or unconfirmed delimiter, and does not validate the claim.

### Gate a mock invitation before reading an attachment

- Check invitation metadata before invoking any reader, even if the attachment is still unchecked. Only `fictional-local` scope and `aiProcessingPermitted: true` (a boolean) pass. The mock field does not establish real authorization. Never open or summarize a real attachment to decide whether processing is permitted.
- Keep the author and confidential editor drafts separate. Give authors located, author-safe findings and any requested remedy. Keep the disclosure and unsigned recommendation editor-only. Use finding IDs to tie the recommendation to the evidence without copying confidential material into the author draft.
- Return unsent local drafts only. These replays do not render real attachments or transmit anything to a venue, author, editor, or provider.

For this fixed replay, `draftMockRefereePackets` accepts only the original fictional draft from the permitted callback, not a supplied review packet. Both drafts carry the same located `METHOD-1` finding and clarification request. The editor's recommendation cites that ID.

### Local replay

From the repository root, with a trusted preinstalled Node runtime and a disposable offline temporary directory selected, run `node --test test/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.test.mjs`. The [fixture helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.mjs) exports the fixed `draft`, `reviewFrozenDraft`, and `draftMockRefereePackets`. The tests check exact source anchors, run the existing read-only copyedit verifier on the fictional previews, and observe whether the attachment reader runs. No installation, compiling, or external transmission is needed.

<a id="frozen-review-objection-exchange-and-readiness-worklist"></a>

## Frozen manuscript review

Use the same frozen draft across passes. First forecast objections and record replies and independent interpretations; then inspect computational reporting and the document handoff. An eligible reply is not a verified scientific judgment. The records below are fictional; they represent no real reviewers, submissions, or approvals.

### Objections and responses

- Freeze the revision and anchor each ground to a passage and the comparison it requires. Use [per-ground replay](#per-ground-objection-replay) for partial replies and [version/comparison replay](#objection-confidence-trace) to exclude a later revision or unrelated evidence without deleting the citation.
- Rank objections by impact (3 = changes central inference, 2 = changes estimate, 1 = local limitation); prefer feasible checks at equal impact. Allocate only the available checks, preserving the result that would answer each objection. Proposal is not performance.
- Retain the first answer even if its cohort is wrong. Link the follow-up to the answer and the correction to the follow-up under the original ground ID. Record the exact outstanding comparison for a ground with no responsive reply. The replay compares supplied tags; a reviewer must inspect the cited evidence and judge adequacy separately.
- Collect initial interpretations separately before participants see one another's views or receive feedback; record intake order. For a change, record the prior view, source locator, new view and reason. Preserve dissent. Pause only with a reason and a condition for restarting. The replay checks chronology, not actual independence.

### Reporting and handoff

- Compare expected and reported seeds; log uncertainty separately. Check baselines, ablation and resource reporting independently. For a blind review, inspect the artifact label or path as supplied; do not open it to identify the authors. An identifying artifact link is not a statistical defect.
- Under a page cap, tie each architecture question to its required comparison and workload before assigning evaluation space. Keep unrelated throughput tests as context, not support. If a comparison uses another workload, record the discrepancy and unsupported claim. Reserve evaluation space only for matched comparisons; the plan does not establish evidence adequacy or layout.
- Give the intended reader only the frozen draft and a question. Record the missing answer and paragraph before revealing the author memo. The replay checks a literal labeled paragraph, not free prose comprehension. In an actual review, ask the reader to cite the answer they found without prompting them with the author answer.
- Point a missing section to its insertion anchor, record any visible placeholder, and return stale claim judgments for fresh review of the current revision. None is evidence about authorship; none grants readiness.

### Fictional sorting-room fixture

The arrays use one-based paragraph positions. `artifact:mixed-tally` is a weekend aggregate; `artifact:weekday-recount` is a blinded recount of the full weekday tally without duplicate counts. The weekday assignment log is unavailable. Scope and comparison tags are supplied by the fictional reviewer, not inferred by the checker.

```json
{
  "revision": "v1",
  "draft": [
    "P1 Methods: we compare sorting performance with and without colored tokens.",
    "P2 Runs: the layout classifier reports seeds 11 and 23 as point estimates.",
    "P3 Results: the reported gain is a within-room association from weekday teams.",
    "P4 Component evidence: neither a color-cue ablation nor its result is reported.",
    "P5 Resources: [TODO]",
    "P6 Artifact: https://example.invalid/fable-amber-author/token-layout",
    "P7 Claim: the queue architecture scales across room sizes."
  ],
  "grounds": [
    {"id":"measurement","cohort":"weekday","impact":2,"feasible":true,"comparison":"blind-recount","answerIf":"A blinded recount of the full weekday ledger reproduces the total without duplicate tokens."},
    {"id":"confounding","cohort":"weekday","impact":3,"feasible":false,"comparison":"balanced-issuance","answerIf":"Dated weekday assignment precedes the speed change and is independent of pre-issuance speed for comparable teams."}
  ],
  "events": [
    {"kind":"answer","id":"reply-1","ground":"measurement","parent":"measurement","cohort":"weekend","comparison":"blind-recount","evidence":"artifact:mixed-tally","note":"The weekend tally balances."},
    {"kind":"follow-up","id":"question-2","ground":"measurement","parent":"reply-1","comparison":"blind-recount","note":"Please give the weekday recount for the original teams, not the weekend total."},
    {"kind":"correction","id":"reply-2","ground":"measurement","parent":"question-2","cohort":"weekday","comparison":"blind-recount","evidence":"artifact:weekday-recount","note":"The blinded full weekday recount reproduces the total without duplicates."},
    {"kind":"follow-up","id":"question-3","ground":"measurement","parent":"reply-2","comparison":"row-reconciliation","note":"Supply the mapping from recounted weekday rows to the manuscript aggregate."}
  ],
  "interpretations": [
    {"kind":"initial","id":"reader-a","view":"causal","reason":"Initially read the gain as caused by token assignment."},
    {"kind":"initial","id":"reader-b","view":"reject-comparison","reason":"Cannot tell how weekday assignments were made; would not credit the comparison."},
    {"kind":"source-check","id":"reader-a","view":"association-only","at":3,"reason":"P3 restricts the observation to an association within the weekday room, so withdraw the causal interpretation."}
  ],
  "evidenceLimit": {"reason":"No weekday assignment log was supplied; the draft scope check cannot settle the residual disagreement.","resumeWith":"Inspect timestamped assignments and pre-issuance speeds for comparable original weekday teams."},
  "ml": {"runsAt":2,"expectedSeeds":[11,23,47],"reportedSeeds":[11,23],"reportedUncertainty":false,"ablationAt":4,"ablation":"missing","computeAt":5,"compute":"unknown","linkAt":6,"blind":true,"identifyingLink":true},
  "plan": {"cap":6,"reserved":4,"questions":[{"id":"batching","comparison":"batch-vs-sync-latency","workload":"weekday-standard","pages":1},{"id":"queue-scalability","comparison":"queue-vs-single-worker-throughput-curve","workload":"weekday-standard","pages":1}]},
  "latency": {"comparison":"batch-vs-sync-latency","workload":"weekday-standard"},
  "unrelatedTrial": {"comparison":"label-printing-throughput","workload":"weekday-standard"},
  "changedWorkloadTrial": {"comparison":"queue-vs-single-worker-throughput-curve","workload":"weekend-mini"},
  "readerPrompt": {"question":"Which teams form the comparison group?","at":1,"label":"Comparison group:"},
  "memo": {"id":"author-note-a","answer":"Only the weekday teams using plain trays form the comparison group."},
  "sections": [{"id":"methods","at":1},{"id":"results","at":3}],
  "placeholderAt":5,
  "claim": {"at":7,"revision":"v0"}
}
```

From the source checkout, run `node --test test/research-manuscript-peer-review/scripts/check-frozen-review-objection-exchange-and-readiness-worklist.test.mjs test/research-manuscript-peer-review/scripts/check-objection-confidence-trace.test.mjs test/research-manuscript-peer-review/scripts/check-per-ground-objection-replay.test.mjs`. The fixture tests call the [local review functions](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-peer-review/scripts/check-frozen-review-objection-exchange-and-readiness-worklist.mjs) directly. No links are followed and no external artifact is accessed.

<a id="manuscript-exhibit-coverage-and-lesson-sequence"></a>

## Review exhibits, coverage, mechanics, and lesson sequence

Pin the exact revision of each artifact before transcribing observations. Keep the inventory of expected pages and exhibits separate from what you actually read. A locator should let the owner find the evidence on that revision; when comparing two artifacts, keep both locators and both revisions. This is a scoped internal check, not a peer review, submission, or scientific verdict.

### Manuscript pass

- Compare the number **and** the endpoint at the abstract and table locators. Equal values do not reconcile different events or time points. Compare the supplement cohort with the current cohort for the same population; call it stale only when revision evidence establishes which is older. Check whether the table identifies the denominator.
- Start from each observed Results callout and reconcile its target against the legend. Distinguish a missing panel from a panel that exists but does not carry the quoted observation. Also go in the other direction: an exhibit with no callout is an orphan, while a callout with no exhibit is unresolved. If relevant prose is unread, treat apparent orphans as provisional. A verified text match does not verify the rendering; record rendering as `unchecked` if it was not inspected.
- Read in document order to locate a first abbreviation use and its expansion. Quote the supplied house-style rule alongside the offending text and locator. Do not infer a similarity verdict from this pass.
- Keep severity and requested author follow-up separate from the author's actual decision. Use paired, revision-bound locators and retest any correction against the new revision.

### PDF coverage gate

Record the one-based physical page independently from the printed label read from that page. Never infer the printed label for an unread page. Pair a suspect table reference with the actual table title, using both locators where observed. If an expected page could not be read in the scoped pass, keep it `unchecked`, mark coverage incomplete, and withhold review completion. No extracted text does not prove a page is visually blank or that OCR would fail.

### Adjacent lessons

Pin both lesson revisions and inspect slides in teaching order. Compare symbols for the same concept, then check whether the learner has every input to solve each exercise at the point it is assigned. Use the exercise and later definition locators for a late prerequisite; do not conflate that with a symbol never defined. Rank exercise blockers before notation-only discontinuities, and retest after moving or defining the prerequisite.

### Bounded reproduction

From the repository root: `node --test test/research-manuscript-peer-review/scripts/check-manuscript-exhibit-coverage-and-lesson-sequence.test.mjs`. The checker takes structured, pinned observations rather than extracting them from an arbitrary draft, figure, or lesson. The separate PDF test uses an original fixed three-page PDF and the repository's native text page extractor. It skips unless `AIO_TEST_PDFINFO` and `AIO_TEST_PDFTOTEXT` explicitly name trusted, preinstalled executables by absolute path and `AIO_BUNDLE_SCRATCH` names an absolute disposable scratch directory. Run that check offline. A skip supplies no PDF observation. The test does not perform OCR, inspect figure rendering, or assess similarity.

<a id="multi-role-review-panel"></a>

## Run a multi-role review panel

One reviewer tends to see the problems their training prepares them to see. A panel of separated roles covers more ground, as long as the roles stay independent until synthesis.

### Roles

| Role | Reviews | Does not review |
|---|---|---|
| Editor | Fit to venue scope and audience, contribution size, overall readiness | Statistical detail |
| Methodology reviewer | Design, measurement, analysis, reproducibility, reporting checklist | Writing style |
| Domain reviewer | Correctness against the field's knowledge, closest prior work, novelty | Venue fit |
| Perspective reviewer | Value to a neighboring audience: practitioners, another discipline, or affected groups | Technical correctness |
| Adversarial reviewer | The strongest counter-argument (see `research-adversarial-review`) | Balanced assessment |

Adjust the roles to the venue; keep at least three, including one adversarial role.

### Procedure

1. **Freeze the artifact** at one revision for the whole panel.
2. **Give each role its brief** (scope, criteria, severity norm) and run the roles independently. No role sees another's findings before submitting its own.
3. **Collect findings** in one table: role, locator, finding, severity, resolution path.
4. **Synthesize.** Merge duplicate findings and keep every role that raised them. Where roles disagree, record both positions and the evidence each relies on; do not average them away. Rank findings by severity, then by how many roles raised them.
5. **Decide per finding** (author owners): accept and revise, rebut with evidence, or defer with a reason. The editorial summary states the overall recommendation and the findings that drive it.

### Output

A panel record with: the artifact revision, each role's brief and independent findings, the merged table with disagreements kept, the editorial summary, and the per-finding decisions. Revisions are verified later by `research-revision-verification`.

<a id="objection-confidence-trace"></a>

## Manuscript objection, promise and rigor review

Use this bounded internal review after checking artifact structure. Freeze the draft and artifact set. Start with a manuscript-only objection pass: record the strongest supported point, the inference it does **not** establish, and one strong alternative explanation split into separately testable grounds. Keep author history and prior replies out of that pass. Then collect a separate response tied to the same draft and grounds. Have a reviewer who did not draft either side adjudicate the exchange when available; if roles were not independent, say so. Do not infer a strong objection, a valid comparison or reviewer independence from a successful replay.

For each reply, retain its evidence locator, assessed revision, comparison and limitation. Record `answered` only for decisive evidence within the ground's scope, `qualified` for relevant but limited evidence, and `unresolved` for missing or ineligible evidence. Neither a later-revision result nor an exact quote from an unrelated test answers the frozen objection. Leave the overall verdict `conditional` while any ground is qualified or unresolved. Carry dissent forward. Record what changed in each round and why; a repeated result is not new support. Stop when each ground has a decisive same-revision comparison, or pause at a documented evidence/access limit with remaining grounds still open. No-change alone does not prove saturation.

### Fictional bounded replay

All passages, reviews, access declarations and evidence below are invented examples, not actual peer review, scientific support, submission or release. The example models distinct critique, reply and adjudication records as a handoff, not separate people or sessions that actually performed work. The sample objection and promise pass use only v1 without prior author context; the sample defense and adjudication use the supplied artifact evidence. No appendix or author history is available. Locators such as `draft v1:7` and `artifacts:3` mean one-based entries in the corresponding arrays below. The replay receipt binds those locators to the supplied JSON bytes by SHA-256.

The strongest supported point is the within-room association of −2 minutes (`draft v1:6` → `artifacts:1`). Preserve it; challenge “the tokens caused quicker sorting” at `draft v1:7`. Its warrant assumes that issuance preceded changes in sorting speed. The rival explanation is that already-fast teams were issued tokens sooner. A plausible defense is timestamped assignment preceding the change, with comparable baseline teams and assignment independent of their prior speed. The two-roster pilot in `artifacts:5` addresses only the recorded order in two rosters, not independent assignment across the original teams. The needed comparison remains part of the open ground.

The following fixture uses one frozen draft, three grounds and three rounds. R1's measurement reply has a decisive duplicate-tally control. Its timing replies cite both an unrelated placebo and a timing result limited to v2. R2 repeats R1; R3 adds the limited v1 timing comparison. The third ground (transport) has no reply. A two-ground view uses only measurement and timing, so the only eligible R1 reply closes measurement while timing remains unanswered.

```json
{
  "revision": "v1",
  "draft": [
    "We report the within-room association between colored tokens and sorting time.",
    "The gain holds across all sorting rooms.",
    "Appendix A gives the full allocation log.",
    "The success cutoff of 3 minutes was confirmatory.",
    "The out-of-room result is 5 minutes (run alpha).",
    "Within this room tokens were associated with sorting times 2 minutes shorter (run alpha).",
    "The tokens caused quicker sorting."
  ],
  "artifacts": [
    "Run alpha: within-room association -2 minutes; no out-of-room run.",
    "Notebook: inspected the outcome before choosing the 3-minute cutoff.",
    "Run beta: out-of-room 5 minutes; pilot only.",
    "Blinded recount of the full v1 ledger reproduces the tally without duplicate tokens.",
    "v1 timing pilot: issuance precedes the change in two dated rosters only; original assignment balance not tested.",
    "Placebo: paper color has no association with box weight.",
    "v2 revised roster: issuance precedes the change in all revised teams."
  ],
  "grounds": [
    { "id": "tally", "draftLine": 6, "objection": "A duplicate count may inflate the estimate.", "comparison": "blind-recount", "need": "Reproduce the full v1 tally in a blinded recount with no duplicate tokens." },
    { "id": "timing", "draftLine": 7, "objection": "Already-fast teams may have received tokens sooner.", "comparison": "assignment-timing", "need": "Compare original v1 teams using timestamped issuance and pre-issuance speed, with assignment independent of baseline speed." },
    { "id": "transport", "draftLine": 2, "objection": "One room does not establish the effect across rooms.", "comparison": "cross-room", "need": "Measure the same comparison in the promised rooms with comparable protocols." }
  ],
  "replies": [
    { "id": "recount", "ground": "tally", "revision": "v1", "comparison": "blind-recount", "line": 4, "strength": "decisive", "basis": "The complete blinded recount reproduced the original tally without duplicates." },
    { "id": "placebo", "ground": "timing", "revision": "v1", "comparison": "box-weight", "line": 6, "strength": "decisive", "basis": "The reply offers a null association for box weight instead of testing issuance timing." },
    { "id": "revised", "ground": "timing", "revision": "v2", "comparison": "assignment-timing", "line": 7, "strength": "decisive", "basis": "This comparison concerns only the revised roster." },
    { "id": "pilot", "ground": "timing", "revision": "v1", "comparison": "assignment-timing", "line": 5, "strength": "limited", "basis": "Two roster timestamps weaken the timing objection locally; assignment remains untested." }
  ],
  "rounds": [["recount", "placebo", "revised"], ["recount", "placebo", "revised"], ["recount", "placebo", "revised", "pilot"]]
}
```

Use [the bundled replay](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-peer-review/scripts/check-objection-confidence-trace.mjs) to check the recorded revision/comparison tags and produce the confidence trace. Save just the JSON block as UTF-8 and pass it on stdin (`node scripts/check-objection-confidence-trace.mjs` from the skill directory). Option `--two-grounds` selects the first two grounds from the same packet. The checker consumes reviewer-supplied tags and strengths; it does not parse prose, establish relevance, authenticate artifact provenance or check causality. Check those judgments before replay. It uses a cumulative, non-contradictory evidence model; if later evidence disputes an earlier result, stop and reassess rather than appending it as stronger support.

### Promise coverage

Review commitments against delivered passages within the supplied manuscript. Mark `overstated` only when the accessible text supports a narrower claim; mark `unchecked` rather than undelivered when the place that could satisfy the promise cannot be inspected. Record prior author-context access before interpreting the coverage.

| Promise | Delivery locator | Disposition |
| --- | --- | --- |
| Within-room association, draft v1:1 | Draft v1:6; artifacts:1 | Fulfilled within the stated scope. |
| All rooms, draft v1:2 | Draft v1:6; artifacts:1,3 | Overstated: main run covers one room and the only out-of-room evidence is a pilot. |
| Full allocation log, draft v1:3 | Appendix A unavailable | Unchecked, not undelivered. Inspect the full allocation log before judging delivery. |

### Artifact-only rigor trace

Follow each claim to the decision or experiment, then to the actual evidence. Score each checked dimension on this local scale: **0** = material contradiction or missing chain; **1** = traceable but materially limited; **2** = explicit and supported within scope. Unavailable artifacts are unchecked/unscored rather than automatically zero. Keep findings individually located and severity-ranked: `critical` invalidates a core verdict, `major` materially limits an inference or its auditability, `minor` does not change the inference. A score does not close a finding.

| Dimension / score | Located chain | State and required correction |
| --- | --- | --- |
| Exploration integrity / 0 | Draft v1:4 → cutoff decision → artifacts:2; the cutoff was chosen after inspecting the outcome. | Critical, open: relabel exploratory or provide a dated pre-outcome protocol and independent confirmation. |
| Claim/run traceability / 0 | Draft v1:5 → run alpha → artifacts:1 has no out-of-room run; artifacts:3 places the value in pilot run beta. | Major, open: reconcile the cited run with the actual result and label the pilot scope. |
| Argument coherence / 1 | Draft v1:6 → run alpha → artifacts:1 supports the association; draft v1:7 goes beyond it. | Major, open: narrow to association or meet the timing comparison above. |

Keep this rigor trace separate from promise coverage and the response verdict. It records the reviewer's reasoning over supplied artifacts, not a rerun of the experiment or evidence of readiness.

<a id="overlap-receipt-crosswalk-and-reporting-review"></a>

## Located manuscript checks

Use these local checks to turn supplied review observations into a traceable handoff. `../scripts/check-overlap-receipt-crosswalk-and-reporting-review.mjs` exports the four checks and the `at` helper. Follow the [shared checklist and locator rules](#shared-checklist-and-locator-rules) for exact locators and revision changes.

### Compare overlap before drawing conclusions

Pass `reviewOverlap` the current `draft` ID, `records`, the authorized corpus allowlist (`corpusPins`, keyed by record ID and pinned to hashes) and the supplied `matches`. Give each candidate the draft and source locators (`manuscript` and `source`), a unique `id`, a reviewer `kind` and a `rationale`. For `attributed-quotation` and `disclosed-reuse`, include the draft `context` locator for the credit or disclosure. A wording match can be dismissed as boilerplate or attributed quotation, kept open for uncited or unresolved attribution, recorded as disclosed reuse, or kept at unknown permission. Disclosure is not permission. Token-set similarity is descriptive, not a threshold for any of those decisions. The checker does not discover matches, grant corpus access, verify legal permission or issue a misconduct verdict.

### Keep methods and citation decisions separate

Pass `integratedReceipt` the draft, records, the expected citation IDs and the separate methods and citation rows. A complete citation row has located claim and support; the receipt checks record coverage and locators, not scientific support. Record a disputed methods finding with its draft locator, the finding and the dissent. Even if every citation row is complete, the bundle remains incomplete: obtain a separate adjudication for that finding on the same draft revision, with evidence addressing both positions and a reasoned disposition. This bounded receipt reports the missing step; it does not process or authenticate adjudication.

### Apply the same review criteria across genres

`reviewCrosswalk` records scoped assessments under `library-review-crosswalk/1`. Supply one located assessment for each applicable criterion; do not supply an assessment for a criterion marked inapplicable by genre. For example, observed results are not assessed on a preregistration and implemented randomization is not assessed on a purely observational draft. Supply a located reviewer `causalConcern` for unsupported causal wording. To compare a completed draft's two counts, supply `countPair.abstract` and `countPair.table` locators with the same metric label in lines shaped like `Abstract — Visitors who found the exit: 18.` and `Table 1 — Visitors who found the exit: 12.`. The check routes open claim-scope and count issues separately and lists which issues constrain the recommendation. No blocker in the supplied observations is not a readiness verdict. Use the separate [applicability gate](#applicability-and-critical-review-gate) for weighted empirical/theoretical review.

### Audit reporting against a pinned checklist

`auditReporting` uses `reportingPin`, the revision and digest of the five fictional library-signage criteria. Follow the [shared checklist evidence rules](#shared-checklist-and-locator-rules), but supply exactly one assessment per criterion for this replay. Use `present` or `inapplicable` with severity `none`, and `absent` or `ambiguous` with severity `minor` or `major`. Only `inapplicable` can omit the draft locator. A missing assessment fails the check rather than being recorded as `not-recorded`.

From the source checkout root, run `node --test test/research-manuscript-peer-review/scripts/check-overlap-receipt-crosswalk-and-reporting-review.test.mjs`. The fictional library-signage cases separately exercise each original scenario and the consolidated checks. They establish no human approval, release readiness, native rendering or external delivery.

<a id="per-ground-objection-replay"></a>

## Per-ground objection replay

A reply to one objection does not answer another. Keep every ground in the order it was raised. Mark a ground `supported` only when a reply names its ID and the supplied evidence contains the exact quoted line. Mark an unpaired ground `unanswered`, with no response or inferred evidence. If any ground is unanswered, emit `conditional` with each unanswered ground's original closure check, unchanged and in ground order.

This is an offline record check, not a judgment that the evidence settles the objection. A reviewer still needs to decide whether the reply and its evidence satisfy that ground's closure check. `supported` describes the recorded pairing, not manuscript approval.

### Replay a synthetic example

Save the single JSON line below as a UTF-8 file without a BOM. From the repository root, run `node skills/research-manuscript-peer-review/scripts/check-per-ground-objection-replay.mjs`, passing the saved file on standard input. The checker writes a versioned receipt to standard output. The outer input hash includes its line ending; the document pins do not depend on the envelope's formatting.

```json
{"kind":"per-ground-objection-replay","schemaVersion":1,"arguments":{"sha256":"e1c54cd50f77cbe7af5c345d1423d0be857f0dcb4b9283753888a310d025d6a8","text":"[{\"id\":\"counter-reset\",\"argument\":\"The toy counter may carry its prior value into the next round.\",\"closureCheck\":\"Show a zero reading before the next round.\"},{\"id\":\"trial-tally\",\"argument\":\"The toy table may count the last token twice.\",\"closureCheck\":\"Reconcile the table tally against the token ledger.\"}]\n"},"response":{"sha256":"5daa48e99395d6485d171f1c3110aad6158c7ef109775502d2d64142f366e507","text":"[{\"groundId\":\"counter-reset\",\"reply\":\"The log records zero before the next round.\",\"line\":1,\"quote\":\"Round 2 start: counter = 0.\"}]\n"},"evidence":{"sha256":"bbec03c154f78d2a9a3c5cdef60c2f9e614186210a57e5c014667577d272058d","text":"Round 2 start: counter = 0.\nTally entry awaits reconciliation.\n"}}
```

The receipt retains `counter-reset` as `supported`, with a pointer to its reply and line 1 of the pinned evidence, and `trial-tally` as `unanswered`, with `response: null`. Its exact disposition is:

```json
{
  "status": "conditional",
  "conditions": [
    {
      "groundId": "trial-tally",
      "closureCheck": "Reconcile the table tally against the token ledger."
    }
  ]
}
```

The checker accepts at most 64 KiB on standard input, with 1–16 grounds and at most one reply per ground. Each pin is the SHA-256 of the UTF-8 document text, including whitespace. Argument and reply pointers are zero-based JSON Pointers into their respective arrays; evidence refers to a one-based line delimited by LF and does not trim the quote. Wrong pins, unknown ground IDs, duplicate grounds or replies, and mismatched quotes fail with exit code 1 and no receipt. A valid conditional receipt exits 0: successful replay is not closure.

<a id="referee-report"></a>

## Write a referee report on someone else's paper

Use this guide for an external review (a journal or conference assignment, a journal club, or a pre-submission favor). It differs from internal review: you cannot edit the paper, you review it as submitted, and your report goes to editors and authors.

### Before writing

- Check for conflicts of interest and the venue's confidentiality rules. Do not upload a confidential manuscript to tools the venue does not allow.
- Read the venue's reviewer guidelines and scoring scale.
- Note the paper's claimed contributions in one sentence each.

### Numerical and internal consistency checks

Run these on every paper; they find real errors often.

| Check | How |
|---|---|
| Abstract versus results | Every number in the abstract appears identically in the results. |
| Text versus tables and figures | Numbers quoted in the text match the table cells and plotted values. |
| Totals and percentages | Group sizes add to the total; percentages match their counts; flow-diagram counts reconcile. |
| Degrees of freedom and sample sizes | Reported test statistics are consistent with the stated sample sizes. |
| Intervals and estimates | Each point estimate lies inside its interval; p-values agree with the intervals. |
| Units and scales | Units are consistent across sections; axis scales match the reported values. |
| Claims versus evidence scope | Each conclusion is within the population, setting, and conditions tested. |

### Report structure

1. **Summary** (3–5 sentences, neutral): what the paper claims and how it supports the claims. The authors should recognize their paper.
2. **Strengths**: specific, so the editor knows what to preserve.
3. **Major concerns**: issues that affect whether the conclusions hold. For each: the location, the problem, why it matters, and what would resolve it.
4. **Minor concerns**: clarity, presentation, and small errors, with locations.
5. **Questions for the authors**: things you could not determine from the paper.
6. **Consistency check results**: the checks run and any mismatches found.
7. **Recommendation and confidence**: the venue's scale, and your confidence with its basis (for example, "high for the methods, low for the clinical context").

Keep the tone professional and the critique about the work, not the authors. Separate what must change from what you would prefer.

<a id="reporting-applicability-and-exact-records"></a>

## Applicability-aware manuscript review

From the checkout root, run `node --test test/research-manuscript-peer-review/shared-manuscript-crosswalk-and-revision-invalidation.test.mjs`. The shared replay uses a fictional catalog trial and a theoretical catalog draft. It reads no outside records and performs no submission or approval actions.

### Review the reporting excerpt and exact records

#### Shared checklist and locator rules

- Pin the checklist separately from the manuscript. Verify that each pin and locator still matches its input before relying on a finding. A pin checks identity, not permission or applicability. If any bytes in a record change, re-review that record and rebuild its locators even if a cited line is unchanged. Do not treat a receipt for old inputs as current.
- Build exact locators with `at(records, record, line)` from a map of record IDs to exact text. The result contains `record`, `sha256` (the digest of the whole record), a one-based `line`, and the exact `quote`.
- Explain each disposition. For present information, locate the supporting text. For absent or missing information, locate the bounded section or tally you inspected and name what was missing. For ambiguous or unclear information, locate the partial statement and name the unresolved detail. Explain why an inapplicable item falls outside scope; follow the chosen checker's rules for when a scope locator is required. These checks record supplied assessments; they do not extract findings or certify compliance with a real standard.

#### Catalog trial replay

Use `auditCatalogTrial` in `../scripts/check-reporting-applicability-and-exact-records.mjs` with the held `draft`, `ledger`, and `bibliography` text records and a supplied, SHA-256-pinned JSON `checklistExcerpt`. The excerpt names its version, the fictional `catalog-trial` design, and each item's ID, prompt, and conditionality.

- Give each supplied `present`, `missing`, `unclear`, or `inapplicable` assessment a current draft locator. Only conditional items can be marked `inapplicable`. A `not-recorded` item lacks a disposition; this is not proof that the manuscript omits the information.
- Compare the screened, excluded and included tally with the included node in the supplied transcription. Keep both locators when the counts disagree. This does not inspect a rendered figure.
- Compare the particular estimate with its exact ledger line, including metric ID, displayed value, unit and denominator. A matching value at an unrelated row does not count. Independently inventory draft citation markers against the local bibliography with the existing citation worklist. A declared-value match neither resolves an orphan citekey nor closes a missing item disposition. It does not establish scientific support, validity of the analysis or completeness of the inventory.
- Keep claim, citation, checklist and flow findings separate. A blocker withholds readiness; no blockers means only that these checks identified none. `catalogReceiptStatus` compares input record and checklist pins, not reviewer identity or authority.

For theoretical drafts, use the existing fixed [applicability and critical review gate](#applicability-and-critical-review-gate). Its partial-detail anchor records uncertain proof coverage without scoring empirical-only criteria. A located critical proof gap with a specific closure check withholds readiness even when the weighted score is high.

The catalog checklist is original fictional test data, not an excerpt of a real reporting standard. The authorized-excerpt case stays open until provenance and permission are established separately. The replay does not verify actual authorization, scientific support, rendering, accessibility or human approval.

<a id="reporting-crosswalk-and-conditional-outline"></a>

## Reporting crosswalk and conditional outline rubric

This local replay uses a fictional venue, fictional reviews and toy puzzle-study outlines. It does not perform peer review, authenticate signers, check a real venue, establish scientific support or authorize submission.

### Recheck the reporting crosswalk after layout changes

Use `reviewReporting` in [the bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-peer-review/scripts/check-reporting-crosswalk-and-conditional-outline.mjs). Supply the `criteriaPin`, the prior and final rendered records, and the prior checklist. Each rendered record declares `design` (`trial` or `observational`), `window` (`fixed` or `adaptive`) and ordered pages of `{ region, quote }` rows. Compute each record's `revision` with `renderRevision`. These records represent paginated text supplied to the check; the checker does not generate or extract a PDF. Use an exact locator `{ revision, page, line, region, quote }` with one-based page and line numbers.

1. Record the prior checklist against its own revision and rule pin. Include the two fixture countersigner labels and the prior item locators. If starting from an approved outline, pin the planned item IDs with `outlineRevision` and attach the approval decision at that revision. Neither prior countersignature nor outline approval carries over as final evidence.
2. Recheck the item in the final record. Add it to `currentChecks` as `kind: 'evidence'` only after reviewing the quoted text against the criterion. A moved exhibit is a candidate locator, not confirmation. A removed paragraph is unreported; a confounder noted only in the outline remains pending. A generic Methods heading does not answer an analysis-handling question. The fictional venue requires body prose for the outcome window even if the graphical abstract states it.
3. For an N/A claim use `kind: 'not-applicable'`. Under these fictional rules only the stopping-rule item can use N/A, and only with a declared fixed window, an explicit rationale and a final body locator. Review whether that passage actually supports the rationale; the checker checks the record and location, not semantic entailment.
4. Return the item state, rule pin, final revision, valid locator or candidate, and closure request. For the unreported allocation, request a final Methods passage; for the moved flow figure, request a fresh check at the new page; for an unsupported N/A, request stopping rules or a supported rationale. Do not report checklist completion while any item is open.

### Apply the outline rubric before prose review

Use `reviewOutline` with the stated objective and reviewer-extracted comparator and recruitment slots. A descriptive objective makes causal identification inapplicable, with a reason. A causal objective with no comparator is absent; mentioning a comparator without identifying the group and its selection is partial. Filling those slots records specification, not identification validity. In either type of outline, assess eligible population and recruitment approach on a separate row. A missing recruitment plan stays absent regardless of the identification result.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Review exhibits, coverage, mechanics, and lesson sequence](#manuscript-exhibit-coverage-and-lesson-sequence)
- [Frozen manuscript review rehearsal](#frozen-draft-panel-and-econometric-handoff)
- [Causal wording and methods alignment](#causal-wording-and-methods-alignment)
- [Fixed-packet manuscript review](#criteria-crosswalk-and-merged-survey-preflight)
- [Reporting crosswalk and conditional outline rubric](#reporting-crosswalk-and-conditional-outline)
- [Frozen-draft QA and mock referee packets](#frozen-draft-qa-and-mock-referee-packets)
- [Manuscript objection, promise and rigor review](#objection-confidence-trace)
- [Located manuscript checks](#overlap-receipt-crosswalk-and-reporting-review)
- [Local manuscript review gates](#editorial-sample-chapter-triage-and-referee-drafts)
- [Econometric and computational manuscript review](#econometric-and-computational-review)
- [Frozen manuscript review](#frozen-review-objection-exchange-and-readiness-worklist)
- [Applicability-aware manuscript review](#reporting-applicability-and-exact-records)
