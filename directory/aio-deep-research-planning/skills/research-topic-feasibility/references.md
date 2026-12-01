# research-topic-feasibility references

Worked examples and method guides for the research-topic-feasibility skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="counter-survey-feasibility-fixtures"></a>

## Counter survey feasibility case

First-party synthetic R03 worked example, revision `counter-plan-v1`. All records describe imaginary pedestrian-counter research; even the approvals and prior checks are fixture declarations. No actual data access, rerun, diagnostic experiment, review search, or readiness decision is recorded here. The example supplements the feasibility handoff; it does not change the handoff schema or authorize R04.

Read the constraint register before choosing a fallback: distinguish an observation from a possible cause, name the blocked deliverable, and prescribe a discriminating check for each unconfirmed cause. Compare alternatives against the same service target, sample, time horizon and common resource units. Changing the target can produce a viable question without relieving the original constraint.

For a review topic, compare the proposed question against registrations and published reviews separately. Use the declared outcome window to count candidates, not to assert that pooling is defensible. Before committing to a primary topic, prioritize checks that could reverse the choice and record the effort needed to acquire each answer. Tie material assumptions and readiness checks to the same frozen plan revision.

```json
{
  "revision": "counter-plan-v1",
  "constraints": {
    "failure": {
      "symptom": {"id": "S1", "scheduledRuns": ["run-01", "run-02"], "observation": "Both scheduled runs returned no corridor summary."},
      "blockedDeliverable": "weekly-corridor-summary",
      "rootCause": "unknown",
      "possibilities": [
        {"symptomId": "S1", "mechanism": "input-schema-drift", "status": "unconfirmed", "closureCheck": {"status": "proposed", "comparison": "Old vs new synthetic fixture header with the report template fixed", "signal": "Only the new header fails a required-column check"}},
        {"symptomId": "S1", "mechanism": "template-field-mismatch", "status": "unconfirmed", "closureCheck": {"status": "proposed", "comparison": "Old vs revised template with the same schema-valid synthetic rows", "signal": "Only the old template fails to bind a required field"}}
      ]
    },
    "scanner": {
      "baseline": {"forms": 120, "formsPerHour": 30, "timeCapHours": 3},
      "alternatives": [
        {"id": "faster-scanner", "forms": 120, "formsPerHour": 60, "hours": 2, "incrementalCostUnits": 40, "residualValidity": "Full planned sample; verify legibility at the higher speed before use.", "classification": "constraint-relief"},
        {"id": "reduced-sample", "forms": 60, "formsPerHour": 30, "hours": 2, "incrementalCostUnits": 0, "residualValidity": "Smaller sample; lower precision and fewer observations in low-traffic strata.", "classification": "scoped-change"}
      ]
    },
    "cleanData": {
      "symptom": "Clean counter batches miss the weekly cutoff.",
      "competingMechanisms": ["normalization", "review"],
      "unit": "batches/day",
      "demand": 12,
      "baselineCapacity": {"normalization": 5, "review": 6},
      "afterFreeingOneWorker": {"assignedTo": "normalization", "capacity": {"normalization": 8, "review": 6}, "throughput": 6, "limitingStage": "review"},
      "safeTest": {"status": "proposed", "data": "synthetic-batches-only", "heldFixed": "normalization", "varied": "review", "reviewCapacity": 8, "predictedThroughput": 8, "interpretation": "If throughput rises above 6, review capacity limited the freed-worker scenario; if it stays at 6, revisit normalization and other explanations."}
    },
    "reviewerHours": {
      "unit": "reviewer-hours",
      "window": "R03 review week",
      "demand": [18, 24],
      "supply": [
        {"id": "reviewer-a", "hours": 8, "status": "confirmed"},
        {"id": "reviewer-b", "hours": 8, "status": "confirmed"},
        {"id": "reviewer-c", "hours": 8, "status": "unconfirmed"}
      ],
      "securedHours": 16,
      "gap": [2, 8]
    },
    "branchGate": {
      "sharedDataset": "counter-panel",
      "availableWaves": ["W1"],
      "branches": [
        {"id": "describe-w1", "dataset": "counter-panel", "question": "What were the W1 counts?", "requiredWaves": ["W1"], "access": "approved-for-this-use", "status": "eligible-under-declarations", "missingWaves": []},
        {"id": "longitudinal", "dataset": "counter-panel", "question": "How did counts change within corridors between W1 and W2?", "requiredWaves": ["W1", "W2"], "access": "unknown-for-this-use", "status": "held", "missingWaves": ["W2"]}
      ],
      "substitute": {"replaces": "longitudinal", "question": "How do corridor counts differ within W1?", "requiredWaves": ["W1"], "classification": "scoped-change", "status": "proposed-not-approved", "reason": "A one-wave cross-corridor contrast does not estimate within-corridor change over time."}
    }
  },
  "review": {
    "proposedQuestion": {"setting": "school-front corridors", "outcome": "pedestrian count", "windowDays": 30},
    "overlapInventory": [
      {"id": "registration-01", "type": "registered", "setting": "citywide corridors", "outcome": "pedestrian count", "windowDays": 30, "relation": "near-match"},
      {"id": "review-01", "type": "published-review", "setting": "school-front corridors", "outcome": "vehicle count", "windowDays": 30, "relation": "different-outcome"}
    ],
    "incrementalScope": "Relative to the citywide registration, restrict pedestrian counts to school-front corridors at day 30; first verify the registration has not already planned this subgroup.",
    "studies": [
      {"id": "study-01", "outcome": "pedestrian count", "windowDays": 30},
      {"id": "study-02", "outcome": "pedestrian count", "windowDays": 30},
      {"id": "study-03", "outcome": "pedestrian count", "windowDays": 30},
      {"id": "study-04", "outcome": "pedestrian count", "windowDays": 7},
      {"id": "study-05", "outcome": "pedestrian count", "windowDays": 90}
    ],
    "potentiallyPoolable": ["study-01", "study-02", "study-03"],
    "poolingDecision": "unconfirmed",
    "remainingChecks": ["effect definition", "extractable variance", "independent samples", "risk of bias"]
  },
  "priorityMemo": {
    "preferred": "school-front corridors",
    "fallback": "public corridor aggregates",
    "order": ["data-access", "rerun", "archive-cover"],
    "items": [
      {"id": "data-access", "burdenHours": 1, "impact": "direct-selection-gate", "reason": "Access is unresolved. A denial makes the preferred topic ineligible and moves selection to the fallback; check this before investing in a rerun."},
      {"id": "rerun", "burdenHours": 12, "impact": "informative-after-access", "reason": "A synthetic processing rerun would refine the feasibility estimate, but cannot resolve access and costs more effort."},
      {"id": "archive-cover", "burdenHours": 1, "impact": "immaterial", "reason": "The archive cover color changes neither eligibility nor topic ranking; defer despite the low effort."}
    ]
  },
  "assumptionRegister": {
    "assumptions": [
      {"id": "sampling-frame", "planRevision": "counter-plan-v1", "rank": 1, "evidence": null, "owner": "sampling lead", "validationTest": "Compare the frame against the synthetic corridor roster and verify every planned stratum has an eligible counter.", "gateId": "sampling-readiness"},
      {"id": "export-columns", "planRevision": "counter-plan-v1", "rank": 2, "evidence": {"id": "synthetic-export-inspection", "planRevision": "counter-plan-v1"}}
    ],
    "gate": {"id": "sampling-readiness", "blocks": "sampling plan sign-off", "status": "open", "validation": null},
    "counterfactualRecords": {
      "stale": {"assumptionId": "sampling-frame", "planRevision": "counter-plan-v0", "owner": "sampling lead", "evidenceId": "synthetic-roster-v0", "status": "passed"},
      "current": {"assumptionId": "sampling-frame", "planRevision": "counter-plan-v1", "owner": "sampling lead", "evidenceId": "synthetic-roster-v1", "status": "passed"}
    }
  }
}
```

The failure checks are proposals, not root-cause findings. The bottleneck comparison is capacity arithmetic, not an observed intervention. The one-wave clearance applies only to the declared descriptive use. The readiness gate stays open in the base case; the unattached example records illustrate what stale and current validation would mean, without supplying validation in the base case.

<a id="feasibility-triage-and-pilot-readiness"></a>

## Research topic feasibility follow-up

These read-only operations take bounded fictional records. They produce planning proposals, not decisions to access data, conduct a pilot, start a full review, or make a clinical recommendation. Pass records directly to the named exports in `scripts/check-feasibility-triage-and-pilot-readiness.mjs`. The shared acceptance file has worked inputs for each operation.

| Operation | How to use the handoff |
| --- | --- |
| `makeReversalBrief` | Declare a revision, one resource, objectives, and options. Compare impacts on a common scale and costs in common units. Link each impact to local evidence and name the weakest premise and check protocol. Observations use the check ID, a measured value on its stated scale, and an evidence ID. At or above the declared minimum supports the premise; below it excludes that option from the current allocation. Before a result, use the resource only for the check and keep any cheaper same-objective fallback exploratory. Rerun on a new revision after the observation. |
| `assessReadiness` | Tag fictional evidence by intended use and tier. Distinguish lab and human usability from derivation, independent validation, effectiveness, administration burden and workflow fit. Review the missing tier list. An evidence row counts only for its declared use and tier; the evaluator does not establish study quality. |
| `reviewDesignFit` | Give a distinct mock reviewer the mandatory fields and the candidate coverage and field lists. Check fields before ranking candidates by coverage; preserve the rejected original lead and the reasons. The reviewer identity check does not establish real-world independence. |
| `compareScenarioWorlds` | Declare two binary axes, two or more options, and one judgment per combination, with reasons. Use common, higher-is-better scores. Exclusions cannot enter the preference comparison; indicators describe observations to collect, not observations made. A reversal requires different unique leaders in two admissible worlds. |
| `triageFailure` | Start with an assumed miss. For each candidate hypothesis, link documented signals, project delay in days, trace the downstream path and specify a probe, signal, decision point and undo step. Confidence reflects whether a signal is documented, not whether the proposed cause is proven. |
| `reconcileReconnaissance` | Supply canonical IDs, dated export counts and imported record IDs. Reuse the canonical ID across exports for duplicates. Screen each record against each angle where it was imported and assign a reading priority (higher first). The cap comparison covers known include and unclear records only. Prefer scopes fitting the cap and with clear inclusions, then prefer complete exports; a selected angle stays provisional. |
| `planEffortTiers` | Use the existing synthetic evidence dossier contract. Compare minimum, extension, validation and combined tiers; each retains supported exploratory work and lists any dependent work as proposed or withheld. More effort does not change cohort or join eligibility. |
| `assessPilotFit` | Record the actor, the workaround task and who bears its cost. Link proposals to affected actors through evidence and give each a feasible behavioral probe and discriminator. Use `null` when coverage is unknown. Missing coverage, untested barriers or unmet priorities keep the plan exploratory; even a passing probe supports only pilot review. Keep unsupported emotional benefits and complaints separate from established outcomes. |

<a id="held-alternative-frontier"></a>

## Held alternative frontier

Use this local comparison when you need to show why one synthetic alternative dominates another or why an alternative must stay unresolved. The receipt supplements the R03 handoff; it does not rerank the shortlist, choose a fallback, or change the proposed R04 check.

### Compare objective vectors

From the skill directory, run this example in a POSIX shell with Node.js 22 or later:

```sh
node --input-type=module <<'JS'
import { dominanceLedger } from './scripts/check-held-alternative-frontier.mjs';

const proposals = [
  { id: 'a', cost: 2, coverage: 5 },
  { id: 'b', cost: 3, coverage: 5 },
  { id: 'c', cost: 3, coverage: 5 },
  { id: 'd', cost: 2, coverage: null },
];
console.log(JSON.stringify(dominanceLedger(proposals), null, 2));
JS
```

Provide 1–5 rows with unique lowercase IDs (letters, digits, or hyphens; start with a letter or digit; at most 64 characters). Use the same units across all rows for each objective. Minimize `cost` and maximize `coverage`. Scores must be finite nonnegative numbers or explicit `null` for unknown values. Zero is a known value, not a placeholder for missing data.

The ledger lists each pair once. A dominator is no worse on either objective and strictly better on at least one; the `strictWitness` records the objective, direction, and compared values. Here `a` dominates `b` and `c` on cost, `b` and `c` tie, and `a` versus `d` is unresolved because coverage is missing. A complete pair with an advantage on each side is a tradeoff, not a tie.

### Filter before confirming frontier membership

Import `feasibilityFrontier` from the same module and call `feasibilityFrontier(handoff, proposals)`. Use the unedited receipt directly produced by `scripts/check-handoff.mjs` from a synthetic declaration. Supply exactly one score row per handoff option, with its matching `id` and `revision`. The helper excludes blocked options before pairwise comparison and reports their declared blockers separately.

A `dominated` row has a known eligible dominator in the ledger. An `unresolved` row has no known dominator but another eligible option has not been ruled out by the observed objectives; the direction matters. For example, an option with unknown coverage and strictly higher cost cannot dominate a cheaper option, but it might dominate a more expensive one. The comparison itself stays unresolved. Only rows with neither a known nor an unresolved competing dominator are `confirmed`, including complete ties if no other eligible alternative can dominate them.

`confirmed` means nondominated under the supplied local declarations and scores, not permission to act or verified real-world feasibility. The returned `inputSha256` identifies the handoff declaration, not the objective scores or their provenance. Keep the exact score rows with the receipt. Neither helper reads evidence references, grants access, or verifies an owner's authority.

<a id="option-reversal-and-fallback-review"></a>

## Topic feasibility review

Use `reviewTopicFeasibility(input)` from `../scripts/check-option-reversal-and-fallback-review.mjs` before committing a synthetic research design. It returns a `topic-feasibility-review/v1` receipt with the input revision. Pass parsed, fictional declarations only. Nothing here opens a dataset, runs a study, verifies a source, obtains permission, or signs off on a design.

The input has a `revision` (a `syn-` ID) and up to three sections. Omit sections you don't need.

- **`optionReview`**: Declare `premises`, `options`, `methods`, and the `preferred` option ID. Premises record `kind` (`constraint` or `premise`), `status` (`verified` or `untested`), source ID, and statement. Each option has an objective, viability, comparison rationale, supporting premise IDs, weakest premise ID, and a reversal check linked to that weakest premise. Checks specify `measure`, `protocol`, `operator` (`>=` or `<=`), and numeric `threshold`. Meeting the reversal threshold would trigger reconsideration; the operation does not run the check. An untested premise keeps the recommendation conditional. A method with no option (`option: null`) or only a rejected option is unallocated.
- **`shortlist`**: Each row has an ID and a `concept` in the existing concept-screen format (omit its ID). List `fields` with an evidence ID, `necessary` flag, and availability (`confirmed`, `pending`, or `unavailable`). A covered question stops; missing necessary fields hold a proposal. For a method variant include `change`: a cited prerequisite status, benefit against `concept.closestWork`, indispensable `coreFunctions` with numeric minima, and `recruitment` with route, authorization status, evidence, measure, and target (or `null`). The benefit has a comparison task in the format above and a cited `result` with numeric `delta`, or `null` until tested. A benefit cannot offset a failed core function or missing authorized route. For a prediction proposal include `prediction` with a development cohort ID and `cohorts` declaring availability, evidence, and independence (`development`, `confirmed`, `unknown`, or `overlap`). An available development cohort without an eligible independent cohort yields an internal-only design, not a validation result; external claims remain blocked.
- **`register`**: Declare `constraints`, `resources`, and `branches`. Constraints have a kind (`requirement`, `preference`, or `limit`), verification status, source, statement, and scope (branch IDs). Binding constraints carry `removal` (`mode`, `dependency`, `nextReview` as an ISO date); a requested `relaxations` entry cannot clear one. Resources record availability, evidence, and declared `authorizedUses`. Each branch names its use, resource IDs, design, and claim ceiling. Pending resources defer work, unavailable resources can drop an arm, and an out-of-scope use holds the branch even if the data are on hand. Optional `fallback` links a held/deferred/dropped or conditional branch (`from`) to an eligible different use (`to`) and gives a substitute question and reviewer. The resulting reduced design and claim ceiling are a scoped change awaiting sign-off, not approval.

An optional `register.importFailure` describes a fictional failed import using a resource ID, missing-permission evidence ID, and `expected`/`reported` formats (`json-list` or `json-record`; `reported` can be `unknown`). It never accepts or reads the restricted payload. Only the fixed in-memory probe runs, and its result cannot change the permission block.

For field-level input examples and negative cases, see `test/research-topic-feasibility/scripts/check-option-reversal-and-fallback-review.test.mjs` from the repository root.

<a id="owner-fit-portfolio-frontier"></a>

## Study choices under constraints

Use this synthetic R03 replay to check whether a shared budget, a prerequisite, or a scenario minimum changes which studies are worth proposing. It supplements the [feasibility handoff](SKILL.md); it does not replace the owner's ranking, validate access or resource estimates, or advance R04. Screen those constraints separately before using scores to compare real options.

From the checkout root, with Node.js 22 or later:

```sh
node --test test/research-topic-feasibility/scripts/check-owner-fit-portfolio-frontier.test.mjs
```

The source-checkout fixture contains the exact fictional inputs. The [comparison module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-topic-feasibility/scripts/check-owner-fit-portfolio-frontier.mjs) accepts bounded, in-memory declarations and returns a receipt; it does not start subprocesses, read sources, or access the network. Both functions require unique lowercase IDs and complete nonnegative integer score vectors, with larger scores better. Each score and cost is at most 1,000,000; use consistent units within each declaration.

### Four studies, two scenarios

Call `compareStudyPortfolios({ studies, budget, prerequisite, pessimisticMinimum })`. Provide four `{ id, cost, scores }` rows with `[optimistic, pessimistic]` scores, a shared budget, and one `{ study, requires }` edge. The comparison assumes costs and scenario scores add across studies. It enumerates all 16 subsets, gives feasible subsets an order that respects the prerequisite, and reports budget and sequencing blockers separately. The empty subset is listed as feasible but is not a study recommendation. Among nonempty feasible subsets, the frontier minimizes total cost and maximizes both scenario totals, using the same dominance rule as the [held alternative frontier](#held-alternative-frontier).

The fixture sets budget **7** and requires **a** before **c**. The nonempty frontier is **a**, **b**, **a+b**, **a+c**, and **a+d**. The pair **b+c** scores **23** in the optimistic scenario and fits the budget exactly, but cannot proceed without **a**. The pair **b+d** is instead blocked on budget.

Select the feasible nonempty subset with the highest optimistic total after applying the inclusive pessimistic floor. Break ties by lower cost, then higher pessimistic score, then ascending subset IDs. At floor **6**, select **a+c** (optimistic **20**, pessimistic **6**). At **7**, select **a+d** (optimistic **14**, pessimistic **11**). If nothing satisfies the floor, return no selection rather than relaxing it.

### Three options, three futures

Call `compareStudyRobustness({ options, futures, minimum })`. Provide three `{ id, scores }` rows with scores in the declared order of three future IDs. An option is acceptable only if it meets the inclusive floor in **every** future. Compute regret as the best declared score in that future minus the option's score. The benchmark includes all declared options and does not change as the floor changes. Among acceptable options, minimize the largest regret, breaking ties by ascending ID. The receipt lists all acceptable options and, separately, the nondominated set across their scenario scores.

| Fictional option | Expansion | Stable | Contraction | Worst score | Maximum regret |
| --- | ---: | ---: | ---: | ---: | ---: |
| surge | 15 | 15 | 1 | 1 | 9 |
| steady | 9 | 9 | 6 | 6 | 6 |
| reserve | 7 | 7 | 10 | 7 | 8 |

At floor **6**, **surge** has the highest mean (31/3) but fails in contraction. **Steady** and **reserve** are acceptable and nondominated; minimax regret selects **steady**. At **7**, only **reserve** is acceptable, so the recommendation changes. At **8**, no option passes.

Both receipts report the highest whole-number floor that preserves the current selection and the first higher floor that changes it. A changed floor can lead to no selection. These pivots vary only the floor, not the declared budget, costs, scores, sequencing, or regret benchmarks.

<a id="precommitment-decision-worksheets"></a>

## R03 pre-commitment decision worksheets

Use these worksheets before the topic owner freezes the handoff. They supplement the [feasibility handoff](SKILL.md); they neither change its ranking schema nor advance R04. Freeze the input revision, criteria, scope, evidence locators and decision owner before comparing options. Save each receipt alongside those inputs. The examples are fictional local declarations, not observed findings or permissions.

### Options, assumptions and reversal

State the intended decision and its objectives. For each option, link its exact revision and method to an objective it serves. List the nearest alternative, what would be lost by choosing it, and why it was deferred or rejected at this revision. Keep methods with no objective in an unallocated list; they receive no time, data, or funding.

For each premise record the scope, evidence locator and status (`checked`, `untested`, or `contradicted`). Name the weakest **decision-bearing** premise of each viable option, a discriminating check with pass/fail criteria, who would do it, and what result would change the choice. If that premise is untested, the recommendation is conditional even when another constraint has been checked. Carry the conditional choice, rejected alternatives, allocation exclusions and reversal rule into the next revision of the brief. A check proposal isn't a result.

Example, `catalog-options-v1`, objective: estimate annotation disagreement by catalog section without exceeding the reviewer-hour cap. The cap is checked in mock budget note `cap-v1`; paired sampling is preferred only if mock overlap covers at least 8 of 10 sections (as yet untested). If that check misses, reverse to the currently deferred single-snapshot scope, which estimates disagreement within one release, not across releases. Its weakest premise is that each section contains enough duplicate annotations: a count below 5 in any section would hold that scope and send it back for redesign. Assign both proposed checks to the review lead. A card-sorting method serves no part of this objective and stays unallocated. Pass the exact brief revision and cited inputs to the decision owner, not a command to proceed.

### Design and validation fit

Attach both axes to one proposal row. For novelty, record the closest evidence and compare its population, question, outcome and design with the proposed contrast; mark what was and was not searched. For feasibility, name the indispensable fields, intended-use authorization, availability by dataset, permissible validation design and remaining gaps. Do not use feasibility to rescue an already answered question, or novelty to waive a field requirement.

- A mock weekend catalog-count proposal with the same population, outcome and design as an inspected prior census stops for overlap. Cite that comparison rather than claiming exhaustive coverage.
- A distinct paired-edition question needs a stable record key in both editions. If the required key is unavailable, hold that question and state the missing field; using different unmatched records is a different question, not a substitute input.
- A toy prediction plan with a single development cohort may propose internal resampling if its design permits it; no held-out split of that same cohort supplies independent external validation. Mark `internal-only (planned)`, block external performance or transport claims, and list the missing independent cohort with its needed predictor definitions, outcomes, intended-use access and overlap checks. If development itself lacks required fields, hold even internal validation. See the [evidence tier checks](#retrospective-evidence-tiers-and-concept-screening) for separate review of a candidate external dataset.

#### Proof gates for differentiated options

Use the existing [joint screen](#retrospective-evidence-tiers-and-concept-screening) for duplicate, access and viable narrowed-scope decisions. Before advancing a proposed difference, additionally record the required baseline function and minimum acceptable level, the proposed advantage and comparator, the approved and measurable route to the relevant sample, and any still-unverified prerequisite. Predeclare a proof task with owner, measure, comparison conditions and pass/fail criterion for the advantage; keep it unrun until actually checked. Unknown prerequisite or missing proof definition means **hold**. A known failure of a required baseline function means **redesign**, even if another metric improves. A missing sample route holds work in either case. Neither case can advance on the strength of a single positive metric.

For example, a faster mock annotation method that drops required exclusion reasons fails the retention requirement; lack of an authorized review sample is a separate blocker. A variant that retains the required fields but depends on untested export compatibility stays on hold until the synthetic export preserves all required fields and a same-record timing comparison meets the declared target.

### Constraint and fallback register

Extend the [existing branch gate](#counter-survey-feasibility-fixtures) rather than rolling its decisions up to dataset level. One row per constraint or suspected cause records: exact option and revision, intended use and affected deliverable, classification, source or reason no evidence is available, availability, owner, dependency that could change the state, next review date and permitted check. Use these classifications:

- **Binding requirement:** a verified condition, such as a scope restriction. Its presence is evidence about eligibility, not authority to relax it. Only a recorded change by the authorized decision maker can change it, and only for the revised scope.
- **Preference:** desirable but replaceable when the substitute still meets mandatory conditions. Record the trade-off.
- **Unverified assumption:** a possible constraint, not yet established. Record a safe discriminating check; don't mark the activity eligible if it depends on the assumption being false.

Distinguish `confirmed`, `pending`, and `unavailable` resources. Record any reduced design with its narrower claim, the work deferred or dropped, and the sign-off requested. A substitute question is a scoped change: review it separately; do not mark it approved because another branch is permitted.

Example, `catalog-access-v2`, next review `2030-04-12`:

| Declaration | Class and evidence | Disposition |
| --- | --- | --- |
| First-wave files exist; the mock use note allows summary only | Binding; `mock-use-note-v2`, summary clause | Summary can be reviewed under that scope; matched change stays held while the access reviewer checks for intended-use approval and a second wave. Reject a suggestion to reuse the files outside the clause. |
| Review lead prefers the desktop viewer | Preference; `mock-intake-v2`, tool notes | Compare alternatives without changing the approved use. |
| Import might fail on old headers or exceed a processing limit | Unverified; `mock-import-v2` records failure, not its cause | Treat missing intended-use permission as a separate binding blocker. To test the format explanation, compare old and revised headers on made-up rows with the same local parser; success cannot clear the restricted import. Keep the limit unconfirmed until its own synthetic check is performed. |
| Public mock summary is confirmed, controlled room access pending, specialty reader unavailable | Availability references `mock-inventory-v2`, by resource | Propose a public-summary-only descriptive design for reviewer sign-off. Defer the room-dependent arm, drop the specialty-reader comparison from the current revision, and make no repeat-measurement claim. |

### Importable synthetic worksheets

Import the functions below from [`check-precommitment-decision-worksheets.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-topic-feasibility/scripts/check-precommitment-decision-worksheets.mjs). They take parsed local declarations and return receipts without reading files, verifying evidence, making commitments, or performing checks. IDs, rationale labels and revision labels are 1–64 ASCII letters, digits, periods, hyphens or underscores and begin with a letter or digit. Dates use `YYYY-MM-DD`. Keep any narrative rationale at its declared local locator.

#### Coupled scenario and resource boundaries

- `jointSampleLedger({ baseline, adverse, floor, fallbackOwner, nextMeasurementDate })`: each input scenario has integer `recruits` and `attritionBps` (100 basis points = one percentage point). The receipt floors expected retained records to a whole count and compares the baseline, each adverse change alone, and both together. For 200 recruits at 5% loss, with adverse inputs of 180 and 15%, the single changes yield 171 and 170, while the joint case yields 153. A floor of 160 flags only the joint forecast. Name the sampling lead and a dated review to update both assumptions with measurements; a breach is a reason to review the fallback, not evidence that it has already triggered.
- `resourceThreshold({ setup, unit, cap })`: use nonnegative integer setup and cap and a positive integer marginal cost in the same currency scale. Returns the last affordable and first unaffordable integer counts, itemizing fixed and variable cost. If setup alone exceeds the cap, no count fits, not even zero. For setup 20, unit 6, and cap 55, the worksheet compares totals 50 and 56 for five and six units.
- `resourceCrossover(a, b)`: each row has integer `setup` and `unit`, at most ten million. Compare alternatives providing the same output under the same conditions. For A at 10 + 4 per item and B at 22 + 2 per item, A is cheaper below six items and B above six, with equality at six. The receipt compares neighboring counts on either side; for a fractional crossover it compares its floor and ceiling. Equal rates or a shared setup alone do not imply a reversal at positive counts. The arithmetic assumes constant marginal costs, not quotes or authorization.

#### Independent corroboration watch

Call `corroborationWatch({ revision, minimum, reports })` for up to 32 dated rows, each with `{ id, origin, lineage, date, stance }`. Stance is `support`, `contradict` or `neutral`. Canonicalize the evidence origin before counting: assign circulating copies the same origin, even across channels; cite the provenance decision in `lineage`. When independence is unsubstantiated, set both `origin` and `lineage` to `null`; never manufacture an origin from a report ID. The checker counts declared origins separately from supporting origins, retains every contradiction, and defers when the predeclared minimum of supporting origins is unmet or disagreement is recorded. For example, multiple mock reposts share one origin; a dated independent contrary observation adds a second origin but no supporting origin. A three-origin requirement stays unmet and the contrary observation stays visible. Eligibility is only for further review; keep the next corroboration check and its owner in the watch record.

#### Pairwise replay and bounded next comparison

Call `pairwiseLedger({ revision, candidates, events, pairs, budget, used })`. Supply a frozen ordered list of 2–8 `{ id, rating, uncertainty }` initial means and positive standard deviations (mean magnitude at most 100, SD between 0.01 and 100). Replay up to 64 `{ id, a, b, outcome, rater, reference }` events in input order; `outcome` is `a`, `b`, or `tie`. IDs must be unique across events; retain conflicting events and their rater-specific references. Rater IDs do not certify independence. Do not treat repeats derived from the same judgment as independent updates.

`gaussian-contrast-v1` is a toy latent-score model, not a win-probability calibration. Initialize covariance as diagonal with the supplied variances. Encode a win by `a` as +1, by `b` as −1, and a tie as 0. Each event models that pseudo-observation as the latent contrast with independent Gaussian noise of variance 1. With contrast vector `h` (+1 at `a`, −1 at `b`), compute `v = covariance * h`, `d = 1 + hᵀv`, then update the mean by `v * (outcome − hᵀmean) / d` and subtract `vvᵀ / d` from covariance. Keep covariance for subsequent events and report marginal SDs after each event and at the end. For two starting means of zero and SDs of one, a win by `a` gives means ±1/3 and both SDs √(2/3); a subsequent tie leaves means ±0.2 and both SDs √0.6 (compare at floating-point tolerance). This arithmetic does not adjudicate which rater is correct.

Keep separate graph diagnostics for unobserved pairs, opposing or mixed judgments on an observed pair, candidates participating in a strict preference cycle, and model scores strictly reversing unanimous direct evidence. A tie is observed but adds no strict edge. A cycle among three topics and no comparisons with a fourth shows contradictory graph structure and missing coverage, not a total preference order. Keep the ordered event log as the citation trail.

Declare one `{ a, b, information, eligible, reason }` row per scored unordered pair; use comparable nonnegative information scores based on the same frozen revision. `reason` points to the eligibility and scoring rationale. The helper ranks these supplied estimates; it does not estimate information gain from outcome data. Exclude ineligible or unscored pairs regardless of apparent value. Select at most one eligible pair, breaking equal scores by frozen candidate order. `budget` and `used` describe the current decision window; preexisting replay events need not have spent this window's budget. A suggestion does not reserve or consume a slot. After an authorized comparison has actually consumed a slot, record it in `used` and, if a judgment exists, in the ordered events of the new revision. With one slot consumed in a one-slot window, there is no next suggestion. Never infer consensus or substitute diagnostic scores for the owner's ranking.

<a id="precommitment-resources-and-evidence-review"></a>

## R03 pre-commitment review

Use this guide to compare synthetic alternatives before freezing an R03 declaration. Keep one brief with the input revision, decision owner, caps, objective, evidence locators, comparison, decision status, proposed checks and next review. Treat each recipe below as an optional section of that brief. A recommendation here is provisional and read-only; it does not change the strict owner ranking or relax any access requirements in the [handoff](SKILL.md). Examples below are invented and all checks described as proposed are unperformed.

### Choose an option and a reversible allocation

For each alternative, record `objective → evidenced need → design → weakest decision-changing premise → proposed discriminating check`. Label premises observed (with locator), assumed, or unknown. Specify check owner, scale, deadline, pass/fail observations and the exact allocation or recommendation each outcome would change. Record rejected alternatives and rationale. A method with no evidenced need or route to the objective receives no allocation. If a material premise remains untested, keep the preferred option conditional and identify a separately feasible fallback; do not turn planned checks into evidence.

Rank changeable bottlenecks by *evidenced recoverable impact* in the same unit and period under the same design—not by raw severity alone. Record the opportunity cost, resource to move, and reversal threshold. Example: to deliver a weekly synthetic catalog audit, a mock queue record supports recovering four reviews/week from intake triage versus one from layout edits. Provisionally reserve one analyst-hour for triage; redirect it to layout if an equal-hour paired replay forecasts at most one extra completed review/week from triage and layout's gain still holds. The matched-release design addresses the audit more directly but assumes stable join keys. A frozen key audit with at least 95% one-to-one matches and no duplicate keys is the proposed gate; until it passes, keep the matched design conditional and prefer the cheaper snapshot for descriptive output only. A color-theme method lacks a supported objective link; exclude it. Handoff only the versioned brief, proposed thresholds, and unresolved gates, not a decision to run.

### Appraise resources and sensitivity

Import the pure functions below from [`check-resource-cost-and-rank-appraisal.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-topic-feasibility/scripts/check-resource-cost-and-rank-appraisal.mjs). They take parsed local declarations and perform no I/O. Attach the exact inputs to the brief rather than treating the outputs as provenance.

- **Linear costs.** In `compareLinearCosts(a, b, {min,max})`, each plan has `fixed`, `charges` (per-unit components, including delivery), `currencyUnit`, `quantityUnit`, and `rateDate` (label for the comparable dated basis). Use the same declared currency scale and volume unit, integer amounts and integer count bounds; normalize any incompatible basis outside the comparison and document the conversion. The crossing is in continuous volume; `around` shows neighboring feasible integer counts within the bounds, including a tie when integral. Example: with a common basis, compare `120 + 7q` and `60 + 13q` on `[0,20]`: equal at 10; B cheaper at 9 and A cheaper at 11. `[11,20]` excludes the crossing; mixing boxes with samples blocks it. Equal lines are ties throughout, not a unique crossing.
- **Thresholds.** `budgetThreshold(plan, cap, quantity)` uses the same cost input and positive quantity. With setup 120, charge 7 and cap 200, the maximum is 11 (197); the next is 12 (204). With setup 200, cap 500 and 20 units, the all-in ceiling is 15 per unit; a 14 quote plus 2 delivery costs 520 and does not fit. An unaffordable setup has no feasible count; a zero marginal charge within the cap supplies no cost-imposed count limit. Neither supplies a statistical justification for sample size.
- **Incremental appraisal.** Fix the no-change comparator, population/perspective, horizon, currency scale and period before building each alternative's ledger. Each row passed to `incrementalAppraisal(effects, {welfareRate,sponsorRate,vary})` is already **intervention minus baseline** and has `{id,period,kind,amount,sponsorAmount}`; record the two underlying values and their references separately. Use a canonical effect ID for the same underlying impact within one period, even if multiple sources describe it. Identical repeats are listed and counted once; conflicting repeats halt until reconciled. `resource` contributes signed monetized welfare and the declared sponsor cash; `transfer` cancels only within the declared welfare boundary and stays signed in sponsor cash; `unpriced` has `amount:null,sponsorAmount:0` and remains a separately described material effect. Do not compare across incompatible baselines. Example, baseline no change with zero increments: A records setup `(-100,-100)` and grant `(20,20)` in period 0, and access benefit `(132,25)` twice in period 1 (same ID). At welfare rate .10 and sponsor rate .25, the resulting welfare is 20 and sponsor cash is -60. Set `vary:{id:'access',period:1}` if `access` identifies that benefit; holding other effects and rates fixed, the welfare break-even benefit is 110. B could have only period-0 setup `(-40,-40)` and period-1 benefit `(55,0)`; C could have setup `(-10,-10)` and an unpriced decrease in burdensome evening review, which stays visible even though not included in either total. Keep each alternative's NPV pair, duplicate audit and unpriced effects separate; do not sum alternatives.
- **Joint weight perturbations.** `rankSensitivity(options, baseline, perturbations)` takes rows `{id,scores}` with criteria already oriented higher-is-better on `[0,1]`, and normalized weight vectors in the same order. Use one common normalization and document it. Scores rounded to 10 decimal places define ties; output includes average ranks, shifts, min/max rank over supplied vectors and Spearman correlation (Pearson on ranks; null for a constant rank vector). First instability is the first perturbation in supplied order that changes a pair's order or tie state, scanning pairs in input order. For A `[1,0]`, B `[.6,.6]`, C `[0,1]`, baseline `[.75,.25]` ranks A/B/C. Perturbation `[.6,.4]` ties A/B and gives rho about .8660; `[.25,.75]` ranks C/B/A with rho -1. A/B is the first unstable pair. These bands are conditional on the declared vectors, not confidence intervals.

#### Compare admissible worlds, not just weights

Cross declared uncertainty levels, then apply consistency constraints **before** scoring. Preserve excluded rows and rationale in the receipt; do not give them a vote. Use common option metrics for the remaining rows, label each indicator as proposed unless measured, and report any preference reversal against the same comparator. Example: A is a batch catalog audit and B a manual sample. Compare hours (lower is better) under the explicitly hypothetical conditions below. A full export here is defined as the artifact produced by the current build job; a delayed build cannot yet have produced it.

| Build | Export at cutoff | Admissibility | Proposed indicator | Forecast hours A / B |
| --- | --- | --- | --- | --- |
| On time | Full | Include | Compare manifest count with expected count and job finish time with cutoff | 2 / 4 |
| On time | Partial | Include | Inspect whether a timely job logged truncated output | 6 / 4 |
| Delayed | Full | Exclude: contradiction with the definition | — | — |
| Delayed | Partial | Include | Check for a partial checkpoint and a job still unfinished at cutoff | 8 / 5 |

A leads in the first world but B leads in both partial worlds. These are estimates, not observed times or world probabilities.

### Gate what can be claimed or handed off

**Design-fit review.** Before looking at coverage, the design author freezes the estimand, essential field/time semantics, level and grain, acceptable proxies, access and join/quality gates. A separately designated reviewer (a distinct mock role in a synthetic replay) inspects the frozen requirements against the exact candidate manifests and writes a signed-role, revisioned comparison. Reject any candidate that fails a mandatory gate, then rank the eligible alternatives and preserve the rejected candidate's rationale. Example: a larger public-program dataset has baseline and follow-up but no enrollment timestamp to anchor exposure. It fails a required event-time design despite 95% coverage. A 70% coverage extract with valid timestamps, suitable keys and declared access ranks first eligible as fallback; document reduced precision and any coverage bias. If none passes, hold; changing the estimand requires a separate revision, not a reviewer override.

**Evidence readiness for benign questionnaires and assistive tools.** Specify an intended research use and context. For that use, carry separate rows for bench/technical behavior, human usability, derivation performance, independent validation, workflow fit and burden, and comparative effectiveness. Mark each as observed, missing, or not applicable with a reason; include study context and locator when observed. A toy questionnaire tried only in its derivation cohort has derivation evidence but missing independent validation, administration time/completion burden, workflow fit and effectiveness; keep it exploratory. A toy reading stand that operated on a bench and was usable in a small mock human task has bench and usability support only; without effectiveness evidence do not recommend clinical use. Proposed checks and plausible mechanisms never fill evidence rows.

**Evidence layers across effort levels.** Reuse the [evidence-tier gates](#retrospective-evidence-tiers-and-concept-screening) rather than rescoring evidence by effort. If offering multiple effort levels, apply the same prerequisite map to each: for each planned deliverable declare required layers, allowed claim and what remains independently supportable. Increasing hours alone does not restore access or independence. For a toy archive audit, the minimum summary uses the accessible discovery layer; an extension requiring a matched second archive is dropped if keys do not align; the validation report is dropped when its external cohort is unavailable; a combined plan cannot resurrect either module. Keep the summary exploratory, with no inferred mechanism or diagnostic/clinical claim.

**Premortem.** Imagine the exact deliverable missed its deadline. For each hypothesized failure, record the event-to-dependency-to-output chain, revisioned source or explicit absence, confidence in the premise, and impact *if true*. Rank confidence and impact separately; an unsupported likelihood estimate must not stand in for confidence. Example: rank confidence as release risk (mock slip notice `queue-v2#late`) above staffing risk (no staffing observation). Rank hypothetical impact as release slip above staffing shortfall under the frozen schedule: missing the two-day export window blocks the merged table and final audit, whereas losing one coding shift delays the review memo by one day if a backup shift is available. Before reallocating staff, propose a reversible one-hour sandbox run with a placeholder export; a missed coding quota despite timely inputs would warrant a separate staffing check. Discard the sandbox work afterward. Neither hypothesis is a verified cause.

**Review reconnaissance.** Compare two proposed review questions and review types against inclusion rules, coverage, access and a reading-time cap. For each scope/source snapshot preserve date, query label, reported count (or unknown), export completeness, imported rows and canonical record IDs. Reconcile imported occurrences minus duplicate occurrences to known unique IDs; a shared record still appears in both scopes' separate tallies if relevant, but only once in the union. Keep ambiguous inclusion pending and label an incomplete export's unique count as a lower bound, not a complete or eligible count. Example: the March 3 toy export for a narrow systematic review (`snap-a@1`) yields `a,b,b` and declares three hits and a complete export. The March 4 export for a broader scoping review (`snap-b@1`) yields `c` from a report of five and is incomplete. Four imported occurrences reconcile to three known unique IDs; `c` is ambiguous for the second scope. Under a 60-minute cap, read `c` first (15 minutes) to resolve the boundary question, then `a` (20) for direct scope fit, then `b` (20); retain the IDs as locators in the reading queue. Propose the first scope as the tractable starting angle, not an approved scope or a full review.

**Research tool pilot fit.** Extend the [tool review](#screening-log-tool-and-study-design-fixtures) with a coverage and burden handoff. Per need record actor, task, observable loss, workaround and downstream bearer of any transferred effort. Tie each proposed feature to observations or label it a hypothesis; retain conflicting preferences and unmet priorities. Mark unknown denominator or access coverage explicitly, and separate isolated complaints from repeat evidence without population claims. Example: screeners copy fields by hand, but a librarian then spends time fixing omissions; the screener wants speed while the librarian needs completeness. One frustration comment suggests, but cannot establish, reduced anxiety. A proposed paired transfer uses the same toy records and roles to check both complete fields and librarian minutes, and includes a least-privilege access check for each role. Until the access barrier, relevant coverage, and behavioral thresholds are resolved, keep pilot fit exploratory even if the feature is present.

<a id="retrospective-evidence-tiers-and-concept-screening"></a>

## R03 feasibility: evidence tiers and concept screening

Use this synthetic exercise when a retrospective plan needs a fallback or a topic shortlist needs separate novelty and feasibility decisions. These are R03 planning receipts, not R04 handoffs, scientific findings, access approvals, or experiment results. All IDs and references below are invented.

### Retrospective evidence tiers

- **Minimum — discovery-level evidence.** Require declared access, compatible data and a verified reference for the discovery cohort. Retain its declared observational association as **hypothesis-generating**. Keep a declared shared finding **exploratory** if the comparison is usable, even when it is not independent. If discovery is blocked, hold the plan; a comparison cannot substitute silently.
- **Extension — integration and secondary evidence.** Compare every archived layer against the intended discovery participant set. Inspect duplicates, missing participants and unexpected keys separately. Drop a failing layer; keep the discovery output. An unverified secondary reference drops that module without changing the discovery claim.
- **Higher tier — independent validation.** Check access, compatibility and reference status for each candidate. Reject shared sources or overlapping participants even if a candidate has a distinct cohort ID. A verified reference is not permission; an unverified required reference stays pending when it is the outstanding gate (possibly alongside unknown access), not listed as confirmed. Passing these checks makes a candidate eligible for review, not validated.

In the example, the cited external cohort is unavailable, the proposed cohort's reference is unverified, and the comparison is from the discovery source. Archive B has both repeated and unmatched participant IDs. Record a pivot to the minimum exploratory scope and retain the association and shared finding, not a validation or integration claim. Archive A passing alignment is a check result, not integrated evidence.

### Joint novelty and feasibility screen

Compare each idea with declared closest work before using access or resources to choose what to pursue. Stop a duplicate even if it is feasible. Hold differentiated work while access is unresolved or resource fit is unconfirmed, and reserve **narrow** for a smaller option with an evidenced distinction, declared access and resource fit. Record the concept verdict and its confidence independently of the proposed pilot. For the coherent but weakly substantiated concept below, `promising` is low-confidence; checking sample coverage could change that verdict if the proposed coverage target is met. No experiment was run or assigned a grade.

### Bundled example

`planEvidence(record.evidence)` and `screenConcepts(record.concepts)` are pure functions in [`check-evidence-tiers-and-concept-screening.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-topic-feasibility/scripts/check-evidence-tiers-and-concept-screening.mjs). They take parsed synthetic data, not paths or executable commands. The helper requires exact fields, at most eight items per list, and `syn-` identifiers. `confirmedReferences` reflects verification declared in the fixture, not independent checking by the helper. The test pins the parsed fixture via the SHA-256 of `JSON.stringify(record)` (UTF-8 without a trailing newline), so Markdown line endings do not change the pin. Review or correct declarations at R03 before using an eligible scope for further planning.

```json
{
  "evidence": {
    "revision": "syn-feasibility-v1",
    "discovery": "syn-discovery",
    "comparison": "syn-comparison",
    "observation": "syn-association-1",
    "sharedFinding": "syn-shared-finding",
    "cohorts": [
      {"id":"syn-discovery","source":"syn-archive","access":"granted","compatibility":"compatible","reference":{"id":"syn-discovery-note","status":"verified"},"keys":["syn-p1","syn-p2"]},
      {"id":"syn-comparison","source":"syn-archive","access":"granted","compatibility":"compatible","reference":{"id":"syn-comparison-note","status":"verified"},"keys":["syn-p3","syn-p4"]},
      {"id":"syn-external","source":"syn-other-archive","access":"denied","compatibility":"compatible","reference":{"id":"syn-external-note","status":"verified"},"keys":null},
      {"id":"syn-proposed","source":"syn-third-archive","access":"unknown","compatibility":"compatible","reference":{"id":"syn-unverified-note","status":"unverified"},"keys":null}
    ],
    "layers": [
      {"id":"syn-archive-a","keys":["syn-p2","syn-p1"]},
      {"id":"syn-archive-b","keys":["syn-p1","syn-p1","syn-p9"]}
    ],
    "secondary": {"id":"syn-secondary-note","status":"unverified"}
  },
  "concepts": [
    {"id":"syn-duplicate","coherent":true,"differentiation":"duplicate","closestWork":"syn-comparator-a","distinctionEvidence":null,"access":"granted","resourceFit":"fits","scope":"full","pilot":{"check":"syn-check-comparator","couldChangeIf":"syn-distinct-outcome-shown"}},
    {"id":"syn-inaccessible","coherent":true,"differentiation":"differentiated","closestWork":"syn-comparator-b","distinctionEvidence":"syn-different-population","access":"denied","resourceFit":"fits","scope":"full","pilot":{"check":"syn-check-data-scope","couldChangeIf":"syn-scope-matches-question"}},
    {"id":"syn-narrower","coherent":true,"differentiation":"differentiated","closestWork":"syn-comparator-b","distinctionEvidence":"syn-different-outcome","access":"granted","resourceFit":"fits","scope":"narrower","pilot":{"check":"syn-check-outcome-coverage","couldChangeIf":"syn-outcome-coverage-adequate"}},
    {"id":"syn-weak","coherent":true,"differentiation":"unclear","closestWork":"syn-comparator-c","distinctionEvidence":null,"access":"granted","resourceFit":"fits","scope":"full","pilot":{"check":"syn-check-sample-coverage","couldChangeIf":"syn-sample-coverage-target-met"}}
  ]
}
```

<a id="screening-log-tool-and-study-design-fixtures"></a>

## Synthetic feasibility review: screening-log tools and study designs

This is a local worked example, not a real interview, tool verification, market assessment, or pilot. The fixture's `verified` features refer only to the scripted synthetic inspection. Each record ID is local to revision `mock-screening-v1`. The companion checker interprets only these record types; it does not open references, perform tasks, or execute a study. A valid result is not authorization to proceed.

For the tool brief, distinguish inspected features, observed behavior, interview needs, and convenience comments. Keep the untested feature separate from the unmet export need. A per-tool factual comparison is possible without a comparative claim about unmet needs or positioning. Compare task observations only under the same protocol; the proposed behavioral check uses that protocol and a provisional time limit. Use quoted costs against the toy cap, not to override the behavioral requirement. Leave purchasing intent, population prevalence, and claimed adoption unverified.

For the scenario matrix, assess impact and uncertainty independently. A directional recruitment risk can have known high impact while its uncertainty rating is unknown. Attach matching evidence to each supported axis independently; leave absent evidence visible as unknown. For the study ledger, merge only duplicate versions, retain original source IDs and superseded versions, and carry the local near-match's population change into the proposed experiments and judgments. In this example, `proceed-to-proposed-pilot` is a synthetic selection decision, not a pilot run or real-world readiness claim.

```json
{
  "revision": "mock-screening-v1",
  "toolReview": {
    "tools": [
      {"id":"quill","verifiedFeatures":["preview","csv-export"],"inspection":"INS-Q","quote":"COST-Q"},
      {"id":"leaf","verifiedFeatures":["preview","csv-export","offline-cache"],"inspection":"INS-L","quote":"COST-L"}
    ],
    "cap": 40,
    "needs": [
      {"id":"N-EXPORT","actor":"screening assistant","interview":"I-1","priority":"high","feature":"csv-export","task":"transfer","barrier":"CSV omits exclusion reasons","workaround":"retypes exclusion reasons into the audit sheet"},
      {"id":"N-PREVIEW","actor":"review lead","interview":"I-2","priority":"normal","feature":"preview","task":"preview"},
      {"id":"N-OFFLINE","actor":"remote reviewer","interview":"I-3","priority":"normal","feature":"offline-cache","task":"offline"}
    ],
    "protocol": {"id":"P-TRANSFER","task":"transfer","sample":"same 12 synthetic decisions","role":"screening assistant","environment":"same desktop and spreadsheet template","requiredField":"exclusion reason","expectedReasons":12,"maxSeconds":90},
    "observations": [
      {"id":"O-Q","tool":"quill","task":"transfer","protocol":"P-TRANSFER","retainedReasons":0,"expectedReasons":12,"seconds":120},
      {"id":"O-L","tool":"leaf","task":"transfer","protocol":"P-TRANSFER","retainedReasons":0,"expectedReasons":12,"seconds":115},
      {"id":"O-P","tool":"quill","task":"preview","passed":true}
    ],
    "complaints": [{"id":"I-1","tool":"quill","need":"N-EXPORT"}],
    "convenienceComments": [{"id":"C-1","text":"I would try this"},{"id":"C-2","text":"Looks handy"}],
    "adoptionClaim": {"source":"CLAIM-1","text":"Review teams have adopted the tools"}
  },
  "scenarioReview": {
    "drivers": [
      {"id":"cost","impact":{"rating":"high","evidence":"CAP-IMPACT"},"uncertainty":{"rating":"low","evidence":"COST-Q"}},
      {"id":"recruitment","impact":{"rating":"high","evidence":"RECRUIT-IMPACT"},"uncertainty":{"rating":"high","evidence":null}},
      {"id":"room","impact":{"rating":"low","evidence":"ROOM-IMPACT"},"uncertainty":{"rating":"low","evidence":null}}
    ]
  },
  "shortlistReview": {
    "proposals": [
      {"idea":"paired-review","version":1,"source":"IDEA-1","population":"trained screeners","design":"paired tool crossover","dependency":"calibration","interest":"high","novelty":"overlap","feasibility":"plausible"},
      {"idea":"paired-review","version":2,"source":"IDEA-2","population":"first-time screeners","design":"paired tool crossover","dependency":"calibration","interest":"high","novelty":"distinct population; provisional","feasibility":"constrained"},
      {"idea":"paired-review","version":2,"source":"IDEA-3","population":"first-time screeners","design":"paired tool crossover","dependency":"calibration","interest":"high","novelty":"distinct population; provisional","feasibility":"constrained"},
      {"idea":"archived-audit","version":1,"source":"IDEA-4","population":"archived synthetic records","design":"blinded audit","dependency":"archive completeness","interest":"medium","novelty":"distinct design; provisional","feasibility":"plausible"}
    ],
    "searchRefinement": {"id":"SEARCH-1","idea":"paired-review","from":1,"to":2,"matchedPopulation":"trained screeners","coverage":"one synthetic near match; not exhaustive"},
    "checks": [
      {"idea":"paired-review","version":2,"dependency":"calibration","owner":null,"evidence":"CAL-FAIL","threshold":0.8},
      {"idea":"archived-audit","version":1,"dependency":"archive completeness","owner":"audit lead","evidence":"ARCH-PASS","threshold":1}
    ]
  },
  "evidence": {
    "COST-Q":{"amount":35,"driver":"cost","axis":"uncertainty","rating":"low","basis":"fixed synthetic quote"},
    "COST-L":{"amount":45,"basis":"fixed synthetic quote"},
    "CAP-IMPACT":{"driver":"cost","axis":"impact","rating":"high","basis":"price over cap removes a tool from consideration"},
    "RECRUIT-IMPACT":{"driver":"recruitment","axis":"impact","rating":"high","basis":"no participants means no paired study; no recruitment estimate available"},
    "ROOM-IMPACT":{"driver":"room","axis":"impact","rating":"low","basis":"either synthetic room has the same setup; availability not assessed"},
    "CAL-FAIL":{"idea":"paired-review","version":2,"dependency":"calibration","metric":"agreement fraction on 10 mock records","value":0.5},
    "ARCH-PASS":{"idea":"archived-audit","version":1,"dependency":"archive completeness","metric":"fraction with required fields on 12 mock records","value":1}
  }
}
```

<a id="shortlist-and-pilot-capacity-fixture"></a>

## R03 feasibility dry run

This first-party fixture uses fictional catalog research proposals and a fictional local pilot. Every locator below points only to a synthetic record in this fixture. No source was fetched, no access was verified, no owner was assigned, and no pilot was run. The example is supplemental: it compares evidence before an owner supplies the strict ranking used by the R03 handoff. Do not submit a tie, a provisional recommendation, or a synthetic declaration as an approved handoff.

### Reading the results

- Compare each proposal on relevance and method. Keep the evidence on the original row even when another title describes the same contribution. Keep distinct alternatives in the ledger, including decisions to reject or defer them; favor a distinct complementary question over a second copy of the lead.
- Keep the merit order separate from access and implementation. Verify intended-use access against the exact lead revision to resolve the tied proposals' conflicting assumptions. Confirmation preserves the lead; denial reverses the provisional order; unresolved access keeps the accessible fallback first in the recommendation without changing its merit rank. The calibration check remains proposed and not ready until it has an owner and its dependency is cleared. None of these scenarios appoints the decision owner.
- Check whole sets, not just their members and pairs. Three simultaneous reservations exceed the two-lane cap; the separate policy-only combination is conditional, not excluded. For the pilot, calculate memory at each start or stop and compare the finish to the window. Sequential planning fits exactly four hours; less time means hold. A fitting plan does not authorize a run.

The bundled test pins the parsed fixture using SHA-256 over `JSON.stringify` and exercises each criterion as a separate assertion or an explicitly shared consolidated assertion. Run `node --test test/research-topic-feasibility/scripts/check-shortlist-and-pilot-capacity.test.mjs` from the repository root.

```json
{
  "revision": "synthetic-r03-bundle-v1",
  "decisionOwner": null,
  "goal": "catalog-audit",
  "criteria": ["relevance", "method"],
  "evidence": {
    "fit-history": {"revision":"synthetic-brief-v1","locator":"goal/history","note":"Change history directly addresses the catalog audit goal."},
    "fit-snapshot": {"revision":"synthetic-brief-v1","locator":"goal/snapshot","note":"A current snapshot covers missing fields but not their evolution."},
    "fit-layout": {"revision":"synthetic-brief-v1","locator":"goal/layout","note":"Layout is tangential to field completeness."},
    "method-lead": {"revision":"synthetic-notebook-v1","locator":"history/paired-fields","note":"Compare matched fields over two releases; calibration is proposed."},
    "method-variant": {"revision":"synthetic-note-v1","locator":"variants/paired-fields","note":"Same paired-field method and release population under a different title."},
    "method-snapshot": {"revision":"synthetic-notebook-v1","locator":"snapshot/count","note":"Count absent fields in one fixed catalog snapshot."},
    "method-layout": {"revision":"synthetic-notebook-v1","locator":"layout/order","note":"Compare display order; it does not measure missing fields."},
    "access-lead": {"revision":"synthetic-intake-v1","locator":"access/history","note":"Lead assumes access to the paired releases; variant assumes no access to the same releases. Intended-use access is unconfirmed."},
    "access-fallback": {"revision":"synthetic-intake-v1","locator":"access/snapshot","note":"Fixture declares the synthetic snapshot accessible."},
    "access-confirmed": {"revision":"synthetic-counterfactual-v1","locator":"grant/lead-v1","note":"Assume intended-use access is confirmed for lead-v1 only."},
    "access-denied": {"revision":"synthetic-counterfactual-v1","locator":"deny/lead-v1","note":"Assume intended-use access is denied for lead-v1 only."},
    "calibration": {"revision":"synthetic-intake-v1","locator":"dependencies/calibration","note":"A calibration trial is blocked; no owner is assigned."},
    "schedule": {"revision":"synthetic-reservations-v1","locator":"hour/0","note":"A, B and C need the same fixed hour; only two lanes are available."},
    "policy": {"revision":"synthetic-questions-v1","locator":"policy/shared-review","note":"Whether joint A+D review requires permission is unverified."},
    "pilot": {"revision":"synthetic-budget-v1","locator":"pilot/memory","note":"The local planning limit is 10 GiB; estimates are 7 GiB per batch."}
  },
  "ideas": [
    {"id":"lead-v1","title":"Catalog changes over time","contribution":"paired-release-field-audit","goal":"catalog-audit","planningAssumption":"assumes-access","accessDeclaration":"unknown","accessEvidence":"access-lead","support":{"relevance":{"score":5,"evidence":"fit-history"},"method":{"score":4,"evidence":"method-lead"}},"dependency":"calibrate-history"},
    {"id":"variant-v1","title":"Two-edition metadata drift","contribution":"paired-release-field-audit","goal":"catalog-audit","planningAssumption":"assumes-no-access","accessDeclaration":"unknown","accessEvidence":"access-lead","support":{"relevance":{"score":5,"evidence":"fit-history"},"method":{"score":4,"evidence":"method-variant"}},"dependency":"calibrate-history"},
    {"id":"snapshot-v1","title":"Missing fields in one release","contribution":"snapshot-field-audit","goal":"catalog-audit","accessDeclaration":"granted","support":{"relevance":{"score":4,"evidence":"fit-snapshot"},"method":{"score":4,"evidence":"method-snapshot"}},"accessEvidence":"access-fallback"},
    {"id":"layout-v1","title":"Display order across catalogs","contribution":"layout-order-audit","goal":"catalog-audit","accessDeclaration":"unknown","support":{"relevance":{"score":1,"evidence":"fit-layout"},"method":{"score":2,"evidence":"method-layout"}}}
  ],
  "minimumScore": 6,
  "accessCheck": {"candidate":"lead-v1","evidence":"access-lead","action":"Verify intended-use access to paired releases for lead-v1."},
  "accessOutcomes": {
    "confirmed":{"candidate":"lead-v1","state":"granted","evidence":"access-confirmed"},
    "denied":{"candidate":"lead-v1","state":"denied","evidence":"access-denied"}
  },
  "dependencies": {"calibrate-history":{"owner":null,"state":"blocked","action":"Calibrate paired-field coding.","evidence":"calibration"}},
  "combination": {
    "components":[{"id":"A","hour":0},{"id":"B","hour":0},{"id":"C","hour":0},{"id":"D","hour":1}],
    "lanes":2,"scheduleEvidence":"schedule",
    "policy":{"ids":["A","D"],"state":"unverified","evidence":"policy"}
  },
  "pilot": {"limitGiB":10,"windowHours":4,"shortWindowHours":3,"evidence":"pilot","jobs":[{"id":"batch-1","hours":2,"gib":7},{"id":"batch-2","hours":2,"gib":7}]}
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Counter survey feasibility case](#counter-survey-feasibility-fixtures)
- [Synthetic feasibility review: screening-log tools and study designs](#screening-log-tool-and-study-design-fixtures)
- [R03 feasibility: evidence tiers and concept screening](#retrospective-evidence-tiers-and-concept-screening)
- [R03 feasibility dry run](#shortlist-and-pilot-capacity-fixture)
- [R03 pre-commitment decision worksheets](#precommitment-decision-worksheets)
- [R03 pre-commitment review](#precommitment-resources-and-evidence-review)
- [Topic feasibility review](#option-reversal-and-fallback-review)
- [Research topic feasibility follow-up](#feasibility-triage-and-pilot-readiness)
- [Study choices under constraints](#owner-fit-portfolio-frontier)
