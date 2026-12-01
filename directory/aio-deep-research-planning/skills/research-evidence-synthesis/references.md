# research-evidence-synthesis references

Worked examples and method guides for the research-evidence-synthesis skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="anchored-claims-measurements-and-coverage-receipts"></a>

## Offline synthesis receipts

Use these checks after extraction and review. The [local helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-synthesis/scripts/check-anchored-claims-and-measurements.mjs) is an importable module, not a CLI. Its source anchors are `sourceId`, the lowercase SHA-256 of the held revision (`sourceSha256`), and an exact `locator`. Verify source bytes and appraisal independently. The fictional puzzle-club fixture tests record handling, not the quality of evidence, a search, or a claim about real people.

### Distinguish disagreement from a comparison gap

- **Competing propositions.** `competingClaims(propositions, observations)` takes proposition IDs, statements, and scope (`population`, `outcome`, `comparator`, `window`). Each observation gives an ID, `claimId`, source anchor, `result`, and either `kind: empirical` with scope and a reviewed `finding` (`supports`, `incompatible`, `unclear`), or `kind: assumption` with a named assumption and `finding: violated`. Compare declared scope before interpreting a reversal. Keep a noncomparable reversal, unresolved scope, same-scope incompatible finding, and violated assumption separate. A challenge to one proposition is not support for its rival; the rival still needs direct evidence in its own scope. The helper does not infer contradiction from a sign or determine whether a premise is valid.
- **Published benchmarks.** Start with the [published benchmark register](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-algorithm-benchmarking/assets/published-benchmark-comparability.md): pin task, metric and unit, version, split, result source and run conditions. In addition to label access during training, distinguish access to test instances during training (`trainingTestNodes`) from access to target labels during validation (`targetValidationLabels`). `benchmarkAccessDifferences(a, b)` expects each field marked `used` or `not-used`. A known difference blocks direct comparison; an incomplete access record leaves comparability unresolved. Equal access on these two fields is not a score comparison: apply the baseline register checks independently. For example, a test instance may enter training without its label, and a result fit without target labels may still have been selected with labeled target validation.

### Keep provenance separate from verification

- **Saved comparison intake.** `contributionIntake` takes an anchored comparison with an ID and contribution rows (`id`, `claim`, `locator`, optional `metric`). Keep the comparison ID and both contribution IDs; record an absent metric property as `missing`, not zero or not applicable. Imported claims remain `unverified` even if the import declares otherwise. A new evidence decision needs a checked primary source and locator.
- **Review-to-narrative receipt.** Reuse the [narrative coverage replay](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-manuscript-drafting/assets/review-narrative-evidence-coverage.md). Reconcile frozen work IDs individually; an abstract-only or inaccessible work remains in the receipt but does not supply the required appraised passage. Refinement does not upgrade a provisional assertion without a verified link to the pinned version.
- **Dated bibliometrics.** `corpusAffiliations` extends the existing `frozenCorpusTables` inputs with separate `citationCoverage` (`complete`, `partial`, `unknown`) and anchored `affiliations` (`authorId`, `affiliationId`, inclusive `fromYear` and `toYear`). Fold duplicate work IDs only with matching metadata; retain affiliation periods as declared, rather than rewriting earlier work under the latest affiliation. Coverage of held works is not coverage of citations. Reuse `citationSnapshotReport` in the existing [frozen corpus replay](#subquestion-trace-and-citation-snapshot) for h-index on deduplicated held counts and for withholding comparison to an undated partial snapshot.

### Record what can be combined before computing

| Check | Inputs and decision |
| --- | --- |
| Cumulative update | `cumulativeUpdate` takes `priorRevision`, `nextRevision`, `estimand` (`population`, `outcome`, `contrast`, `window`, `unit`), `before`, and `incoming`. Each anchored report gives `reportId`, canonical `studyId`, the estimand, an `independence` review, `effect`, and `se`. Only accept nonduplicate, exactly matching, declared `reviewed-independent` rows. Keep before/after report anchors, estimates and 95% intervals; retain excluded arrivals and reasons. This arithmetic replay uses a declared common-effect inverse-variance calculation with normal intervals; it cannot establish the model's suitability, lineage, or independence. Review those before pooling. If no report qualifies, carry the prior calculation forward unchanged. |
| Mixed cells | `mixedMatrix` takes anchored cells with `id`, `field`, and `kind`. A `numeric` cell requires finite `value` and `unit`; a `missing` cell has a reason and no value; a `text` cell retains its string. Report fields with multiple units and do not rank or silently coerce values. Render from the typed cells, not from display strings that collapse zero and missingness. |
| Effect conversion | `conversionPlan(target, rows)` takes a target `construct`, `unit`, and `contrast`. Anchored rows carry `id`, those effect-definition fields and `design`. For independent effects, a reviewed `reverseOf` may declare the exact reverse contrast; sign-flip the estimate, not its standard error. The implemented unit conversion multiplies both estimate and standard error by 60 for minutes to seconds. Different constructs or unsupported conversions stay separate. A paired effect without `pairedVariance` is withheld, not treated as independent; even with that input, paired conversion is outside this helper. |
| Indirect effects | `indirectEffectGate(rows)` takes anchored rows with `id`, `studyId`, `path`, `estimand`, `scale`, and `effect`. Multiple paths from one study require separately reviewed dependence information; the helper cannot ingest or establish covariance. Declared different scales or estimands are not directly poolable. Preserve separate reported estimands with their source anchors, without upgrading them to causal findings. |

### Report apparent coverage gaps without treating missing information as a null result

`coverageMatrix(populations, outcomes, rows)` requires one anchored row per crossed cell: `population`, `outcome`, `eligible`, `search` (`completed` or `unsearched`), `comparability` (`comparable`, `incomparable`, `undetermined`), and `studies`. Only eligible, completed, comparable cells with no reviewed study rows produce apparent gap leads, limited to the declared search. Keep unsearched, incomparable, undetermined, and out-of-scope cells distinct. In each cell, anchored study rows with `id` record `representation` (`represented`, `not-represented`, `unknown`), `resolution` (`subgroup-result`, `not-reported`, `unknown`), and `externalValidation` (`independent`, `not-demonstrated`, `unknown`). Including a subgroup does not mean an outcome was measured separately, and reporting a subgroup estimate does not independently validate it.

The two clinical recommendation units remain open: the fixture is restricted to nonclinical fictional records, and does not stand in for a guideline or outcome-specific clinical evidence handoff.

### Replay from the repository checkout root

```sh
node --test test/research-evidence-synthesis/scripts/check-anchored-claims-and-measurements.test.mjs test/research-algorithm-benchmarking/assets/published-benchmark-comparability.test.mjs test/research-claim-audit/review-narrative-evidence-coverage.test.mjs test/research-evidence-synthesis/scripts/check-subquestion-trace-and-citation-snapshot.test.mjs
```

<a id="bounded-evidence-handoffs"></a>

## Bounded evidence handoffs

Use these local, read-only patterns with reviewed records; the checkout test uses only invented workshop and administrative examples. The helper operates on parsed records. It does not recover duplicate JSON keys discarded by a parser, verify supplied digests against source bytes, check permission, run searches, inspect software, or evaluate a real claim. From the source checkout root, use `node --test test/research-evidence-synthesis/search-coverage-and-evidence-handoffs.test.mjs`.

### Map scope before proposing a lead

Use `coverageMatrix({ populations, endpoints, cells, studies })` with the full population × endpoint grid. A cell has `population`, `endpoint`, `scope` and a planned set of attempts (`id`, `status`); an excluded cell also has `reason`. Reuse the topic-exploration coverage rules: distinguish planned, completed and failed attempts; never infer completion from an empty result list. Each study observation adds its `id`, coordinate, reviewed `fit` and source anchor (`sourceId`, `sourceSha256`, `locator`). Record the method and definition in the source extraction before assigning fit.

Only a completed eligible cell with no records is `unsupported` and can be a gap lead. An eligible cell with only incompatible measures is `incomparable`, not empty. A failed or partially run plan is `incomplete`; an entirely unrun plan is `unsearched`. An `out-of-scope` cell does not enter the eligible denominator. Retain attempt states even in occupied cells. A lead applies to the recorded plan, not to all possible sources.

### Compare metrics; investigate heterogeneity separately

Keep the existing non-pooled handoff and dependency check for synthesis. Add `compareContributions(left, right)` at intake when different records call a score by the same name. Each record has an `id` and `fields`. For each field (`metric`, `definition`, `unit`, `cohort`, `dataset`, `split`, `value`, `externalValidation`), retain the supplied value with its own source anchor. Match exact reviewed dataset and split identifiers; a shared split is not independent validation. For `externalValidation`, provide `null` when not demonstrated or a separate dataset ID (`dataset`) with its source anchor when documented in the supplied record. Preserve both records and withhold ranking or pooling when a discrepancy or shared lineage is found. A lack of flagged differences is not a decision to rank or pool.

Use `heterogeneityLedger(studies, plan)` on already reviewed toy effects on the same scale. Record each `id`, `effect`, `design`, `moderator` and source anchor. Hold the plan's `center`, `outlierDistance` and `minimumStudies` separately. Keep record-linked outlier and moderator diagnostics distinct: if designs do not contain within-design moderator variation, the moderator contrast is design-confounded. Below the declared information floor, leave regression unjustified. The fixture threshold is illustrative, not a general threshold or a reason to discard a result. No estimate or model is fitted.

### Answer questions and keep sources current

Use `groundedAnswers(questions, passages)` after checking that each passage addresses the same question under comparable conditions. Questions carry `id`, `passageIds` and a `missing` list; passages add `id`, `questionId`, `role`, verbatim `excerpt` and source anchor. Put the bounded answer first and show its citations and unresolved items separately. When Results and Discussion oppose each other, retain both locators and do not adjudicate from section labels. Quote an available Methods passage to answer a located methods question; leave an unreported subgroup or unavailable supplement unresolved, not a negative result. If the passages actually differ in definitions or scope, describe that difference rather than tagging them as opposing evidence on one question.

Use `sourceRevisionImpact(before, after, answers)` only with two exports independently confirmed to be authorized for the task. The helper accepts export IDs and source records `{ id, sha256 }`; it cannot establish who authorized an export or read source content. Keep stable record IDs across revisions; changing the digest replaces a record, while losing its ID removes it. Each answer carries its old `exportId` and exact `dependencies` on `{ id, sha256 }`. Reopen only answers depending on superseded records and preserve the old anchors. Addition alone does not stale an existing dependency; assess newly introduced coverage separately. Unknown dependencies require manual reconciliation. The toy replay validates the diff only, not authorization.

### Hand off a pending decision or a held synthesis

In a short brief, lead with the requested choice and name its owner. `reviewDecisionBrief(brief, allowedPassages, cap)` requires no recorded approval (`approval: null`); each option bullet names its `option`, `tradeoff` and `pointer` into the reviewed core passages. Include distinct evidence for distinct options and preserve each cited passage's caveat. Flag the cap violation and invalid pointer independently. Never silently trim a valid caveat or interpret a proposed choice as an owner's decision. Match the claim to the cited passage before adding it to the allowlist; membership alone does not establish support.

`frontierGate(question, channels)` retains separate `survey`, `deep-reading` and `implementation` channels. A checked channel needs its own source anchor; checked implementation also needs a pinned `revision`. A merely pinned implementation record marked pending cannot fill that channel. Keep ecosystem-wide synthesis held until the checks are recorded. Checklist completion does not establish coverage of the ecosystem or justify an efficacy claim.

### Preserve the search stop in the theme report

Reuse the [theme worksheet](#theme-worksheet-and-interaction-snapshot) and its separate attempt states. Pass the same input plus `taxonomy` rows (`sectionId`, `passageId`, `reason`) to `themeSurvey` to record why a cited passage anchors a theme. Retain supporting and contrary locators and link each unrun follow-up to its triggering thin section. Only a failed source is marked unavailable; a genuine zero describes the completed search. Carry the cap, thin theme and the pending follow-up into the report, and limit any gap statement to the searched coverage.

<a id="competing-claims-and-subquestion-traces"></a>

## Competing claims and subquestion traces

Keep observed conflicts, question refinement and evidence appraisal separate. Use reviewed declarations with exact locators and revision pins. The examples are fictional; these ledgers do not adjudicate the evidence for you.

### Scope before contradiction

Compare population, outcome, comparator and window before interpreting an incompatible result. For each proposition, attach the anchored observation and its reviewed finding (`supports`, `incompatible`, `unclear`), or a separately identified assumption marked violated. Distinguish same-scope incompatibility, a reversal across unlike scopes, unresolved scope and an assumption failure. None automatically supports the rival proposition; it needs evidence against its own declared scope. See the [competing-proposition replay](#distinguish-disagreement-from-a-comparison-gap).

### Same-question follow-up traces

Keep question IDs, ordered query rounds, study IDs, source pins, locators and declared result relationships together. The first round has no trigger; a later query points to an earlier finding marked contradictory for that same question. Keep both queries and record whether the conclusion narrowed or remains unresolved. In the puzzle replay, Puzzle-A contributes separate completion and enjoyment passages. Puzzle-B challenges broad completion in timed sessions and prompts a narrower timing query: one replay narrows to untimed puzzles; another leaves timing unresolved. Count two distinct studies across both questions, not three pieces of corroboration. The broad challenge is not a same-scope verdict. See the [follow-up trace](#trace-conflicting-findings-to-the-subquestion).

### Dated adjudication and shared lineage

Keep available and unavailable versions, dates, attribution, scoped findings and exact anchors together. Withhold claims dependent on unavailable revisions. Group reports by declared lineage before weighing opposition: a shared cohort contributes once, and population differences belong in the comparison record rather than being flattened into votes. Show opposite results and retain an unresolved verdict when the record does not resolve them. See the [adjudication replay](#preserve-missingness-and-disagreements).

### Bounded confidence transition

In the narrow documented transition, bind the prior moderate assessment to its revision, claim and rationale. Two supporting reports with a declared common basis contribute once; a separate same-scope contradictory finding warrants a written reason for lowering confidence, not arithmetic on scores. Preserve every locator. Declared separate lineage is not independently verified; other confidence transitions require review. See the [checkout-only worked record](#compare-tables-and-adjudicate-evidence); this is not a standalone module contract.

### Setting-bounded corroboration

Retain anchored supporting and exception rows by study and setting. Describe corroboration only in the held settings and flag a single-setting result as unreplicated. Carry the exceptions into the summary; use [declared lineage and independent minima](#independent-minima) before treating distinct study IDs as independent. See the [regularity replay](#keep-examples-comparable-and-claims-bounded).

<a id="contribution-metric-comparison"></a>

## Contribution metric comparison

### Field-level contribution provenance

A repeated score name is not a valid comparison. For each contribution preserve its ID and each field (`metric`, `definition`, `unit`, `cohort`, `dataset`, `split`, `value`, `externalValidation`) with an individual source, revision and locator. Match exact reviewed dataset and split IDs. A shared split cannot demonstrate independent validation: record validation as `null` unless a separate held dataset ID and its anchor are supplied. Keep both records and withhold ranking or pooling for differences or shared lineage. No difference flagged is not a ranking decision. See the [field-level replay](#compare-metrics-investigate-heterogeneity-separately).

### Published benchmark access addendum

Keep the baseline register checks independent: pin task, metric/unit, version, split, result source and run conditions, including training label access. Then check two separately declared fields (`used` or `not-used`): test instances entering training (`trainingTestNodes`) and target labels entering validation (`targetValidationLabels`). For example, a test instance may be used unlabeled in training, while target labels may be used for selection even when fitting did not see them. A difference blocks direct comparison; incomplete access leaves it unresolved. A match here does not compare scores or replace baseline review. See the [benchmark access replay](#distinguish-disagreement-from-a-comparison-gap) for the optional checkout register pointer; this addendum does not require a sibling skill.

<a id="coverage-and-gap-audits"></a>

## Coverage and gap audits

Define the universe before looking for gaps. Keep review scope, attempts, study fit, declared independence and connectivity separate. These checks neither run a search nor prove completeness or clinical applicability.

### Reviewed outcome grid

Use the positional `coverageMatrix(populations, outcomes, rows)` contract for one anchored row per population × outcome. Record eligibility, completed/unsearched search, comparable/incomparable/undetermined fit and reviewed study IDs and anchors. A possible gap requires an eligible, completed, comparable cell with no reviewed studies; distinguish all other states. Record representation, subgroup-result resolution and independent external validation separately: inclusion does not establish subgroup measurement, and measurement is not external validation. Keep unknowns in each field. The [reviewed-outcome replay](#report-apparent-coverage-gaps-without-treating-missing-information-as-a-null-result) leaves clinical recommendation scope open.

### Attempt-aware endpoint grid

The object-form `coverageMatrix({ populations, endpoints, cells, studies })` records a full crossed grid, scope and exclusion reasons, planned attempt IDs and statuses, and anchored study observations with coordinate and reviewed fit. Extract method and definition before assigning fit. Only completed eligible cells with no records are unsupported gap leads. Incompatible-only is incomparable; failed/partially run is incomplete; wholly unrun is unsearched. Excluded cells stay outside the eligible denominator and attempts remain visible in occupied cells. A zero list proves neither completion nor a null effect. See the [attempt replay](#map-scope-before-proposing-a-lead).

### Three-channel frontier hold

Keep survey, deep reading and implementation channels separate. A checked channel needs its own anchor; checked implementation also needs a pinned revision. A pinned but pending implementation does not fill the channel. Hold ecosystem-wide synthesis until checks are recorded; checklist completion still does not demonstrate completeness or efficacy. See the [frontier replay](#hand-off-a-pending-decision-or-a-held-synthesis).

### Independent minima

Declare strata and minimum independent collections before counting. Reconcile reports with existing dependency groups and unresolved paths. For each report retain ID, source pin, stratum, collection and a locator documenting a break in lineage. Count a shared collection once. Unresolved or conflicting groups contribute no credit; different report IDs and missing overlap declarations are not independence. Keep open minima on the worklist; meeting one does not prove completeness or fitness for another question. See the [independent coverage replay](#count-independent-coverage-then-audit-missing-comparisons).

### Verified link gaps

Declare nodes, candidate cells, search status and priority first. Link IDs with verified status, lineage and locator; preserve pending links without counting them as verified. Sort gap follow-up by descending priority, then ID. Empty and unsearched is unknown, not a negative finding. Distinguish one verified lineage from pending links; a node with no verified incident edge is isolated in the verified network. See the [coverage audit replay](#count-independent-coverage-then-audit-missing-comparisons).

### Modifier-aware bridge

For a proposed three-node bridge, retain distinct endpoints and edge IDs; verified legs require study, exact reference and reviewed modifiers. Compare relevant modifiers on both legs (e.g., introductory versus advanced participants). Missing or mismatched values block the indirect comparison despite connectivity. Report supported legs, components and unsupported comparisons separately. Agreement passes only a screen; it neither establishes transitivity nor authorizes an estimate. See the [bridge replay](#count-independent-coverage-then-audit-missing-comparisons).

### Descriptive stop and population fit

Record incomplete channels and a stopping reason. Compare reviewed pairs descriptively: disconnected sets withhold a network conclusion; connectivity alone never allows pooling and is not validation beyond this comparison. Separately record the target and each anchored population’s actual scope and direct, mismatched or unreviewed fit. Hold rollup if any fit remains unreviewed or no direct entry exists; confirmed mismatches are separate indirect context. First-year and returning workshop leaders are not exchangeable just because they share a label. See the [descriptive replay](#coverage-comparison-connectivity-and-population-fit).

<a id="coverage-certainty-and-evidence-interpretation"></a>

## Evidence synthesis: coverage, certainty, and interpretation

Use this supplement with the synthesis handoff for already-held records. Preserve the original definition, measure, unit and window with the handoff; the checks here add narrower decisions rather than replacing the pooling or outcome-applicability checks. The examples and all their review labels are fictional classroom records. Nothing here runs a search, verifies source bytes, grants approval, reviews a person or establishes scientific support.

From the source checkout root, replay the shared fixture with `node --test test/research-evidence-synthesis/scripts/check-evidence-interpretation-and-disclosure.test.mjs`. The sibling module `scripts/check-evidence-interpretation-and-disclosure.mjs` exports functions over parsed records; it is not a command-line program. An anchor is a unique record `id`, exact `locator` and `revision` within that ledger. Keep private source provenance separately from these publishable example labels.

### Outcome certainty and disclosure

`outcomeProfile(outcomes)` records two independent checks: is there an outcome-specific certainty rationale, and is its denominator permitted for release? Use `denominator.status` of `reported` (with `value`), `suppressed`, or `missing`. Supply only permitted aggregates; do not put confidential counts into the worklist. A suppressed or missing denominator yields no count, event count or estimate. Do not reverse-calculate hidden counts from other totals or scores. A study appraisal score supplies neither a rationale nor a grade.

For a sparse subgroup, report the permitted eligible and event counts separately from the supplied grade (`certaintyGrade`, `certaintyRationale`). Include a supplied estimate only with an explicit release decision (`releaseEstimate`), an ordered interval that contains it, and an `estimateLimitation` such as wide uncertainty or incomplete follow-up; otherwise record withholding. The example uses puzzle follow-up, not patients. `reviewStatus` is a supplied status, not proof anyone reviewed the result. The helper does not compute grades, estimates or recommendations. Use the existing outcome crosswalk for tracing result- and gap-specific downgrade proposals.

### Qualitative translation and evidence roles

`translateConstruct({ theme, reviewerInference, excerpts })` keeps each anchored excerpt's `studyId`, participant `account`, `authorDefinition`, and `authorInterpretation` distinct from the reviewer's `mappingReason` and higher-order inference. A mapping can be contested; label its relationship `supports` or `challenges` and retain the challenge under the same theme. Do not normalize differing uses of a construct into a single author definition. If a needed negative-case review is missing, keep the interpretation open; do not invent a contradiction to pass the check.

`annotateRoles(rows)` records a reviewer-assigned `role` and anchored `reason`. Compare scope and question for a `rival`, a transferable procedure for a `method analogue`, and background contribution for a `contextual citation`. Use `provisional` when overlap cannot be resolved from the accessible passage. The checker does not infer relevance from venue or assign the role.

### Streams and reporting gaps

`compareStreams(rows)` separates `observation`, `simulation`, and `decision` streams. Supply a common `scope` (including unit and window) before comparing numeric `value`s. Mark each stream `reviewed` or `unreviewed`; an unreviewed stream remains in the handoff but is not compared or counted as a reviewed observation record. A difference between held observation-role and simulation-role values is descriptive. Mock entries never become real observations, and a decision entry does not show a decision was implemented.

`reportingBiasAudit({ studies, diagnostic })` retains eligible unavailable entries, using `availability` (`available` or `unavailable`) and exactly one audit disposition per eligible row: `assessed` (a supplied assessment exists), `plausible` (reason to investigate without an assessment), or `unassessed` (insufficient coverage). Record a `reason` for each; the three counts sum to the declared eligible list, not the unknown universe. The `diagnostic` carries `status` (`withheld` or `supplied`), `reason` and distinct `pointIds` referencing available rows. Use the same supplied assessment or withholding wording in the caption, companion table, and narrative; points retain their anchors. The helper does not compute a diagnostic. An asymmetry signal or lack of a test does not establish the cause or absence of bias.

### Coverage, comparison connectivity, and population fit

`synthesisMode({ channels, comparisons, populations, target, stopReason })` keeps incomplete `channels` visible and does not infer exhaustive coverage even if all held channels are labeled complete. Supply the reviewed comparison pairs as `comparisons`; disconnected sets stop a network conclusion, and connectivity alone is not sufficient for pooling. This is a descriptive-only handoff with an explicit stopping reason, not a network analysis.

Assess population fit separately from channel coverage. Supply the declared `target` and anchored `populations` with each entry's actual `scope` and `fit` (`direct`, `mismatch`, or `unreviewed`). Hold rollup if fit still needs review or no direct entry is available. Retain confirmed mismatches in a separate waypoint as indirect context; never silently pool them into the target. The fictional register and guidance in the fixture cover first-year and returning workshop leaders, respectively. Similar names are not evidence of population equivalence.

### Scope left open

The five domain-specific biological interaction graph units remain open. This supplement does not reconstruct, enrich, or map biological networks, and the descriptive comparison connectivity check is not evidence for those graph units. No clinical report, clinical applicability decision, or actual expert review is demonstrated by the educational replays.

<a id="dated-measurement-brief"></a>

## Dated measurement brief

### Typed cells

Pin each cell by ID, field and source. A numeric cell requires a finite value and unit; a missing cell takes a reason and no value; a text cell keeps the supplied string. Report mixed units within fields rather than ranking or silently converting them. Render from typed cells so zero cannot be conflated with missingness. See the [matrix replay](#record-what-can-be-combined-before-computing).

### Release date reference date and definition

Keep ISO release date and reference date separate. Each release has an ID, jurisdiction, series, reference date, coverage, unit, value, anchor and supersession link. Replacement requires a later release date and the same jurisdiction, series, reference date and definition; broader or narrower coverage is a different definition. Record rating IDs, jurisdictions, scales, values and anchors as separate cells; incompatible scales are not pooled. Compare to the declared expected jurisdiction slots without imputing missing releases. Keep the outlook separate: a revision to a measurement is not support for a forecast. See the [dated-measure replay](#compare-dated-measures-without-pooling).

<a id="effect-compatibility-and-pooling"></a>

## Effect compatibility and pooling

Use reviewed definitions and exact report anchors. Eligibility, arithmetic, dependence and model choice are separate checks. None of these patterns approves a synthesis or creates clinical guidance.

### Fixed-study non-pooled handoff

Pin protocol revision, target outcome, estimand, measure, unit, window and compatible designs. Preserve unique screened reports with included/excluded dispositions and reasons; link each inclusion to a study. Supply one extraction per included study for the target outcome with the contributing report, effect definition, result and locator. Keep aliases without counting them as independent estimates. A rate ratio and a nonconvertible ordinal rank, or an incompatible design, get separate qualified narratives and an explicit no-pool reason, not a fabricated conversion or ranking. Carry the missing appraisal and [outcome-specific certainty disposition](#result-level-appraisal-and-certainty-rationale). Matching definitions still need model and pooling review. See the [fixed-study replay](#lock-the-study-set-then-separate-synthesis-from-certainty); this supplements the non-pooled handoff, not the CLI.

### Cumulative update

Pin before/after revisions and the target population, outcome, contrast, window and unit. Accept new reports only when the estimand matches exactly, canonical study identity is not a duplicate and independence is marked reviewed. Keep report anchors, effects and standard errors, prior and updated estimates and 95% intervals, and all exclusions with reasons. If no arrival qualifies, carry the previous calculation unchanged. The [arithmetic replay](#record-what-can-be-combined-before-computing) uses common-effect inverse variance and normal intervals; it does not validate the model, lineage or independence.

### Reviewed effect conversion

Pin each row’s construct, unit, contrast and design. An independently estimated effect with an exact, reviewed reverse contrast changes sign but not standard error. Converting minutes to seconds multiplies both by 60. Keep different constructs and unsupported conversions separate. A paired effect without paired variance is withheld, not treated as independent; paired conversion is outside the replay even when variance is provided. See the [conversion replay](#record-what-can-be-combined-before-computing).

### Indirect effect withholding

Retain study, path, estimand, scale, reported effect and anchor. Withhold direct pooling across unlike scales or estimands. Multiple paths from the same study require separately reviewed dependence; this check does not ingest or infer covariance. Preserve the separate estimates without interpreting them as causal findings. See the [indirect effect replay](#record-what-can-be-combined-before-computing).

### Descriptive heterogeneity

On already reviewed same-scale records, keep anchored effects, design and moderator beside a separate declared center, outlier distance and minimum study count. Report outlier flags separately from moderator variation; no within-design variation leaves that contrast design-confounded. Below the declared floor, regression stays unjustified. A fixture threshold is neither a general rule nor a reason to discard a result. Do not fit a model or estimate. See the [heterogeneity replay](#compare-metrics-investigate-heterogeneity-separately).

<a id="evidence-item-report-replay"></a>

## Local evidence item report

From the `research-evidence-synthesis` skill directory, run this with Node.js to convert a small reviewed worklist. The example uses a fictional maze puzzle; it needs no files, services, or packages.

```sh
node --input-type=module -e 'import {buildEvidenceReport} from "./scripts/build-evidence-item-report.mjs"; const result = buildEvidenceReport({schemaVersion:1,schema:{categories:[{name:"Maze",aliases:["迷宫"]}],fields:[{name:"Moves",aliases:["步数"]}],contentsMetrics:["Moves"],uncertaintyMarkers:["待确认"],hideUncertain:true},items:[{id:"p1",category:"迷宫",fields:[{name:"步数",value:18,uncertaintyMarker:"待确认"}]}]}); console.log(result.markdown);'
```

`buildEvidenceReport(input)` takes a parsed version 1 JSON worklist. It returns `markdown`, the normalized `items` (including each untouched original item), a `normalization` log and an `uncertainty` list. Retain these records together; the report is not a substitute for the original extractions.

- Declare category and field spellings as `{name, aliases}`. Use exact reviewed spellings; no case folding, translation, or guesses. A spelling may be registered only once per definition list. Unknown categories are flagged. Undeclared fields are logged and preserved in the returned object, not displayed as canonical fields.
- Give each item a unique ID starting with a lowercase ASCII letter or digit and containing only lowercase ASCII letters, digits or hyphens (up to 64 characters). The converter uses that ID for its Markdown anchor, independent of sorting and labels. View the report in a Markdown renderer that supports tables and permits explicit HTML anchors; renderers that strip those anchors may not navigate the links.
- Supply fields as `{name, value}` or `{name, value, uncertaintyMarker}`. Values may be nested JSON; supported nested values render as compact JSON text. Declare marker spellings in `uncertaintyMarkers`; an undeclared marker or two fields resolving to the same name is an error. An unmarked value is not a finding of certainty.
- Select up to eight distinct canonical field names in `contentsMetrics`. That order becomes the contents table column order. A dash means absent or hidden from that display, not zero. With `hideUncertain: true`, uncertain values are omitted from the contents and item body but preserved in item records and the appendix, where each entry links to its item and retains its marker and value. With `false`, declared uncertain fields also display with an uncertainty label.

The module accepts 1–128 rows, up to 64 fields per row, and bounded JSON depth and size. Validate the original JSON before parsing if your input process must reject duplicate JSON keys; the module takes parsed data and cannot detect keys already discarded by a parser. It does not validate source revisions, evidence quality, reviewer decisions, or pooling eligibility. Do not treat the report as de-identification: uncertainty values and undeclared fields may remain in its outputs.

<a id="frozen-corpus-adjudication-and-survey-appendix"></a>

## Offline synthesis evidence checks

These checks operate on supplied records. The replay uses fictional reading-room observations, service records, and toy reference editions. A matching pin demonstrates consistency within the replay, not the authenticity, relevance, or scientific quality of a source. Nothing here creates a clinical recommendation, verifies an external search, or records a human approval.

### Freeze the corpus and the rendered evidence

Supply a cutoff, a held title catalog, and indexed exports with exact work IDs, publication dates, and revision pins. `corpusCitationAudit` keeps post-cutoff records and cross-index revision disagreements out of the pool. Title queries produce cached suggestions within the import; exact-title and fuzzy suggestions never admit records on their own. Check each draft citation against both the pool pin and the work revision. An in-pool matching revision does not establish that the paper supports the claim.

Use `sealPacket` to bind rendered paragraphs to their source revisions, locators, excerpts, and dispositions. Record a contrary passage as contrary and a retrieval failure as failed, not as a negative finding. `auditPacket` reuses the existing source revision impact check over passage fingerprints, so a changed excerpt or source revision reopens only dependent claims. It blocks the old rendered packet while retaining the current contrary and failed records. An evidence-current result is not permission to publish.

### Preserve missingness and disagreements

- A version-1 `sessionManifest` declares required output IDs and includes the present outputs with SHA-256 over each JSON row array. A present, pinned `[]` is an empty output. A missing required output makes the session incomplete. Keep the imported decision as supplied, including `null`.
- `reconcileReferences` keeps labels with their original release, definition, locator, and pin. An uncovered pair is unknown; different vocabularies are not treated as equivalent. The existing unit conversion gate can withhold incompatible measurements; neither a unit match nor a reported label yields an action recommendation.
- `adjudicate` groups declared source lineage, keeps dated versions and attribution, and withholds claims based on unavailable revisions. It reuses scoped comparison to locate population differences. A shared cohort is not a second vote; opposite findings remain visible with an unresolved verdict.
- `mapNeeds` separates a documented missed referral (subgroup, care transition, and locator) from a passage that reports prevalence only. `scopedBrief` reports dated observations and missing source windows, names the directly opposing evidence in scope, and withholds a population-wide inference.

### Keep the appendix narrower than the working index

Use `surveyComparison` with a versioned paper catalog, subsection briefs, table field schema, and a declared profile. Keep every comparison in the internal index, including rows that cannot be published. Route unknown keys, unit mismatches, and missing mandatory located anchors to the responsible subsection. Leave full-text-only fields empty for abstract-only material. The draft crosswalk binds a supplied sentence to its comparison and paper revision; it does not verify the sentence's meaning. Appendix candidates include only unblocked rows and comparable units within each table. A missing table minimum, row-cap violation, blocked row, or stale sentence link holds the packet; candidate tables are then previews only.

From the repository checkout root, replay the shared fixture with `node --test test/research-evidence-synthesis/scripts/check-revision-bound-evidence-and-citation-admission.test.mjs`.

<a id="frozen-corpus-and-citation-reconciliation"></a>

## Frozen corpus and citation reconciliation

Set the boundary before summarizing: a dated snapshot, exact work identities and independently held revisions. The examples are fictional and neither corpus membership nor bibliometrics establishes support for a claim.

### Dated corpus bins and held citation counts

Record the capture date, inclusive year window and coverage status by year. Fold only matching metadata for the same ID, retaining both row indices; reject conflicting duplicates. Bin missing years and missing or ambiguous journals as unknown. In the [held-corpus replay](#reconcile-a-dated-corpus-and-withhold-incompatible-comparisons), six works reconcile to six in each view, one unknown in each; unavailable 2021 and unqueried 2024 are not observed zeros. Coverage of references is separate from year coverage. The checkout replay also witnesses a sibling projection: C1 and C2 share R1 and R2; a repeat C1 → R1 keeps both locators but the co-citation weight is two distinct citing works. That witness is not a synthesis-only calculation.

For an h-index comparison, record capture date or unknown, provider, inclusion policy, declared coverage and nonnegative integer counts, deduplicated to one per included work. The journal-only h=3 and journal-plus-proceedings h=2 are not comparable across policies. Counts of 8, 4, 3 and 1 yield h=3, but the undated partial comparator is withheld. The replay requires the same provider and inclusion policy, complete coverage, and an equal known capture date for both snapshots. Withhold the comparison as `different-capture-dates` when two known dates differ. Matching declared scope does not establish data quality or authorize author ranking. The table and count checks do not verify the independent source pins.

### Cutoff-bound citation admission

Freeze the cutoff, held title catalog and indexed exports with exact work IDs, publication dates and revision pins. Hold post-cutoff records and revision disputes between indexes out of the pool. Exact and fuzzy title suggestions are import-local leads, never admissions. Verify each proposed citation against both the pool pin and that work’s revision; passage support is a separate judgment. See the [cutoff replay](#freeze-the-corpus-and-the-rendered-evidence).

### Dated affiliations and citation coverage

Add anchored author–affiliation records with inclusive start and end years without rewriting earlier work under a later affiliation. Apply the duplicate rules above and record citation coverage (`complete`, `partial`, `unknown`) separately from whether works are accounted for. Use the held-count comparison gate rather than interpreting complete work rows as complete citations. See the [affiliation replay](#keep-provenance-separate-from-verification).

<a id="held-contribution-intake"></a>

## Held contribution intake

### Saved comparison intake

Preserve the anchored comparison ID and each contribution’s ID, imported claim, locator and optional metric. An absent metric property is missing, not zero or not applicable. Every claim enters as unverified regardless of its imported status; a new evidence decision requires a checked primary source and locator. See the [saved comparison replay](#keep-provenance-separate-from-verification); its optional checkout narrative receipt is separate, not evidence for the intake decision.

### Staged receipts and separate reviewed support

Preserve held job ID, declared transfer scope and receipt order. Each receipt repeats job and scope, has its own ID and anchor, records its supplied date and is partial or terminal final. The claims remain unverified on import. To link separate held review, require exact matching claim ID and text on a distinct anchored source revision; an export citation or self-reported verification is not enough. Quarantine unmatched claims. Receipt metadata does not prove transfer, independently verify review, grant permission or dispatch work. See the [staged receipts replay](#record-received-evidence-without-dispatch).

<a id="held-evidence-ledger-and-measurement-brief"></a>

## Held evidence ledger and brief

Use this R10 supplement with already-held, review-scoped records. The module projects parsed local data; it does not scan a filesystem, read source bytes, dispatch jobs, grant transfer permission, pool measurements, or compute a statistical diagnostic. The shared acceptance fixture uses fictional paperwork and card exercises only. Review labels in the fixture describe input roles, not observed reviewer work.

From the source checkout root, replay the shared fixture with `node --test test/research-evidence-synthesis/scripts/check-held-evidence-index-and-receipts.test.mjs`. The sibling module `scripts/check-held-evidence-index-and-receipts.mjs` exports the functions below and is not a CLI. Keep actual source identities and authorization evidence outside the fictional fixture.

### Refresh and query a revisioned note index

Call `refreshClaimIndex(null, { notes, followUps })` for a first import. Persist the returned `snapshot` as permitted JSON if another session needs it. Call `refreshClaimIndex(previousSnapshot, { notes, followUps })` with new revisions or path updates; notes omitted from the import are retained. A note has a unique revision `id`, stable `paperId`, `sourceSha256`, `path` (a relative Markdown waypoint), `supersedes` (a predecessor revision ID for the same paper, or `null`), `edges` and `claims`. Supply the predecessor history; branches and ambiguous current revisions are rejected. Reusing a held revision ID permits only a path change, not replacement of held evidence.

- Each edge has an `id`, `type` (`authored-by` or `discusses-construct`), `target` (author or construct ID), exact `locator` and `review` (`reviewed` or `unreviewed`). Keep locators relative to the anchored source revision.
- Each claim has an `id`, `topic` (a construct with a reviewed edge), `proposition`, `polarity` (`affirms` or `denies`), matched `scope` fields (`population`, `outcome`, `comparator`, `window`), `excerpt` and its exact `locator`. Supply the common proposition and scope after checking comparability; the index does not infer equivalence from wording similarity.
- `followUps` is the full pending queue when supplied, or the previous queue when omitted. Each entry has `id`, `topic`, `note` and a queue `locator`. Follow-ups are returned separately and never count as grounded evidence.

`pages` is a deterministic map of paper and construct view names to navigation rows. It is regenerated in memory, not written to disk. `changedPages` lists new or changed projections, including pages affected by a renamed note; replaying the same import returns an empty diff. `queryClaimIndex(snapshot, { topic, author })` filters using reviewed edges only and returns typed relations, their locators, and held claims with revision and supersession status. Omit `author` to query all held notes for the construct. Opposing claims from different papers are paired only when the declared proposition and all scope fields match exactly. The pairing is a lead for review, not an empirical verdict; a superseded claim is historical, not an independent current result.

### Compare dated measures without pooling

`measurementBrief({ releases, ratings, expectedJurisdictions, outlook })` retains dates and definitions. Each release supplies `id`, `jurisdiction`, `series`, `releaseDate`, `asOf`, `coverage`, `unit`, `value`, `supersedes` and `sourceId`, `sourceSha256`, `locator`. Use ISO calendar dates; `asOf` is the reference date, not the publication date. A replacement must have a later release date and match jurisdiction, series, reference date and definition. Keep broader or narrower coverage as a separate definition. Ratings supply `id`, `jurisdiction`, `scale`, `value` and their source anchor. The existing mixed-matrix check retains incompatible scales as separate cells. The brief labels pooling withheld, leaves missing release slots unresolved (no imputed rows), and does not use a revised measurement to support an outlook.

### Record received evidence without dispatch

`intakeReceipts({ jobId, transferScope, exports, reviewedSupport })` preserves an already-held job identifier, declared transfer scope and receipt order. A receipt has `id`, the same `jobId` and `transferScope`, `stage` (`partial` or terminal `final`), `receivedOn`, its source anchor, and `contributions` with `id`, `claim` and report `locator`. Receipt dates are supplied metadata, not observed timing. The existing contribution intake treats every imported claim as unverified. Linking to held review requires a separate `reviewedSupport` row with matching claim ID and text and a distinct anchored source revision; a citation in the export or an export's own verification flag cannot fill that role. Quarantine unmatched claims instead of treating them as evidence. This does not independently verify the held review, authenticate a receipt, or show a real transfer occurred.

### Carry a held small-study diagnostic with its point provenance

`auditHeldSmallStudyEffects({ studies, diagnostic })` extends the existing reporting-bias audit. Supply the existing study identity, `revision`, `locator`, availability, audit status and reason. Each used diagnostic point needs an available, assessed study with a finite `effect` and positive finite `spread` on the declared scale. `diagnostic.pointIds` enumerates the actual diagnostic subset. A local gate withholds the test statement when fewer than ten assessed points were used or no qualifying held result was supplied; ten alone does not justify a test. With sufficient points, supply the held `finding: 'small-study-effects-reported'` and the diagnostic's separate source anchor to carry that statement forward. The caption, table and text share one status and wording; each returned point links its effect and spread to the study revision and locator. Neither the points nor a supplied signal establish the presence, absence or cause of reporting bias.

<a id="held-evidence-review"></a>

## Review evidence before carrying it into a decision

Use these checks on reviewed, held records. They preserve where a statement came from and identify when the evidence cannot support a comparison, interpretation, or recommendation. The examples use an invented reading-room program. The checks do not fetch evidence, grant permission, appraise sources, or execute recommendations.

### Replay a scenario comparison

From the checkout root, start `node --experimental-repl-await` (or a current Node REPL with top-level `await` support) and enter:

```js
const { scenarioComparison } = await import('./skills/research-evidence-synthesis/scripts/check-independent-coverage-and-synthesis-readiness.mjs');
scenarioComparison(
  [{ id: 'register', ref: 'tally:r1:desk-total', window: 'week 1', hoursChange: 0, headcountChange: 0 }],
  [
    { id: 'optional', horizon: 'quarter 1', assumption: 'Optional sign-in template', exposureByGroup: [{ group: 'desk', share: 0.8 }] },
    { id: 'standard', horizon: 'quarter 1', assumption: 'Standard sign-in template', exposureByGroup: [{ group: 'desk', share: 0.95 }] }
  ]
);
```

The register records unchanged headcount; the two scenarios model high task exposure. Neither establishes job displacement. The existing comparator keeps the observed and modeled windows apart and returns no displacement conclusion.

### Work with held passages

In the same REPL, import the other checks:

```js
const checks = await import('./skills/research-evidence-synthesis/scripts/check-held-evidence-review.mjs');
```

A passage takes `{ source, line, quote }`; the source takes `{ sourceId, version, sha256, text }`. Supply the lowercase SHA-256 digest of the full UTF-8 text, a one-based line number, and the exact line. The existing reading ledger checks the digest and locator. An exact quote does not verify that a proposed interpretation or paraphrase is sound.

- **`closeReading({ readings, laterContext })`**: Supply two `{ id, year, passage, inference }` readings anchored to different lines or sources, then `{ year, passage, proposedInference }` from a separate source later than both readings. For example, a charter promises access to all readers but also requires names on a roll. Keep both readings. A later handbook's definition of open access cannot, by itself, resolve what the charter originally meant.
- **`detailCoverage({ details })`**: Make a row for each decision-critical detail, with `{ id, category, source, summary }`. Cover `adverse-finding`, `exposure-boundary`, and `dependency`. The source and summary carry their own exact locators. If the detail does not survive, pass `summary: null` and explain why in `omissionReason`. A faithful paraphrase is enough; matching wording is not required. Have a reviewer check that the paraphrase retains the consequence, boundary, or dependency.
- **`capabilityBrief({ claim, excerpts, proposedRecommendation })`**: For each excerpt, supply `{ id, sourceClass, stance, passage }`. If a held `public-manual` and separate `fixture-authorized-note` oppose each other (`supports` vs. `opposes`), preserve both citations and withhold the dependent recommendation. The fixture class names do not constitute permission for actual notes.
- **`policyBrief({ windows, targetScope, excerpts, proposedRecommendation, unresolvedCheck })`**: Supply an ordinance, news account and incomplete local dataset. Each excerpt has `{ id, sourceClass, authority, stance, scope, on, windowId, passage }`; classes are `ordinance`, `news-account`, `local-dataset`, and stances are `context`, `supports`, `opposes`. Declare the attempted scope and windows with `{ id, start, end, channel, status }`, ISO dates, and `supplied` or `missing` status. The existing scoped brief selects directly opposing in-scope accounts as the strongest alternatives; it does not rank ties. The handoff adds source authority, discrepancy links, a stopping reason, and a proposed next step bounded to the target scope. Record which missing check could reverse the proposal. Do not infer a population effect from the supplied windows.

### Compare tables and adjudicate evidence

- **`publishedComparison({ tables, contrasts })`**: Supply two versioned tables (`{ id, version, rows }`) and proposed row pairs (`{ id, leftId, rightId }`). Each row has `{ id, label, locator, definitionStatus, sparse, count }`, with `definitionStatus` of `single` or `merged`. Set `count: null` when the publication does not disclose it, and mark sparseness only if the source reports it. Withhold affected contrasts. A repeated label does not prove equivalent definitions; a merged label does not license splitting its count.
- **`confidenceLedger({ prior, sources, findings, propositions })`**: Use reviewed source lineage and scoped findings as for the existing `adjudicate` check. Bind the prior with `{ revision, claimId, rating: 'moderate', rationale }`. This narrow transition covers two supporting reports with a declared shared basis and a separate same-scope contradiction. Keep every locator, count the twins as one contribution, and lower confidence with a written rationale rather than averaging scores. A declared separate basis and cohort are not a verification of real-world independence. Other confidence transitions need separate review.

Clinical reference reconciliation remains open. Fictional administrative records do not validate annotation grades, clinical supersession, assay context, or interaction coverage. No native reference source, real permission, or human decision was checked.

<a id="independent-coverage-and-synthesis-decisions"></a>

## Evidence coverage and synthesis decisions

Use this supplement with the synthesis skill's reviewed inclusion, extraction and appraisal ledgers. Keep the protocol and evidence locators pinned in the private audit. The companion module exports local checks over already-held declarations; it does not read sources, search, verify an extraction, establish independence or compute a pooled estimate. The workshop records in the shared replay are fictional, not evidence of real observations, scientific support or external work. From the source checkout root, replay them with `node --test test/research-evidence-synthesis/scripts/check-independent-coverage-and-synthesis-readiness.test.mjs`.

### Count independent coverage, then audit missing comparisons

1. Declare coverage strata and the minimum independent collections required in each before counting. Run the existing dependency grouper first. `independentCoverage(grouping, reports, requirements)` reconciles its `groups[].evidencePaths` and `unresolvedPaths` with the reports. Supply `{id, sourceSha256, stratum, collection, lineageBreakRef}` per report and `{id, minimum}` per stratum. An anchor must document why the declared collection is separate from the others being counted; different reports or missing overlap declarations do not suffice. Shared-collection reports contribute once; unresolved or conflicting groups get no credit. Keep investigating open minima. Even met minima do not prove completeness or adequacy for another question.
2. Declare a coverage universe rather than deriving it from returned records. `coverageAudit(nodes, cells, edges)` uses node IDs; cells carry `{id, search, priority, links}`. A verified link has an ID, verified status, lineage and locator; pending links remain visible. Set priority in advance based on the importance of closing each gap (higher first, ties by ID). An empty unsearched cell is unknown, not a negative finding; distinguish it from one verified lineage and from pending links. A node with no verified incident edge is isolated in the verified network, even if an unverified edge is proposed.
3. `indirectFeasibility(nodes, edges, [a, b, c], modifiers)` requires edges with IDs, distinct endpoints `a` and `b`, a `verified` flag and, for verified edges, `studyId`, `ref` and declared modifier values. Review each relevant modifier across both legs of the proposed bridge (e.g., intro vs advanced participants). Missing or mismatched values block the proposed indirect comparison even when the nodes connect. Matching declarations pass this screen only; they do not establish transitivity or authorize an estimate. Report components and unsupported comparisons separately from the study-linked legs.

### Lock the study set, then separate synthesis from certainty

- `synthesisHandoff(protocol, screened, extractions, appraisal, certainty)` pins the protocol revision, target outcome, estimand, measure, unit, window and compatible designs. Give each screened report a unique ID, an included/excluded disposition and reason; link included reports to study IDs. Supply one extraction per included study for the target outcome, including the contributing report, definition, result and exact locator. Aliases remain in the handoff but do not add independent estimates. The gate withholds pooling for an incompatible design or effect definition (e.g., a rate ratio versus a nonconvertible ordinal rank). Do not invent a conversion or compare these magnitudes; retain each with a qualified narrative, an explicit no-pool reason, missing appraisal and outcome-specific certainty disposition. Even matching definitions still require separate modeling and pooling review.
- `certaintyProfiles(results, appraisals, proposals)` takes one result per study per outcome. Each result carries `studyId`, `outcome`, `design`, `ref`, and, when available, `uncertaintyRef` and reviewed `lineage`. Record `denominatorStatus: 'suppressed'` explicitly rather than converting the denominator to zero. Each appraisal has its own ID, study, outcome, design, version and locator; preserve reporting completeness separately from result-level risk of bias. A result can be well reported and biased, or poorly reported with unresolved bias. Select a design-appropriate rubric before appraisal and preserve its version and evidence.
- Each certainty proposal uses the outcome ID, judgment, rationale and cited `studyIds`. Explain the outcome-specific basis, including relevant precision or missingness, not a checklist total. A missing rationale, missing uncertainty, suppressed denominator and missing appraisal are separate flags. Leave an unsupported judgment unassessed. Declare `upgradeForReplication` when agreement across independent collections is part of the rationale; two directions from the same collection do not qualify. The module records a supported-in-form reviewer rationale, not an independently established rating or application of a named certainty framework.

### Keep examples comparable and claims bounded

- `marketCoverage(scope, entries, marketTotal, growth)` compares only a common market definition, geography, period and unit. Use a reviewed full-slice denominator; log its provenance privately. Each entry has an ID, locator and kind (`participant`, `substitute`, `trade`); a participant's unknown amount is `null`. Keep substitutes separate; exclude trade statistics and incompatible slices from the comparison. Known shares of 50% and 30% give 80% coverage, not a rescaled whole market. Leave missing shares unresolved and withhold full-market concentration. Growth has a rate and horizon and is an assumption, not a finding.
- `scenarioComparison(observed, scenarios)` holds the observed record's window, hours and headcount apart from each scenario's horizon, assumptions and projected exposure by group. In the fictional example, unchanged month-one headcount and two longer-horizon exposure scenarios establish no displacement conclusion.
- `regularityRecord(observations)` retains study IDs, settings and locators for both `supports` and `exception` rows. Report corroboration only within the held settings, carry exceptions alongside it, and mark a single-setting observation unreplicated. Distinct declared study IDs are not themselves independence evidence; apply the lineage check before making a stronger claim.

<a id="market-slice-coverage"></a>

## Market slice coverage

### Scope-specific denominator

Compare only a shared definition, geography, period and unit. Pin the independently reviewed full-slice denominator separately from located participant, substitute and trade records. Leave unknown participant amounts `null`; report substitutes separately and exclude incompatible slices and trade statistics from participant comparisons. Known shares of 50% and 30% cover 80% of the slice, not a smaller whole to renormalize. Retain unresolved shares and withhold full-market concentration. Record a growth assumption with rate and horizon, not as an observed finding. See the [fictional market replay](#keep-examples-comparable-and-claims-bounded).

<a id="observations-and-scenarios"></a>

## Observations and scenarios

### Observed window and hypothetical exposure

Keep observed window, hours and headcount changes on anchored observation rows. Record each scenario’s horizon, assumptions and exposure by group separately. Unchanged month-one headcount and longer-horizon exposure projections do not establish displacement. In the [worked scenario replay](#replay-a-scenario-comparison), week-one hours and headcount are unchanged even though two quarter-one scenarios project different desk exposure. That example uses the [scenario comparator](#keep-examples-comparable-and-claims-bounded), not the held-evidence review module. No scenario is an observed workforce effect.

### Reviewed stream comparison

Keep observation, simulation and decision roles distinct. Compare numerical values only under a common reviewed scope, including unit and window. Retain unreviewed streams without comparing them or counting them as reviewed observations. A difference is descriptive; mock observation-role values are not real observations, and a decision entry does not show implementation. See the [stream replay](#streams-and-reporting-gaps).

<a id="outcome-certainty-and-disclosure"></a>

## Outcome certainty and disclosure

Keep applicability, appraisal, the reviewer’s certainty rationale and permission to display a result as separate evidence decisions. Use supplied reviewed declarations; none of these checks establishes a grade or a clinical recommendation.

### Result and registry gap crosswalk

Declare population, intervention and comparator, then give each benefit or harm a measure and at most one observed result per study. Anchor direction (including observed null or unclear) and directness with its reason. Registry gaps name the study, outcome, registry and locator and stay out of observed results. Cite same-outcome study IDs for indirectness and imprecision (indirectness requires a declared indirect row), and same-outcome gap IDs for missing-results proposals. In the [puzzle crosswalk](#keep-applicability-and-missing-results-outcome-specific), Workshop-C is a child proxy for adult completion; Workshop-D has unavailable completion results. Workshop-A’s discomfort interval spans both directions, and Workshop-B’s unavailable discomfort does not cancel or follow from an observed completion null. These are downgrade proposals, not GRADE judgments or verified registry coverage.

### Result-level appraisal and certainty rationale

Pin each study–outcome result, design, uncertainty reference and reviewed lineage where available. Preserve each appraisal’s ID, outcome, design, rubric version and locator. Pick a design-appropriate rubric before appraising; reporting completeness cannot stand in for risk of bias. For each judgment cite the contributing study IDs and explain outcome-specific precision, missingness or other basis. Missing rationale, uncertainty, appraisal and a suppressed denominator are distinct flags, not zero or a score. Keep unsupported judgments unassessed. If a proposed upgrade invokes replication, declare it and require agreement across independent collections, not repeated directions within one collection. This checks the form of a supplied rationale only. See the [fixed-study replay](#lock-the-study-set-then-separate-synthesis-from-certainty).

### Separate certainty from release

Record denominator status as reported, suppressed or missing; supply only permitted aggregates. For suppressed or missing denominators release no count, event count or estimate, and never derive hidden values from other outputs. For a sparse subgroup, separate permitted eligible/event counts from the supplied grade and rationale. Display a supplied estimate only with an explicit release decision, an ordered interval containing it and a limitation (such as uncertainty or incomplete follow-up). Otherwise record withholding. A supplied review status does not prove review; do not compute estimates, grades or recommendations here. See the [disclosure replay](#outcome-certainty-and-disclosure).

<a id="owner-fit-typed-edges"></a>

## Keep typed edge evidence separate

From the checkout root, run the offline fixture with the checkout's Node.js runtime:

```text
node --test test/research-evidence-synthesis/scripts/check-owner-fit-typed-edges.test.mjs
```

### Base held snapshot

Curate inert synthetic records only. Fix the release and the number of distinct directed candidate pairs, not the number of references. For each pair preserve its endpoint IDs, coverage, unmapped endpoints and evidence IDs. Each unique evidence ID belongs to exactly one pair; retain type, locator, release, support/opposition and provisional/corroborated status even when it does not count. Supply the independently held lowercase SHA-256 of the UTF-8 `JSON.stringify([release, pairs, evidence])`, preserving array and field order. The receipt binds supplied records, not source bytes or review authority.

In the [base replay](#reference-backed-interaction-snapshot), there are six pairs and seven references. One pair has current corroborated support; keep provisional-only, opposed, stale, unmapped and unavailable cases distinct. Preserve both opposed records, quarantine the unmapped row and leave unavailable coverage unknown. Generic held support is not the typed count below, and none of these outputs demonstrates biological presence or absence.

### Typed example

The fixture supplies an invented plant-network snapshot with opaque labels and two distinct source records. The expected ledger is:

| Directed pair | Reviewed evidence type | Fictional locator | Counts as verified physical in the ledger? |
| --- | --- | --- | --- |
| Plant label A → Plant label B | Curated physical | Curated sheet, row 1 | Yes |
| Plant label A → Plant label C | Literature cooccurrence | Mention index, row 1 | No |

The expected physical count is **1 of 2 candidate pairs**, even though both pairs have corroborated support within their own evidence category. The same-pair case also keeps both types visible without letting cooccurrence make stale or provisional physical evidence count.

[`typedEdgeLedger`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-synthesis/scripts/check-owner-fit-typed-edges.mjs) reuses the [held interaction snapshot check](#reference-backed-interaction-snapshot) for snapshot binding, pair coverage, evidence links and review status. The typed ledger adds `sourceSha256` to each evidence record and admits only `curated-physical` and `literature-cooccurrence`. A revision digest and locator identify the source anchor; the same anchor cannot stand for both types. `verifiedPhysicalCount` counts pairs once, only when a supported pair has mapped endpoints, available coverage, and current, corroborated, supporting curated physical evidence. Generic `supported` status is not a physical-interaction verdict.

This is a synthetic checkout replay, not a public database snapshot. The check does not retrieve a release, authenticate cited source bytes or review labels, establish a real physical interaction, or infer biological absence. A real public-snapshot demonstration would need a permitted held export and separately reviewed source records.

<a id="qualitative-translation-and-evidence-roles"></a>

## Qualitative translation and evidence roles

### Contestable translation

For each anchored study excerpt keep the participant account, author’s definition and author’s interpretation distinct from the reviewer’s mapping reason and higher-order inference. Preserve supporting and challenging mappings under the same theme without collapsing different authors’ definitions. If negative-case review is missing, keep the interpretation open rather than supplying a fictional challenge. See the [translation replay](#qualitative-translation-and-evidence-roles).

### Reviewer-assigned roles

Use an anchored reviewer reason for each role: compare scope and question for a rival, transferable procedure for a method analogue, and background contribution for a contextual citation. Mark unresolved overlap provisional when the accessible passage cannot settle it. Neither the checker nor venue identity assigns relevance. See the [role replay](#qualitative-translation-and-evidence-roles).

<a id="reporting-bias-and-held-diagnostics"></a>

## Reporting bias and held diagnostics

### Eligible availability and shared diagnostic wording

Keep all declared eligible studies, including unavailable records. Record availability and exactly one disposition with a reason: assessed (a supplied assessment exists), plausible (investigate without an assessment) or unassessed (insufficient coverage). Totals describe the declared list, not an unknown universe. Record the diagnostic as supplied or withheld, with its reason and distinct anchored point IDs from available studies. Use the same wording in the caption, table and narrative. No diagnostic is computed. See the [base reporting audit](#streams-and-reporting-gaps).

### Held point provenance and withholding

Apply the base audit first, then check the actual diagnostic subset. Every used point needs an available assessed study, exact revision and locator, finite effect and positive finite spread on the declared scale. Withhold the test statement if fewer than ten assessed points were used or qualifying held evidence was not supplied; ten alone does not justify a test. With sufficient points, carry forward only the separately anchored held `small-study-effects-reported` finding. Keep the effect/spread provenance per point and use the same status and wording across outputs. Neither asymmetry nor absence of a test establishes presence, absence or cause of bias. See the [held diagnostic replay](#carry-a-held-small-study-diagnostic-with-its-point-provenance).

<a id="revision-bound-evidence-packets"></a>

## Revision-bound evidence packets

A revision check can invalidate old evidence bindings. It cannot authenticate a source, decide export authority or approve a release. Supply independently reviewed records; the linked replays use invented data.

### Grounded answers

Give each question its passage IDs and missing items. Each passage names the question, role, verbatim excerpt and exact source/revision/locator. Lead with the bounded answer, then cite it and show unresolved items separately. Retain opposing Results and Discussion under comparable scope without judging by section name. A located Methods excerpt can answer a methods question; an unreported subgroup or unavailable supplement remains unresolved. Record differences in scope or definition as such, not as opposition. See the [grounded-answer replay](#answer-questions-and-keep-sources-current).

### Exact source revision impact

Use two independently authorized exports with distinct export IDs and stable source IDs. Bind each answer to its old export and exact `{id, sha256}` dependencies. A changed digest replaces the revision and a vanished ID removes it; reopen affected answers and retain their historical anchors. Added sources do not stale old dependencies but can change coverage. Reconcile unknown dependencies manually. This diff only checks supplied records: it does not read source bytes, recover discarded parser input or determine who approved export. See the [revision replay](#answer-questions-and-keep-sources-current).

### Rendered packet bindings

Seal each rendered paragraph with its evidence revision, locator, excerpt and disposition. Keep opposing evidence contrary and failed retrieval failed, neither an absence finding. Apply the exact dependency logic above to passage fingerprints as well as source revisions: a changed excerpt or revision reopens dependent claims, blocks the old rendered packet and retains current contrary and failed records. The packet binding and the source export are distinct schemas. Evidence-current never means publication-approved. See the [sealed packet replay](#freeze-the-corpus-and-the-rendered-evidence).

### Version 1 session manifest

Declare required output IDs, record present outputs with SHA-256 over each serialized JSON row array, and carry the supplied decision, including `null`, unchanged. A pinned `[]` is a present empty output; a missing required ID makes the manifest incomplete. A session-output pin is not a passage fingerprint or a release decision. See the [manifest replay](#preserve-missingness-and-disagreements).

<a id="revisioned-claim-note-index"></a>

## Revisioned claim note index

### Revision history projections and opposition leads

Start from `null` on first import, otherwise supply the previous snapshot. An omitted note remains held. Each note has a unique revision ID, stable paper ID, source digest, relative Markdown waypoint, predecessor ID (or `null`) and held edges and claims. Preserve predecessor history for the same paper; reject branches and ambiguous current revisions. An existing revision ID may update its path, not its evidence. Save the returned snapshot as JSON only if permitted; projections are computed in memory, not written to disk.

Keep typed authored-by and discusses-construct edges with target IDs, locators and review status. Claims need a reviewed construct edge, declared proposition and polarity, verbatim excerpt and locator, and population, outcome, comparator and window. On query, filter by topic and optional author with reviewed edges only; show locators, revision and supersession. Return deterministic paper and construct views and changed view names (including for path moves); identical imports produce no changes. Opposite polarities across different papers only pair when proposition and all scope fields match exactly. This is a review lead, not an adjudication or real-world verification; superseded claims are historical, not separate current evidence.

A supplied pending queue replaces the old queue, while omission retains it. Keep queue IDs, topic, note and locator apart from grounded claims. See the [index replay](#refresh-and-query-a-revisioned-note-index); it does not scan files, read source bytes or dispatch work.

<a id="scoped-evidence-briefs"></a>

## Scoped evidence briefs

### Located needs and scoped opposition

Distinguish a located missed referral, tagged to the subgroup and care transition, from a prevalence passage that does not document a missed referral. For a brief, declare the target scope and held dates, label missing source windows, and name the directly opposing in-scope evidence. State what the observed records cover, not a population-wide effect. See the [fictional needs and brief replay](#preserve-missingness-and-disagreements).

### Pending choice and trade-offs

Lead with the requested choice and named owner; leave approval `null`. Each option needs its own trade-off and a pointer into reviewed core passages, with the cited caveat still visible. Check support against each passage before allowing its pointer. Report an invalid pointer and a length-cap violation independently; do not silently drop a valid caveat or treat a proposal as a decision. This brief does not authorize action. See the [pending-choice replay](#hand-off-a-pending-decision-or-a-held-synthesis).

<a id="subquestion-trace-and-citation-snapshot"></a>

## Offline evidence-synthesis replays

These examples use fictional puzzle workshops and bibliographic records. The [local helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-synthesis/scripts/check-subquestion-trace-and-citation-snapshot.mjs) exports four functions for already-held records, not a CLI. It does not run searches, read source files, assess evidence, or authorize a next step. From the source checkout root, run `node --test test/research-evidence-synthesis/scripts/check-subquestion-trace-and-citation-snapshot.test.mjs`.

### Trace conflicting findings to the subquestion

Pass `traceSubquestions` three lists: `questions` (`id`, `prompt`, `status`, `conclusion`); `searches` (`id`, `questionId`, `round`, `query`, `trigger`); and `findings` (`id`, `searchId`, `studyId`, `sourceSha256`, `locator`, `result`, `relationship`). Round 1 uses `trigger: null`. A later round names an earlier `contradicts` finding on the same question. The supplied conclusion must be `narrowed` or `unresolved`.

The held `Puzzle-A` report has two locators: one for completion, the other for enjoyment. `Puzzle-B` challenges the broad completion claim in timed sessions; that finding triggers the more specific timing query. One replay narrows the conclusion to untimed puzzles; the other retains the initial and later queries and leaves the timing difference unresolved. Coverage lists both studies for completion and only `Puzzle-A` for enjoyment, but the cross-question total is **two distinct declared study IDs**, not three corroborations. The labeled contradiction is to the broad claim, not evidence of disagreement under identical conditions. These labels and conclusions are inputs, not judgments made by the helper.

### Keep applicability and missing results outcome-specific

Pass `certaintyCrosswalk` a `pico` scope (`population`, `intervention`, `comparator`), `outcomes`, and `registryGaps`. Each outcome has an `id`, `kind` (`benefit` or `harm`), `measure`, `results`, and `proposedDowngrades`. A result names its `studyId`, `population`, `applicability` (`direct` or `indirect`), `applicabilityReason`, `direction` (`positive`, `negative`, `null`, or `unclear`), quoted `result`, `sourceSha256`, and `locator`. Use one result per study per outcome. A gap has an `id`, `outcomeId`, `studyId`, `registry`, `locator`, and `status: "results-unavailable"`. Proposals use `domain`, `reason`, and `refs`: use study IDs for `indirectness` and `imprecision`, and gap IDs for `missing-results`. The helper checks that the links resolve on the same outcome and that indirectness cites a declared indirect row.

| Mock outcome | Observed studies | Proposed downgrade reason | Held registry gap |
| --- | --- | --- | --- |
| Benefit: puzzle completion | `Workshop-A` and `Workshop-B` are direct adult studies; `Workshop-C` is a child proxy | The proxy population differs from the adult target | `Workshop-D` completion results unavailable |
| Harm: wrist discomfort | `Workshop-A` is direct; the reported interval spans fewer and more reports | The interval is too broad to resolve direction in the fixture | `Workshop-B` discomfort results unavailable |

An observed null for completion is not the same as an unavailable discomfort result for that study. Neither registry gap enters the observed results; each is linked to a separate proposed missing-results downgrade. The reasons are illustrative, not GRADE judgments. No real registry coverage or certainty grade was established.

### Reconcile a dated corpus and withhold incompatible comparisons

`frozenCorpusTables` takes a `snapshotId`, ISO `capturedOn` date, inclusive `yearWindow`, `yearCoverage` rows (`year`, `status`), and `papers` (`id`, `year` or `null`, `journalCandidates`). Identical metadata for the same declared ID folds once, with both row indices retained; conflicting metadata for that ID is rejected. A missing year and a missing or ambiguous journal go into explicit `null` bins. Six held papers reconcile to six by year and six by journal, each with one unknown. The 2021 bin in this fixture is unavailable and 2024 is unqueried; neither is a demonstrated zero for the underlying corpus.

The co-citation replay exercises the existing held-citation projection on that dated corpus. `C1` and `C2` both cite `R1` and `R2`; the export repeats `C1 → R1`. Both row locators survive, but the `R1`–`R2` edge has weight **2**, one per distinct citing work. The completeness of the held reference lists is separate from coverage of publication-year bins.

`citationSnapshotReport` takes two rows with `id`, `capturedOn` (ISO date or `null`), `provider`, `inclusionPolicy`, `coverage` (`complete` or `partial`), and nonnegative integer citation `counts`. The counts must already be one per included work. In the fixture, journal-only counts give h=3 and journal-plus-proceedings counts give h=2; the policies differ, so no comparison is offered. In the separate replay, `8, 4, 3, 1` gives h=3 and comparison to an undated partial snapshot is withheld. Even matching declared scope is not proof of comparable data quality, and the report never ranks authors. Preserve the frozen source records and their revision pins separately; the table and h-index functions do not verify those pins.

<a id="survey-comparison-index-and-appendix"></a>

## Survey comparison index and appendix

### Working index sentence crosswalk and release candidates

Start with a versioned paper catalog, subsection briefs, a table field schema and a declared review profile. Keep all comparison rows in the internal index. Send unknown keys, unit mismatches and missing mandatory located anchors back to the responsible subsection. Keep full-text-only fields blank when only an abstract is held. Link each supplied sentence to its comparison and paper revision; that crosswalk is not semantic verification.

For each appendix table, nominate only unblocked rows with comparable units. An unmet table minimum, row cap violation, blocked row or stale sentence link holds the packet; the candidates are previews, not an approved release. See the [working-index replay](#keep-the-appendix-narrower-than-the-working-index).

<a id="theme-led-survey-worksheet-example"></a>

## Theme-led literature survey worksheet

This worked example uses a fictional local archive of paper-folding workshop reports. The journal names, records and passages are invented. The goal is to produce a thematic account that a reviewer can trace to the searched issue records, not a pooled result or a claim about real workshops.

### Question and search routes

Did a printed folding guide shorten completion time in the observed workshops? What conditions might explain the disagreement? Run the first five routes in order; count a failed attempt against the cap. The four `tag` routes match exact tags across **available** issues. Report an exact empty result only for that named, completely scanned set; it excludes the inaccessible issue. The two lenses are prompts for the **same reviewer**, not independent reviews or additional sources.

| Route | Subsection or purpose | Query question | Expected outcome |
| --- | --- | --- | --- |
| M | Methods and timing | Which records describe paired timing? (`paired-timing`) | A, B; both compare timing with and without the guide, but in different workshops |
| C | Counterevidence | Which records could challenge or qualify a speed benefit? (`countercheck`) | B, C; B gives an opposite result, and C describes storage only |
| E | Search for video timing | Does an available issue index a video timing record? (`video-timing`) | Completed scan; zero matches in the available issue set |
| X | Archive exception | Can the Fold Ledger 2024-Q3 issue be read? | Read fails; no result count |
| T | Storage theme | Which records describe storage? (`storage`) | C alone; thin storage theme |
| F | Storage follow-up | Is there a second record about reuse of stored guides? (`reuse`) | Unrun at the five-attempt cap; do not infer any result |

### Evidence matrix and merged outline

| Record and passage | Stance on shorter completion time | Query routes |
| --- | --- | --- |
| A, `/0/passage` | Supports in the Maple workshop | M |
| B, `/0/passage` | Contradicts in the Birch workshop | M, C |
| C, `/0/passage` | Absent: the report describes storage but does not measure time | C, T |

Under **Guide and completion time**, combine Methods and timing with Counterevidence in one narrative. List B once in the bibliography and retain both M and C as its routes. Keep **Storage** separate because C provides no timing comparison.

### Checked toy survey

In the Maple workshop the guide shortened completion time [A], whereas in the Birch workshop it lengthened completion time [B]. These results differ by workshop; they do not establish a direction for workshops in general. The storage report [C] did not measure completion time, so it neither supports nor contradicts a speed benefit.

Only one available record describes storage [C]. This theme is thin, not empty. At the attempt cap, leave route F unrun and attach it to this theme for a later pass. The completed video timing search (E) was empty in the available issue set; the failed issue read (X) provides no evidence about that issue's coverage.

Reject this coherence edit even though it retains the citation: “In all workshops the guide shortened completion time [A].” The passage cited as A describes Maple alone. Keep the workshop-specific claim in the checked survey.

### Coverage and toy bibliography

| Journal | Planned issues (2023–24, Q1–Q4) | Readable | Inaccessible | Relevant records in readable issues |
| --- | ---: | ---: | --- | --- |
| Paper Forms Quarterly | 8 | 8 | None | 2: A, C |
| Fold Ledger | 8 | 7 | 2024-Q3 | 1: B |

- A: Paper Forms Quarterly, 2023-Q2, “Maple paired timing,” `/0/passage`.
- B: Fold Ledger, 2024-Q1, “Birch paired timing,” `/0/passage`.
- C: Paper Forms Quarterly, 2024-Q4, “Guide storage log,” `/0/passage`.

### Replay data

Expand both journals over both years and four quarters. Materialize an empty record array for each readable issue not listed under `records`; leave the inaccessible issue file absent. In a replay, pin each cited passage to the SHA-256 of the issue bytes and the JSON Pointer shown above. Do not substitute an empty array for a missing issue file.

```json
{
  "journals": {"forms": "Paper Forms Quarterly", "fold": "Fold Ledger"},
  "years": [2023, 2024],
  "unavailable": "fold-2024-Q3",
  "cap": 5,
  "routes": [
    {"id": "M", "tag": "paired-timing"},
    {"id": "C", "tag": "countercheck"},
    {"id": "E", "tag": "video-timing"},
    {"id": "X", "issue": "fold-2024-Q3"},
    {"id": "T", "tag": "storage"},
    {"id": "F", "tag": "reuse"}
  ],
  "records": {
    "forms-2023-Q2": [{"id": "A", "title": "Maple paired timing", "tags": ["paired-timing"], "stance": "supports", "passage": "In the Maple workshop the guide shortened completion time."}],
    "fold-2024-Q1": [{"id": "B", "title": "Birch paired timing", "tags": ["paired-timing", "countercheck"], "stance": "contradicts", "passage": "In the Birch workshop the guide lengthened completion time."}],
    "forms-2024-Q4": [{"id": "C", "title": "Guide storage log", "tags": ["countercheck", "storage"], "stance": "absent", "passage": "Guides were stored in the tray; completion time was not measured."}]
  }
}
```

<a id="theme-worksheet-and-interaction-snapshot"></a>

## Review a theme worksheet and interaction snapshot offline

Use the [local replay functions](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-evidence-synthesis/scripts/check-theme-worksheet-and-interaction-snapshot.mjs) with held, synthetic JSON-shaped records. These checks validate the handoff; they do not run searches, verify a provider, authenticate approval, or establish whether a source supports a real-world claim. No external tools or credentials are needed. Lists are capped at 32 entries.

### Theme-led worksheet

Pass a record to `surveyWorksheet`:

- `outline`: ordered rows with `id` and `title`. Hold `outlineSha256` from `outlinePin(outline)` separately; do not regenerate it from a changed outline.
- `sections`: one row per outline ID, with `id`, ordered `passageIds`, `minimumWorks`, `approval`, and `followUpId`. `approval` is the held digest from `sectionPin(outlineSha256, id, orderedPassages)`, or `null`. A digest binds the cited passages in order, not reviewer identity or authorization. Keep the old digest when replacing a citation. `followUpId` is `null` or the ID of a same-section unrun search.
- `passages`: `id`, `workId`, `sourceSha256`, `locator`, `excerpt`, and reviewed `stance` (`supporting` or `contrary`). Source hashes and locations are supplied anchors; this checker does not read source bytes.
- `cap` and `searches`: each search has `id`, `sectionId`, `source`, `query`, `terminal`, `count`, and `failure`. A reviewed exact terminal count of `0` records an empty result. A failed source has `terminal: false`, `count: null` and a reason in `failure`; an unrun follow-up has those same first two values and `failure: null`. Partial pages are outside this replay. A failure counts toward the cap; a follow-up does not. At cap, a theme below `minimumWorks` distinct cited works must name its unrun follow-up.
- `chain`: `seedId` and two ordered `edges` with `citing`, `cited`, and `locator`. The first edge goes from the seed to a shared reference; the second goes from a newly found work to that same reference. The edges are discovery only. `comparison` supplies `sectionId`, `supportingId` and `contraryId`; those IDs must point to passages in that section from the seed and the newly found work, respectively.

In a toy ramp review, the roll-distance section can compare the two pinned tray passages, while the distance-marks section remains open: one source returned an exact zero, another failed, and the thin theme has a narrower unrun search. Replacing the distance-marks citation makes its approval stale without affecting the roll-distance approval. The final worksheet returns `held` rather than treating the open section as finished.

### Reference-backed interaction snapshot

Pass a record to `interactionEvidence`:

- `release`, `denominatorSize`, and `pairs`: the denominator is the number of distinct directed candidate pairs, not the evidence count. A pair carries `id`, `from`, `to`, `coverage` (`available` or `unavailable`), `unmappedIds` (a subset of its endpoints), and `evidenceIds`.
- `evidence`: each row has unique `id`, owning `pairId`, `type`, `locator`, source `release`, `stance` (`supports` or `contradicts`), and recorded `review` (`corroborated` or `provisional`). Assign each evidence ID exactly once to its owning pair. Preserve the evidence type and locator even when a record is stale, opposed, or attached to an unmapped pair.
- `snapshotSha256`: hold the lowercase SHA-256 of the UTF-8 `JSON.stringify([release, pairs, evidence])`. Use the held array order and object field order. The replay checks the supplied snapshot, not the cited source bytes or releases.

For example, a fabricated ornamental-plant snapshot can have six pairs and seven references. Only one pair with current corroborated support is reported as supported. A provisional-only pair stays provisional; the opposed pair retains both records. An old annotation is retained as stale, an unmapped identifier is quarantined, and an uncovered pair stays unknown. None of those outcomes establishes biological absence. The toy labels and records are invented; this is not an enrichment or interaction prediction tool.

<a id="theme-worksheet-and-search-stop"></a>

## Theme worksheet and search stop

### Capped worksheet and ordered pins

Hold the ordered outline digest from `outlinePin(outline)` separately; never regenerate it to excuse an edited outline. For every outline entry keep ordered anchored passage IDs, reviewed stance, distinct-work minimum, the held digest from `sectionPin(outlineSha256, id, orderedPassages)` or `null`, and a same-section unrun follow-up ID if needed. A digest binds ordered evidence, not reviewer identity or approval. If a citation changes, compare with the old digest and flag the affected section stale; other sections are unaffected.

Distinguish a completed exact zero, a failed search (`terminal: false`, `count: null`, failure reason) and an unrun search (same flags, no failure). Partial pages are outside this replay. A failure spends cap; an unrun follow-up does not. At the cap, a section below minimum distinct works must point to a narrower unrun search. Lists in this replay are capped at 32. A two-edge shared-reference chain (seed and new work each cite the same reference) identifies a candidate; only the section’s independently located supporting and contrary passages from those two works support a comparison. In the ramp fixture, the roll-distance comparison is retained, but the thin distance-marks section stays held after an exact zero and a failure. See the [worksheet replay](#theme-led-worksheet) and the [distinct worked worksheet with embedded records](#theme-led-survey-worksheet-example).

### Taxonomy and search stop

Wrap the same worksheet inputs with taxonomy rows (`sectionId`, `passageId`, `reason`) stating why the passage anchors the theme. Retain supporting and contrary locators, the cap and the thin section that triggered the unrun follow-up. Mark a failed source unavailable, not a completed zero or an unrun query. Limit gaps to searched coverage. The report does not start a new search. See the [taxonomy replay](#preserve-the-search-stop-in-the-theme-report).
