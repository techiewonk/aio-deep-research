# research-skill-evaluation references

Worked examples and method guides for the research-skill-evaluation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="execution-topology-and-review-integrity"></a>

## Offline evaluation ledgers

Use these checks to review fictional records alongside the skill's matched evaluation, not to replace it. They do not run workflows, measure latency, contact adapters, collect traces, establish human approval, or verify scientific claims. An identifier in a fixture is a placeholder, not proof that the referenced evidence exists.

### Compare workflow records

- Freeze a fixture and rubric digest for both plans. Supply each plan's stage IDs, roles and handoff endpoints. Match the recorded stage IDs to that plan. Record the supplied duration in milliseconds, failed check count and evidence-completeness label per observed stage. An absent stage carries nulls, not zeros. Stage times are not an end-to-end measurement; do not sum parallel stages to infer elapsed time.
- Read a handoff digest from the declared producer's stage only. Attribute a missing or malformed digest to that role even when the consumer also reports a problem. Distinguish an absent producer from a producer record without its digest. Digest shape is checked; the underlying artifact is not retrieved or hashed by this check.
- Keep activation, artifact correctness, grader dissent and fresh holdout eligibility separate. Reuse the existing `caseLedger` check for the fictional unmatched-row example.

### Gate decisions and account for receipts

- Route a local read-only proposal to an evaluation reviewer. Route a governed-data proposal to a data steward and a change reviewer. The latter is blocked without both handling approval and rollback evidence references. Once the references are present, the proposal still awaits review; the helper only checks their shape.
- Tie aggregate and subgroup counts to their own evidence IDs. Keep subgroup losses visible alongside any aggregate gain, and keep the named owner decision and later calibration follow-up pending. The helper takes declared matched counts and does not test whether the sample was matched.
- Admit only complete synthetic review envelopes with the expected evidence ID, adapter, receipt and finding IDs, verdict and finite score. A negative verdict can be admitted; an incomplete transport cannot earn a score. This is not a live adapter check.
- Reconcile returned items by requested ID and attempts by attempt ID. Count each recorded attempt's cost in integer fixture units, including failed attempts and retries. Collapse duplicate receipts, reject conflicting ones, and report missing IDs separately. The observed sum excludes unknown costs and is not a final bill.

### Classify outcomes and stage bounded changes

- Keep an explicit exclusion separate from an ambiguous abstract awaiting review. `screenFixture` routes a supplied eligibility label; it does not classify abstract text. Reuse `promptVariantReview` to separate repeat agreement from correctness against a sealed reference. Unanimous repeats cannot resolve a missing reference.
- Compare the declared actual and frozen plans. In the toy analysis, distinguish disclosed exploration, changed-plan work mislabeled confirmatory, and refusal to disguise it. This check classifies an explicit disclosure and response; it does not detect concealed plan changes or establish that an analysis is valid.
- Intake only fixture runs named in the supplied allowlist. Retain evidence ID, run, cycle, check, diagnosis and owner, not raw traces or extra fields. Route an absent check to the rubric owner and an unwired check to the integration owner. Record a reviewed judgment without opening a defect. Stage one narrow proposal per check and diagnosis only after at least three unique evidence IDs (the default threshold) spanning at least two cycles. A proposal is not a patch or approval to change anything.

### Checkout checks

The shared fixture imports `scripts/check-execution-topology-and-review-integrity.mjs` from this skill. The existing bundles cover the case ledger and pressure-record shape. From the checkout root:

```sh
node --test test/research-skill-evaluation/execution-topology-and-review-integrity.test.mjs test/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.test.mjs test/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.test.mjs
```

The pressure criteria remain open: the supplied records cannot establish fresh isolated arms, a pre-amendment baseline failure, or candidate rejection with uncertainty preserved under urgency. The stale-data and unsupported-citation observations are separate requirements and cannot substitute for each other.

<a id="grader-calibration"></a>

## Synthetic grader review

A proposed grader scores 20 held-out research-assistant outputs. Independent human reviewers label 18 outputs as acceptable and two as missing a required evidence locator. The proposed grader calls all 20 acceptable. Its 18/20 agreement hides that it missed both examples of a critical failure.

Record the fixture split, rubric revision, grader settings, and paired judgments. Report the misses in the evidence-locator category and leave that category under human or deterministic review. If the team revises the rubric after seeing these cases, retain them for regression testing and use a fresh held-out set for validation.

These are synthetic records. No grader, host, or model was run.

<a id="matched-evaluation-records"></a>

## Matched evaluation records

Use this exercise to compare pre-recorded variants of fictional inventory notes. It checks record consistency, two editing scores and an estimated cost ledger. It does not run variants, approve exemplars, or select a revision for release.

From the checkout root, run the shared fixture:

```sh
node --test test/research-skill-evaluation/matched-evaluation-records.test.mjs
```

### Bind and reconcile the worklist

`variantWorklist(inputs, slots)` hashes four exact UTF-8 strings: `brief`, `fixture`, `baseline` and `rubric`. Each slot has a unique `id` and `workspaceId`; all three slots share the same input pins. Each receipt repeats the slot ID, its workspace ID, and all four pins, and supplies a local `evidence` reference. `reconcileVariantReceipts` reports mismatched fields instead of accepting stale results. A missing receipt is `pending`. Use `matched-record` results for scoring; that status confirms fields match the plan, not that the evidence reference has been verified. The workspace IDs are logical allocations only. Real workspace isolation, worker execution and permissions are not tested.

### Compare eligible candidates

Reuse `rankRevisions` for the selection receipt. Freeze the rubric, exact case/seed set and ordered secondary metrics. Supply one revision with its bytes, evidence reference and per-seed scores for each arm. Exclude a missing-seed or different-rubric arm before comparing pass counts and secondary metrics. The fixture has one decision in which equal pass counts favor lower cost, and one in which the remaining arms still tie and retain their evidence references and byte digests. Do not promote either tied revision. `checkSelection` checks the chosen revision's bytes before review; it is not approval.

### Keep editing scores separate

`compareEditingExemplars` takes two fixture-approved style IDs, frozen cases and both conditions' supplied output records. A case includes input text, an atomic claim allowlist and an exact heading for the toy register rubric. Each condition supplies one output per case with the correct input SHA-256, explicit claims, observed heading and evidence reference. Report unsupported claims out of claims checked, and register passes out of cases checked. A good heading cannot offset an invented claim, nor can supported claims offset a register miss. This checks structured fictional outputs only, not arbitrary prose, live editing, or human approval.

### Replay a phase cost cap

`workflowCostLedger` takes an ISO calendar date (`asOf`), dated local cards, one attempted phase and later planned phase IDs. Choose the latest card effective on or before `asOf` and pin its date and integer toy rates by digest. The existing `estimatePhase` prices disjoint uncached input, cached input and output counts at that card's rates for every attempt, including the retry. The fixture's estimates are 16 and 11 toy credits; the retry pushes the total above the cap of 25. Preserve each latency and their sum (155 ms of attempt latency, not wall-clock time). Record the subsequent review as `not-run` in the replay and keep unobserved latency and actual billing unknown (`null`). A cost estimate is not a bill, and the ledger does not enforce a live cap.

<a id="readiness-improvement-queue-and-pressure-trace"></a>

## Offline skill-evaluation checks

This companion to `research-skill-evaluation` uses synthetic fixtures only. It does not execute bundle helpers, unpack archives, run models, or launch agents. The checker processes supplied records; `review-ready` means only that the specified toy checks found no blockers. It is not approval or release authority.

Run from the checkout root:

```sh
node --test test/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.test.mjs
```

The pure functions in `skills/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.mjs` are scoped to the input formats below. The test names use prefixes of the frozen acceptance criteria hashes.

### F-011b13b613d03445

| Criterion | Original check | Consolidated check |
| --- | --- | --- |
| `f2113c8d` | A malformed `name` line, missing `assets/missing.md`, and `helper-not-run` are distinct findings even when the supplied archive path list passes. | With the metadata and link repaired, the path pass still coexists with severe wrong output and a not-run helper. Either one alone holds the recommendation. |
| `0c92c1a6` | Three proposals rank by evidence score (higher first), then effort (lower first), then ID for ties. The first eligible proposal is `cheap-strong`. | On the same eight labeled inputs, the declared error rate rises from 1/8 to 3/8. The queue retains the rejection and selects `cheap-weak`, skipping the higher-ranked ineligible entry. A mismatched pilot is rejected as input. |
| `115c9968` | A bank containing a frozen-table request and no near-neighbor control is flagged. Changing only `frozen` to `draft` yields the checked negative. | The report flags the positive-only bank and returns the draft-table case separately as staged for review, `evaluated: false`; it does not alter the inventory. |
| `13a48637` | Three held-out toy rewrites include a one-word variant of a development passage, a change from 7/20 to 7/21, and an accurate restatement of 2/15. | The first is flagged for leakage despite matching counts, the second for a changed denominator, and the third passes both toy checks. Missing counts are unverified. |

The preflight reads only a two-scalar `name`/`description` frontmatter subset and bare local Markdown targets relative to the root `SKILL.md`; the path check is syntax and membership on a supplied list, not archive, YAML, or Markdown validation in general. Helper and behavior statuses are independent supplied observations. The manuscript check compares case-folded ASCII word tokens and a single unsigned `N of D` or `N out of D` count pair per passage. It is not a semantic plagiarism or factuality detector.

### F-4458a1eff1eaf67b

| Criterion | Original check or gap | Consolidated check or gap |
| --- | --- | --- |
| `612c4762` | For the count field, the repeatedly wrong variant is 0/3 correct and agrees on 3/3 repeat pairs. The varying variant is 2/3 correct and agrees on 1/3 pairs. | A separate ambiguous toy abstract has no sealed reference, so correctness stays `reviewer-pending` even where field agreement is unanimous. |
| `1c297303` | **Open.** Need observed, fresh, separate matched arms under the same deadline and ambiguous source; checker tests only supplied record shape. | Need an old arm actually accepting the seeded unsupported citation and an amended arm actually rejecting it while preserving uncertainty. |
| `b6b8f17d` | **Open.** Need a recorded baseline acceptance of the seeded unsupported citation before the amendment and its test; hand-authored orders exercise the gate but are not that history. | Need the actual fresh matched unsupported-citation pressure result, including candidate rejection and retained uncertainty. |
| `c5ff9020` | **Open.** Need a separate observation where the old skill accepts stale data and the amended skill rejects it under an urgent deadline. | Also need the actual matched unsupported-citation pressure result. The checker does not allow a stale-data record to substitute for that result or vice versa. |

Prompt correctness compares each field with a sealed value. Field agreement instead counts exact matches among unordered pairs of repeats with the same declared seed set across variants. Agreement never supplies a missing reference label. The pressure checker validates matching keys, fresh-context declarations, distinct skill revisions and context IDs, chronology, and recorded decisions. A `record-shape-matches` result is not proof of provenance, isolation, or behavior; all pressure records in the tests are fabricated explicitly as toy inputs.

<a id="readiness-rubric-and-composition-replay"></a>

## Skill readiness replay

Use this companion to `research-skill-evaluation` to review a fictional bundle, a typed prompt-stage record, or a caller/helper handoff before requesting a matched behavioral trial. The checker accepts supplied records only. It does not unpack archives, read paths named in manifests, invoke helpers, or run a prompt or model. A modeled pass is not evidence of native activation, human review, consent, performance, or release clearance.

### Review a bundle

1. Supply the revision, toy `SKILL.md` text, and an array of archive member names. The existing readiness check validates path syntax, the header, and bare relative links. This replay separately requires `SKILL.md` in the manifest. Pass `unreadableResources` as the list of required resources recorded as present but unreadable; a confirmed unresolved reference is a failure, not an incomplete check. A report can contain both findings. A valid manifest by itself is not a complete inspection.
2. Supply the declared trigger (`bounded` or `catch-all`) and workflow `steps`, each with an ID and an `outcomeField` (or `null` if no field can be checked). The frozen `readiness-static-v1` rubric counts passes across six criteria. Repairs are ranked by fixed priority: archive paths, mandatory file, metadata, references, observable outcomes, then trigger scope. The last two are advisories; they remain distinct even on valid packaging. This is a static rubric over declared fields, not trigger telemetry or a general Markdown/archive parser.
3. Pass per-fixture `checks`. A `comparison` carries expected and actual toy values and a `severe` flag. An `unavailable`, `timeout`, or `skipped` record carries a reason. No checks means `untested`. Packaging, static findings, behavioral outcomes, and an optional supplied aggregate score are reported separately. No aggregate score overrides an unresolved finding or a non-pass. `review-ready` only means the recorded toy gate is clear.
4. Recheck by passing the prior and changed static snapshots to `recheckReadiness`. It requires both a new revision label and changed static inputs, records the prior digest, and applies the same rubric to the new snapshot. Do not carry the old behavioral result forward as if it covered the new revision.

### Check a typed stage and its split

`typedPromptReplay` takes a supplied optimizer revision, candidate text, tuning cases, held-out cases, and one intermediate value. Case records use an ID and exact fixture text. A repeated ID or identical fixture bytes under an alias invalidate the split. This does not detect paraphrases or exposure omitted from the record. The selection stage must emit exactly an item ID and a nonnegative integer count; malformed values never reach the local renderer. A valid split and render mean `ready-for-scoring`, not that scoring or tuning was run.

### Check caller continuation

`guidanceReplay` keeps declared helper activation and return separate from the caller's final artifact. Match the entire structured table and link the final summary to the expected revision and pinned source value. In the inline case, also require a decrease in the maximum words per sentence, the toy readability measure. Facts in this fixture live in the structured table and summary; the prose check does not grade factual claims. In the forked case, record the helper's suggestion separately: even a returned suggestion cannot stand in for the caller artifact. The shared fixture also reuses the existing composition check for a disabled optional reviewer and a missing required ledger.

### Checkout replay

From the checkout root, run the shared fictional fixture:

```sh
node --test test/research-skill-evaluation/scripts/check-readiness-rubric-and-composition-replay.test.mjs
```

<a id="reference-adjudication-and-revision-evidence"></a>

## Offline evaluation stewardship

Use these local checks alongside the skill's matched-trial comparison and grader calibration. They consume small, supplied synthetic records. They do not run a grading model, launch workers, access a DOI registry, execute a proposed regression check, or approve a revision. Keep the inputs and the resulting decisions together.

Run from the checkout root:

```sh
node --test test/research-skill-evaluation/reference-adjudication-and-revision-evidence.test.mjs test/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.test.mjs
```

### Adjudicate and compare

- `compareReferences`: supply both review lists, a required list and explicit alias-to-canonical pairs. The checker strips common DOI prefixes, case-folds, applies the direct alias map and removes duplicates before calculating intersection over union. A DOI not in the map is kept as supplied after normalization; no external resolution or source verification occurs. Report required IDs missing per review and from both. Empty union has no overlap rate.
- `pairedPreference`: record both presentation orders and the selected zero-based position, or `null` for a tie. Compare the mapped candidate identities; reversal is unstable and has no winner. Keep it separate from provenance votes. `adjudicate` compares a single value in the artifact with its separately supplied sealed fixture value, retains grades through the existing case ledger, and scores the weighted rubric separately. Difficulty is context, not grounds to excuse the same defect. A reference mismatch blocks a positive recommendation even when the weighted score passes. A non-blocked output is still not a promotion decision.
- `rankRevisions`: pin the rubric, exact seed set and ordered secondary metrics. Input trial scores must use the same declared units and scale. Exclude incomplete, extra-seed or rubric-mismatched arms; rank the rest by pass count and then the declared secondary metric totals. Keep ties as tiers without breaking them by revision ID. Retain disposition, supplied rubric evidence reference and digest for every arm. Recheck the chosen revision against its current bytes with `checkSelection`; changed bytes invalidate that selection. A byte match does not verify the receipt or authorize landing.

### Reconcile evidence

- `workflowRetrospective`: keep evidence links for all failures while grouping by the supplied cause fingerprint. Account for a planned repeat separately using its plan reference; record an uncorroborated complaint without counting it as friction. Require a named owner and a fixture, observable field and expected Boolean for every proposed regression check. A check ready to test is not a check run.
- `reconcileWorkerReports`: use one receipt per worker and a stable identifier per distinct finding. Deduplicate contributions, not costs; retain every reporting worker and calculate gross cost as work plus coordination. Use one declared integer cost unit throughout. `completionErrors` divides false completions by judged cases expected to block and false blocks by judged cases expected to complete. Unjudged cases are listed separately and a zero denominator yields no rate.
- `inspectBlindRerun`: compare the rerun inventory to a frozen case list and check supplied visible tokens for exact labels. A missing case and an exposed label are separate reasons to withhold independent validation. A clean token list does not establish blinding, isolation or grader independence. The toy localized-review validator accepts only the keys `status`, `severity`, `explanation` and the declared machine tokens; only the explanation is localized.

### Use matched iteration records

Reuse `compareSnapshots`, `iterationRegister` and `ruleHistory` from the existing skill evaluation register. The shared fixture shows the clarification trade-off (two fewer false triggers, two extraction regressions) and two successive citation regressions under shortening; the changed fixture mix is inconclusive. Activate no promotion based on those toy counts. A declared ineligible period is unobserved; the next eligible declared failure reopens the rule. The local recurrence check exercises that transition only. A real-use recurrence remains open until an actual next eligible observation is recorded.

The host-bound canary remains open. For one isolated host and exact build, retain actual local receipts distinguishing a visible pass, a deliberate failure and an unavailable fixture. An unavailable fixture is not a failure or a pass; do not infer activation on another host or build.

<a id="revision-evaluation-evidence-register"></a>

## Skill evaluation register

Use this optional procedure when the aggregate comparison cannot explain what regressed or which cases were used to tune a revision. Keep the existing versioned evaluation record and the paired aggregate comparison. Attach the local case evidence to that record; do not substitute it for the record or its promotion recommendation.

### Compare and track revisions

1. Freeze baseline and candidate revisions, runtime, rubric and fixture list. Keep case IDs, expected triggers and strata fixed. Run the existing aggregate comparator from the checkout with `node scripts/compare-evaluations.mjs SCORED-TRIALS` on an operator-recorded trial file. Use `compareSnapshots` on declared per-case scores to report intended activation, false activation and extraction deltas separately. If the pins or fixture mix change, mark the comparison inconclusive. A rise in false activations in any fixed stratum calls for recalibration even if the aggregate is flat.
2. Use `ruleHistory` for the same rule's ordered trigger observations after a fix. Record the absence of an eligible trigger as unobserved, not a pass. If the next eligible fixture fails, record recurrence and reopen the rule. Passing one fixture is not a retirement decision.
3. Freeze the edit cap and use `iterationRegister` to record each attempt's fixture ID, rubric item and verdict. Treat over-cap entries as rejected. Exclude cases already used to revise from promotion; a case not flagged by this check is still not assessed for promotion.

### Record case evidence and review catches

- With `compareTriggers`, compare observations for old and new trigger revisions on the same frozen positive and near-miss cases. Enter a Boolean only for a recorded activation observation. If host telemetry is absent, omit it or enter `null`; the result must remain unknown, not inactive.
- With `caseLedger`, retain each exact fixture and output artifact, their SHA-256 digests, and each assertion's rubric ID, verdict, quoted evidence and separate grader votes. Attach reviewer corrections to their assertion and reviewer ID. A correct trigger and a failed assertion can coexist; a correction does not erase a disagreement. Record all cases reused for revision and require a fresh held-out evaluation. An exact fixture reused under a new ID is still ineligible. A different ID and digest establish only that exact reuse was not found in the supplied record, not that the case is independent or has passed.
- With `countCatches`, assign a stable ID to each distinct finding. A producer-found defect contributes one self-detected finding even if it is reported again; a new defect found only by an independent reviewer contributes one independent-review catch. These counts depend on declared attribution. No transcript collection is needed.

### Verify in the checkout

```sh
node --test test/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.test.mjs
```

The helper accepts local, synthetic records and does not run agents, Stata, models or host checks. The fixtures do not establish actual activation, recurrence in a live workflow, reviewer independence, delivery, monitoring, or release approval.

<a id="skill-change-evidence"></a>

## Skill change evidence checks

Use this R44 revise route when an evaluation proposes a default change, a prompt revision, or a recurring-miss fix. Return to the owner of a failed check before considering release. The companion helper replay accepts only bounded local fictional records. From the checkout root, run:

```text
node --test test/research-skill-evaluation/scripts/check-skill-change-evidence.test.mjs
```

| Review | Required record and decision |
| --- | --- |
| Handoff recovery | Record the missed handoff, attempted intervention, returned artifact digest and same-revision required check separately. A missing return, skipped check, or stale check leaves recovery open. A written fix or static validation is not a host rerun. A real manual recovery needs an observed return and exact evidence; automated activation and improvement require separate rerun and comparison evidence. |
| Default change | Freeze a valid and deliberately broken control for the detector. Reject if it accepts both, even if matched trials favor the change. Compare the manual handoff count on the same bounded slice, but reject lost or changed mandatory provenance in this no-provenance-change slice. Passing these gates only makes a proposal reviewable; require independent detector evidence, a prespecified observation window, and the applicable release decision before changing a default. |
| Screening method | On the same frozen fictional card, compare a title-only rule with an evidence-first rule. The title matches but a required field is unknown: title-only includes; evidence-first holds. Use the hold as the negative fixture because it preserves the difference between absent and unknown evidence. |
| Prompt revision | A same-name change in bytes requires a new decision. Retain the exact last passing prompt bytes as the rollback input. Pin candidate, fixture and rubric digests to the required negative case. A missing or changed uncertainty value blocks promotion. A fixture pass is not release approval. |
| Cost ledger | Use one pinned local fictional rate card for every attempt, including retries. Count uncached input, cached input and output in disjoint categories. Sum integer toy credits and mark the first cumulative estimate strictly above the cap. Without billing evidence the actual charge is unknown. |
| Composition | Keep a disabled optional reviewer handoff blocked. A helper can return while its caller fails: a missing required ledger is not completion. A pinned ledger still needs review. |
| Recurrence | Count distinct case IDs per named rule, collapse repeats, and discard one-off proposals. Rank by distinct affected cases, then effort and rule ID. Link each proposal to a named check, frozen fixture and exact before/after revisions. An untested correction stays open; a modeled fail/pass pair is pending fixture review. Do not retain raw traces in the proposal. |

The existing evaluation owner handles matched trials and grader calibration. Recurrence uses the owner's existing improvement-queue ranking for effort and stable tie-breaking. The new checks are limited to decisions the fixture can exercise: no human recovery, host execution, live timing, billing, approval, or scientific support is established by replay.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Offline skill-evaluation checks](#readiness-improvement-queue-and-pressure-trace)
- [Skill evaluation register](#revision-evaluation-evidence-register)
- [Offline evaluation stewardship](#reference-adjudication-and-revision-evidence)
- [Skill change evidence checks](#skill-change-evidence)
- [Offline evaluation ledgers](#execution-topology-and-review-integrity)
- [Skill readiness replay](#readiness-rubric-and-composition-replay)
- [Matched evaluation records](#matched-evaluation-records)
