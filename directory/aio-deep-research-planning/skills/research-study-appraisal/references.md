# research-study-appraisal references

Worked examples and method guides for the research-study-appraisal skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="appraisal-profiles-coverage-and-judgment-handoffs"></a>

## Appraisal handoffs: profiles, coverage and decisions

Use this procedure after identifying the exact study revision and the appraisal rubric. Reuse the owner's excerpt handoff to verify source text. Do not treat a verified quote as proof of its interpretation. These records add reading scope and decision structure; they do not replace study appraisal, assess pooling eligibility, or establish causal validity.

### Paper profile and teaching brief

- Keep one profile per paper revision and read scope. In a rapid pass, record the abstract's question and reported claim with locators. If methods or results are unread, say what to request next and block reliance on the claim for a methods or quality judgment. A deeper pass on the same revision reconstructs design, estimand, identification assumptions and methods from the checked text; it is not a claim that every section was read.
- Give each material result its own role (`primary`, `robustness`, or `reused` as applicable), design, population, analysis unit, denominator and versioned locator. Keep design-specific caveats with the result they qualify. Do not substitute the main denominator for the robustness denominator, or count a reused result as an independent replication. Separate the author's reported finding and caveat from the reviewer's applicability concern or transfer suggestion.
- List exactly which sections were checked. If a discussion, supplement, page, or prerequisite is unread, keep the requested field and any dependent conclusion `unknown`. Do not infer that a limitation was absent. Never borrow fields from another version or report. A checked Methods passage permits review for rubric applicability, not a full-methods quality verdict.
- For a Chinese teaching brief, preserve the exact source text and revision/section/line locator separately from translated prose. Label authored claims `作者陈述`, later studies or rebuttals `外部证据` (with their own version and scope), reviewer deductions `推论`, and speculative motives `猜测`. Show the inputs, units, operation, and result of a worked derivation; tie each experiment to the question it addresses and the exact passage that bears on it. Keep checks not performed labeled `未执行`. A later comparison on a different population does not automatically refute the original result.
- **Teaching brief:** Pass the pinned source revision and a distinct rebuttal revision to `englishTeachingBrief`. Supply author statements and rebuttal evidence with exact locators; mark reviewer inference and conjecture separately. Give the worked comparison its two inputs and exact passage, and tie each experiment question to a passage. An untested counterexample is conjecture. Proposed checks are always marked `not-performed`. In the fictional office replay, the located source reports 8 files with labeled trays and 5 without; `8 − 5 = 3` files is reviewer inference. The later note disputes transfer from quiet to busy desks; a proposed busy-desk replay is conjecture and remains `not-performed`.

### Appraisal coverage and economic criteria

Join the included study revisions to the reviewed judgments, retaining a row for every included revision. Use `missing-assessment` when no assessment was supplied and retain `unclear` for a recorded uncertainty judgment; neither means `low`. Keep each judgment's rubric and locator. A scoped comparison can show what each report says at its available reading depth and show coverage side by side; do not compare full methods quality when an item is abstract-only. Send any pooling decision to evidence synthesis with reviewed results and definitions, not with profile counts.

In a design-specific economic profile, verify the identity of the underlying benefit before flagging duplicate accounting. List both line items and their locators; similar labels or equal amounts alone are insufficient. Assess applicability separately from available evidence. For example, discounting is not applicable when the checked record shows all amounts already occur at the same valuation instant; if the timing or method needed to determine this is unknown, record missing evidence, not N/A. Leave the audit open until a material duplication or missing criterion is resolved.

### Shared methods gaps and independent judgment

- Assign a common issue key only after checking that the studies share the same substantive assumption or failure mode. Group by issue, retain per-study revisioned locators, and count a study only once per issue even if it has several passages or reports. Record feasible remedies and blockers; rank a feasible check that could validate or refute the assumption ahead of cosmetic reporting changes. This is a remedy map, not evidence of independence or of successful validation.
- Before judgment collection, specify the eligible roster, minimum non-abstaining quorum, any convergence criterion, seal-before-reveal rule and stopping conditions. Record round, sealed ballots, reveal boundary, known early access, abstentions, and absent previous raters; keep dissent with its original round and rationale. An abstention is not a vote. A numeric quorum does not restore independence after leakage; a later round without the dissenter cannot erase the dissent. Stop advancing a consensus claim when either gate fails; an audit can still show already-recorded later rounds. Missing seals, incident records, or authorization must not be filled by simulation. Absence alone does not establish a withdrawal reason.

### Offline replay

From the checkout root, run `node --test test/research-study-appraisal/scripts/check-paper-profiles-coverage-and-teaching-brief.test.mjs`. The shared fixture uses fictional office records and in-memory text lines. It exercises exact revision/line/quote matching, record construction, and decision gates. It does not parse a PDF, authenticate a rater or a seal, verify human independence, validate a real accounting decision, or establish that an external action or proposed check happened. Reviewers remain responsible for mapping the supplied text to the correct design, quantities, and judgments. Keep upstream provenance in the private audit, not in the fixture.

Replay these with the [shared appraisal fixture](#verified-fragment-fixtures). Use these checks on supplied, versioned records from fictional office or teaching exercises. The checks preserve decisions and exact passages; they do not establish that a passage supports a judgment. Keep the source revisions, coded judgments and receipts with the private review record.

<a id="claim-linked-appraisal-worklist"></a>

## Claim-linked appraisal worklist

Use this worklist after the core appraisal has recorded evidence and limitations. Reuse the screening decision rather than rescreening on reading priority. Reuse checked Methods/Results locators, eligibility protocol, figure audit, and prespecified analysis plan where available. Pin each locator to the exact source revision in the private audit. A missing passage stays open with the evidence needed and the next review step. The accompanying checker module models decision rules on already-coded records. It does not read source passages, establish scientific support, authenticate reviewers, validate a formal clinical instrument, or infer that an action was taken. All example records concern fictional educational or administrative work. The diagnostic population, clinical/regulatory dossier, and clinical marker examples are exercised only as administrative analogues; domain-specific acceptance for patient selection, clinical-population mismatch, care guidance/regulatory precedent, and clinical marker establishment remains open.

### Separate eligibility, priority, and reliability

- Keep one row per claim and source, including eligibility, access, citation role, directness, validation depth, novelty, reproducibility value, and what would change priority. Sort appraisable rows within the same claim: direct verified independent replications first, other direct rows next, indirect/context rows last. Use reproducibility value then novelty to sort within a tier. Visibility is display-only. Keep an eligible low-priority row included; leave an inaccessible promising lead unranked and uncertain until the exact methods and results can be checked.
- In the reliability register, keep rerun status, observed bias, missing reporting, and claim disposition separate. For each limitation, record its domain, passage, direction relative to the claim (with directional evidence or `unknown`), and the evidence needed to resolve it. Don't sum or cancel bias directions. An exact rerun checks recurrence, not whether the same design was unbiased. Explain overall confidence from the weakest material domains; escalate observed bias separately from requests for missing methods.

### Score artifacts within a declared maturity track

Before scoring, pin rubric anchors, criterion weights, the comparison track, critical gates, and the sensitivity weights. Example anchors: 0 = criterion not met in reviewed evidence, 1 = partly met, 2 = met. A missing rating is unknown, not zero; N/A requires a reason and is omitted. For each reviewer, show `sum(weight × score) / sum(rated weight)` and rated weight over applicable weight. Treat partial scores as descriptive only. Keep the original ratings and evidence, report criterion ranges across reviewers, and prioritize feedback: critical gates, missing ratings, disagreement, then weak rated criteria. Report presentation on a separate axis. Compare complete evidence scores only within the same track and only after all required gates pass. A high score does not clear unresolved leakage; changes in declared weights may reverse the order and do not resolve reviewer disagreements.

### Route from methods and compare assessment profiles

- Classify from what the Methods says was done, not from the title. Record primary and secondary design, the passages that support them, rejected alternatives, and confidence. Routine allocation without documented random assignment warrants a provisional observational component; coded embedded interviews warrant a qualitative component. Put the specific unresolved assignment detail on the reviewer worklist. Select a suitable rubric per component; do not finalize an instrument variant until the underlying design is confirmed.
- For a reference-based classification study, appraise each tool separately: selection, index procedure (including blinding), reference, and flow/timing. Keep bias and applicability distinct, with locators. A well-run study can still mismatch the target population; unclear blinding is not proof of biased conduct. Add a separate comparison-level finding when verification differs, citing both paths and explaining why this limits a head-to-head reading. Don't let a comparative judgment overwrite either tool's own domains. For formal use, obtain the applicable instrument and record its exact revision and signaling questions; this local profile is not a validated clinical rubric.

### Check denominator, applicability, and maturity before synthesis

- Bind each estimate to its numerator, denominator, population, and time basis. In the fictional cohort, 12 first events over 600 participant-years is 2 events per 100 participant-years; 20 existing cases among 400 examined is 5% point prevalence. Do not report simple cumulative risk from incomplete follow-up. Keep the crude aggregate and each prespecified stratum separate; strata alone are not an adjusted aggregate or proof of a causal effect.
- In an applicability dossier, tie the target population, usual-practice guidance, frequency estimate, evaluation (trial), and oversight precedent to distinct records. Compare trial scope against the target. Report absent precedent as missing evidence (request a dated jurisdiction/scope-matched determination), not as either approval or denial. The training analogue uses an administrative policy register, not regulatory or clinical advice.
- In a maturity matrix, preserve discovery, same-source internal validation, and independent replication as distinct evidence stages. Carry registry status separately. Where the evidence package for established use is absent, report the gap even for an independently replicated result. Registration is not evidence of established use.
- For the dated-register replay, use `maturityMatrix` from `scripts/check-claim-linked-appraisal-worklist.mjs`. Give every evidence row a locator. Keep status, source name and as-of date together under `registry`, separate from the evidence locator (for example, `pilot-listed` in the Fictional office trial register as of `2026-01-05`). An independently replicated finding still stays `withheld` without a separately located, sufficient established-use assessment. This is not live registry verification.

### Prepare a journal club brief, not a new appraisal

Set a 20-minute budget: 3 minutes of context and question, 5 of methods, 5 of figure walkthrough, 5 of discussion, and 2 of synthesis. Bind figure axes, units, comparison, and what is readable to exact locators. Ask two prompts about a located limitation (for example, why uneven verification matters and which additional checks would clarify it). Leave an unreadable point open with the required figure revision or exact table cell; don't reconstruct it from surrounding marks.

From the checkout root, replay the shared synthetic decision fixture with `node --test test/research-study-appraisal/scripts/check-claim-linked-appraisal-worklist.test.mjs`. Passing shows only that the fixture's coded inputs produce the expected decisions. The worklist and test do not establish that any real source, person, tool action, or decision was verified.

Replay this with the [shared appraisal fixture](#verified-fragment-fixtures). Keep the source revisions, coded judgments and receipts in the private review record.

<a id="located-appraisal-and-note-previews"></a>

## Located appraisal and note previews

Use this supplement with already-held records and a pinned source revision. First check passage identity with the excerpt handoff in the parent skill. The offline replay uses the existing `locate` and `paperProfile` helpers for revision, passage and reading-scope checks. A matching quote checks location, not whether the coding or interpretation is sound.

### Profile a paper, then preview changes to its note

- Use one profile per paper revision. Keep the citation key and source coverage. Give primary, robustness and reused results separate rows with their own locators, numerators and denominators; retain the comparator where reported. Attribute reader criticism to the reader and anchor it to the passage that prompted it. An unread limitations section leaves author limitations unknown.
- In an existing UTF-8 note, preview a replacement only for a unique `## Summary` or `## Methods` whose entire body is the standalone `TODO`. Use an exact, checked same-revision abstract line for Summary or Methods line for Methods. Keep the abstract, links and other text unchanged. Each replacement records the original token and evidence; each skipped eligible section records its reason. Review the preview; no file is edited.
- Pin the exact note, source and JSON plan bytes on a review receipt. The plan names the language and required figures. On replay, compare all three digests and require the matching language decision and a resolved decision with reason for each planned figure. Return stale and unresolved reasons together. Preserve annotations, including those on stale receipts, without letting them clear a hold. The gate reports readiness only; even a current receipt does not authorize or perform a save.
- **Priority preview:** Pass `notes`, `priority`, `saved`, `source` and a per-section `proposal` to `previewPriorityNotes`. Provide exactly one priority row marked `high` and `incomplete`. Match that record against the caller-held saved record by ID, revision, path and body before repairing its priority link. The preview can fill a standalone `TODO` under `Summary` from the exact abstract line. It cannot fill `Methods` from the abstract and leaves curated links and annotations untouched. The returned `scope`, `fullText`, `changes` and `skips` explain the fallback. If you replay with the same evidence against the updated mock snapshot, there should be no second content or link edit.
- **Version gate:** Pass requested and supplied revisions, held note and source bytes, a reading plan and a review receipt to `versionedNotePreview`. The receipt carries the reviewed source revision and the SHA-256 pins for the note, source and plan. Different revision labels block readiness even if the source bytes match. A stale note or unresolved declared figure also blocks readiness. The result is a no-save preview; no store is passed to the checker.

Native figure review and library persistence are outside these checks. A mock store entry is not evidence that a file was saved or that anyone had permission to save it.

### Reconcile judgments and study flow

- For one selected outcome per study, use a study-by-domain text heatmap and glyph count bars. `?` is an explicit blank judgment; `-` is an absent domain. Count included studies and studies with any rating separately. For each domain show rated over included, plus both kinds of missingness. Figure, caption and Results prose are built from the same tally. When supplied, external totals must agree in every category before rendering.
- Keep an outcome-specific RoB 2 handoff with located, already-coded domains and unresolved signaling. Any high-risk domain is decisive; don't average away missingness. Without a high rating, unresolved inputs stay open, and multiple concerns require explicit adjudication. This is not the full instrument or an automated signaling algorithm.
- The local `case-control-v1` and `follow-up-v1` profiles cover selected items only. Keep the control recruitment item unclear when the source is not reported. Record differential attrition as a critical limitation, even if group counts earn a point. Report earned, rated and possible separately; these profiles are not full Newcastle–Ottawa or other formal scores.
- Route two-arm randomized reports to a CONSORT-oriented allocation and arm flow check, and observational reports to a STROBE-oriented selection and confounding check. Reconcile each arm before using the combined total. Unreported criteria stay open. These are focused checks, not certification of compliance with a reporting standard.
- **Follow-up scoring:** Use `selectedAppraisal` from `scripts/check-study-flow-bias-and-note-preview-appraisal.mjs`. In `case-control-v1`, meeting case definition and not knowing recruitment gives 1 point across 1 rated item out of 2 possible. In `follow-up-v1`, reporting group counts but failing balanced follow-up gives 1 point across 2 rated items out of 2 possible. Keep the exact locator and rationale for each judgment. Unknown recruitment and unexplained differential loss stay in `criticalLimitations` regardless of the score.

### Appraise scope before recommending reliance

- For the fictional conservation records, keep data deficiency distinct from conflicting trend estimates. Compare estimates only on the same stated time and area basis. Record area and trend locators, road-biased coverage, the assumptions and results for each viability scenario, and missing criteria. Vary a declared review trigger to show its effect; no formal conservation category is assigned.
- For synthetic published population-model summaries, report between-person variability and prediction error as separate quantities with units and evidence. Flag sparse sampling and missing external calibration. Withhold transfer to unvalidated subgroups; do not make individual recommendations.
- For abstract-only intervention claims, separate observational association from intervention evidence and retain the design-specific reason neither supports a clinical recommendation. Do not infer unreported eligibility, methods, intervention details or harms.
- **Prognosis and prediction:** Use `appraisalProfile` from `scripts/check-located-appraisal-and-note-previews.mjs`. Pass `source`, `revision`, `profile` and `judgments` keyed by domain. Each coded entry includes `judgment`, `reason` and a `passage` with revision, section, one-based line and exact quote. In `prognosis-training-v1`, code unexplained loss under `flow-and-timing`; if the direction is unknown, say so in the reason. In `prediction-training-v1`, code a predictor that is unavailable at prediction time as a critical limitation under `predictors`. A critical judgment blocks the overall appraisal even when all other domains are clear. Otherwise any unclear or missing judgment leaves the overall appraisal uncertain. `no-coded-concern` means only that all supplied judgments were clear.

From the checkout root, run `node --test test/research-study-appraisal/study-flow-bias-and-applicability-appraisal.test.mjs`. The fixture uses fictional records and does not parse PDFs, apply a full formal rubric, establish reviewer identity or authority, or test a real note store. Keep source attribution in the private audit.

Use these checks on supplied, versioned records from fictional office or teaching exercises. The checks preserve decisions and exact passages; they do not establish that a passage supports a judgment. Keep the source revisions, coded judgments and receipts with the private review record. The scoring profiles are selected local training rubrics, not formal clinical instruments. Clinical or therapeutic conclusions and full instrument scoring are outside these checks.

From the checkout root, run `node --test test/research-study-appraisal/located-appraisal-and-note-previews.test.mjs` to replay the shared fixture. It exercises only local, in-memory office records.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Claim-linked appraisal worklist](#claim-linked-appraisal-worklist)
- [Appraisal handoffs: profiles, coverage and decisions](#appraisal-profiles-coverage-and-judgment-handoffs)
- [Located appraisal and note previews](#located-appraisal-and-note-previews)
- Shared appraisal and paper-note replay: [Maturity and dated registry](#check-denominator-applicability-and-maturity-before-synthesis); [Selected follow-up scoring](#reconcile-judgments-and-study-flow); [Prognosis and prediction](#appraise-scope-before-recommending-reliance); [Priority and versioned note previews](#profile-a-paper-then-preview-changes-to-its-note); [English teaching brief](#paper-profile-and-teaching-brief). Replay them from the checkout root with `node --test test/research-study-appraisal/located-appraisal-and-note-previews.test.mjs`; it exercises only local, in-memory office records.
