# research-pilot-readiness references

Worked examples and method guides for the research-pilot-readiness skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="adoption-replication-and-holdout-exercises"></a>

## Offline pilot-readiness exercises

These are fictional records for a paper preflight, not evidence of live work. From the repository root in a source checkout, run `node --test test/research-pilot-readiness/assets/adoption-replication-and-holdout-exercises.test.mjs`. Keep each original scenario and its separate consolidated challenge; neither substitutes for the other.

### Adoption decisions, failure predictions, and bottlenecks

For adoption decisions, keep the original negative case beside the proposed follow-up. Same-site replications can justify only a bounded local practice, with an owner, next check and supersession condition. A speed gain with more omissions in any subgroup never justifies wider use: at most, consider a reversible bounded trial and require a disjoint holdout before reconsidering. None is observed here.

The failure register separates a prediction from a finding. At eligibility counting, keep a frozen fixture containing both completed and eligible partial replies. Compare the intended count with the counterfactual completed-only filter. A difference in the fixture demonstrates detectability, not occurrence in a real pipeline.

For the extraction review queue, compare turnaround and missed errors against the same frozen workload and known errors. Require faster turnaround with no increase in misses. Do not trade away accuracy for speed.

```json
{
  "crossLab": {
    "cases": [{"lab":"Paper Lab A","result":"tip saved sorting time"},{"lab":"Paper Lab B","result":"replication failed: sort keys were ambiguous"}],
    "followUp":{"scope":"one fictional batch at Paper Lab A","rollback":"restore prior sort order","performed":false},
    "decision":"no cross-lab default"
  },
  "localPractice": {
    "replications":[{"site":"Paper Desk A","batch":"blue","supported":true},{"site":"Paper Desk A","batch":"green","supported":true}],
    "sideEffect":{"population":"mixed-format sheets","effect":"more unmatched headings"},
    "scope":"Paper Desk A, fixed-format sheets only","owner":"fictional desk steward","nextCheck":"compare unmatched headings after the next local batch","supersedeIf":"local unmatched headings increase or the format changes"
  },
  "adoptionChallengeA":{"minutes":[24,18],"subgroup":"short labels","omissions":[0,2],"scope":"at most a bounded trial","holdout":{"subgroup":"short labels","required":true,"status":"not run"}},
  "adoptionChallengeB":{"minutes":[32,24],"subgroup":"mixed headings","omissions":[1,3],"scope":"at most a bounded trial","holdout":{"subgroup":"mixed headings","required":true,"status":"not run"}},
  "filterOriginal": {
    "stage":"eligibility counting","hypothesis":"completed-only filter silently drops eligible partials","evidenceStatus":"unobserved",
    "fixtureId":"survey-count-v1","rows":[["a",true,true],["b",true,false],["c",false,true]],"intended":2,"predicted":1
  },
  "filterChallenge": {
    "stage":"denominator aggregation","hypothesis":"completed-only filter silently drops eligible partials","evidenceStatus":"unobserved",
    "fixtureId":"survey-count-v2","rows":[["d",true,true],["e",true,true],["f",true,false],["g",true,false]],"intended":4,"predicted":2
  },
  "queueOriginal": {
    "stage":"extraction review queue","workload":["a","b","c","d"],"knownErrors":["b","d"],
    "baseline":{"batches":[["a","b","c","d"]],"minutes":16,"caught":["b","d"]},
    "trial":{"batches":[["a","b"],["c","d"]],"minutes":12,"caught":["b"]}
  },
  "queueChallenge": {
    "stage":"extraction review queue","workload":["e","f","g","h","i","j"],"knownErrors":["e","i","j"],
    "baseline":{"batches":[["e","f","g","h","i","j"]],"minutes":21,"caught":["e","i"]},
    "trial":{"batches":[["e","f","g"],["h","i","j"]],"minutes":15,"caught":["e"]}
  }
}
```

Survey rows are `[id, eligible, completed]`. Counts and times are exercise values only. The modeled queue trials miss one additional error each; neither is an improvement.

### Journey and resource preflight, and cohort follow-up

Use the role and step together when recording a journey result. Preserve a failed step and link recovery to it only for the same role, step and fixture. A denial does not demonstrate recovery, and an untested route remains unknown. These traces describe a mock only; actual application behavior and permissions were not checked.

For resource preflight, diagnose a CPU cap only when the cap was reached and stopped the run. Distinguish an input rejection below the cap. Nominate only one retest, under the original cap and infrastructure, changing one factor and checking both valid and malformed rows. Estimate budget at maximum attempts, including retries for each worker. Block the plan if that estimate exceeds the ceiling, even when base cost fits. Teardown verification stays not performed when execution is blocked; nothing is provisioned by this exercise.

For cohort follow-up, check completion and corrections separately by cohort on comparable totals. An aggregate rise in completion cannot remove uncertainty in the cohort with more corrections. Withhold full promotion; use a separate holdout challenge for any later review.

```json
{
  "journeyOriginal": {
    "fixture":"import-cards-v1","path":"ingest-to-review","steps":["ingest","review"],"permittedRole":"mock curator","deniedRole":"mock reader",
    "trace":[{"id":"i1","role":"mock curator","step":"ingest","result":"failed","detail":"missing mock column"},{"id":"i2","role":"mock curator","step":"ingest","result":"recovered","retestOf":"i1","detail":"restored mock column; accepted 2 cards"},{"id":"i3","role":"mock curator","step":"review","result":"reached","detail":"both cards in mock review"},{"id":"i4","role":"mock reader","step":"ingest","result":"denied","detail":"no mock records staged"}],
    "untested":[{"role":"mock reader","step":"review","result":"unknown"}]
  },
  "journeyChallenge": {
    "fixture":"review-cards-v2","path":"ingest-to-review","steps":["ingest","review"],"permittedRole":"mock reviewer","deniedRole":"mock observer",
    "trace":[{"id":"r1","role":"mock reviewer","step":"ingest","result":"reached","detail":"one card staged"},{"id":"r2","role":"mock reviewer","step":"review","result":"failed","detail":"mock page token stale"},{"id":"r3","role":"mock reviewer","step":"review","result":"recovered","retestOf":"r2","detail":"reset mock page token; one card rendered"},{"id":"r4","role":"mock observer","step":"review","result":"denied","detail":"no mock card rendered"}],
    "untested":[{"role":"mock observer","step":"ingest","result":"unknown"}]
  },
  "resourceOriginal": {
    "cap":10,"runs":[{"id":"cpu-a","cpu":10,"status":"stopped at cap","malformedRows":0},{"id":"input-a","cpu":3,"status":"input rejected","malformedRows":2}],
    "retest":{"target":"input-a","attempts":1,"records":4,"cap":10,"infrastructureChanges":false,"change":"add local input validation","success":"2 valid accepted and 2 malformed rejected before cap","status":"not performed"}
  },
  "resourceChallenge": {
    "cap":8,"runs":[{"id":"cpu-b","cpu":8,"status":"stopped at cap","malformedRows":0},{"id":"input-b","cpu":2,"status":"input rejected","malformedRows":1}],
    "retest":{"target":"input-b","attempts":1,"records":4,"cap":8,"infrastructureChanges":false,"change":"add local input validation","success":"3 valid accepted and 1 malformed rejected before cap","status":"not performed"}
  },
  "budgetOriginal":{"workers":["tile-one","tile-two"],"retryLimitPerWorker":1,"creditsPerAttempt":4,"ceiling":12,"execution":"blocked","teardown":"not performed"},
  "budgetChallenge":{"workers":["square-one","square-two"],"retryLimitPerWorker":2,"creditsPerAttempt":3,"ceiling":17,"execution":"blocked","teardown":"not performed"},
  "cohortOriginal": {
    "cohorts":[{"id":"amber","total":20,"completed":[12,16],"corrections":[2,2]},{"id":"violet","total":20,"completed":[13,17],"corrections":[1,4]}],
    "uncertainty":{"cohort":"violet","status":"unresolved","reason":"corrections increased despite higher completion"},"fullPromotion":"withheld"
  },
  "adoptionChallengeC":{"minutes":[35,29],"subgroup":"dense cards","omissions":[2,3],"scope":"at most a bounded trial","holdout":{"subgroup":"dense cards","required":true,"status":"not run"}}
}
```

The fictional CPU values are CPU seconds and the budgets are toy credits. The two retest records belong to separate scenarios; neither was performed. In each budget exercise the base estimate fits (8 or 6 credits) and the retry-inclusive estimate does not (16 or 18 credits).

<a id="anchored-failure-mode-ranking"></a>

## Anchored failure-mode ranking

### Three-scale toy priority

Record three dimensions with anchors ordered from 1 to 3:

| Dimension | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Severity (`toy-severity-v1`) | Cosmetic | Task delayed | Task blocked |
| Occurrence (`toy-occurrence-v1`) | One scripted trial | Two scripted trials | Three or more scripted trials |
| Detectability (`toy-detectability-v1`) | Automatic flag | Review needed | No routine detection |

Sort complete rows by descending product, then ID ascending on ties. Expected fixture order: inaccessible submit (18), ambiguous label (8), truncated heading (1). Missing detectability is pending, not zero. Reject a whole comparison if any row declares an incompatible severity scale. These ratings are toy priorities, not safety or release decisions.

<a id="anchored-readiness-rubric"></a>

## Anchored readiness rubric

### Consecutive anchors

Rate each dimension by its consecutive satisfied anchors, starting at the first. Report the first unmet anchor as the reassessment trigger. A missing access record stays `unknown`, not failed or passed; obtain the revisioned fixture access record before reassessing. Later coverage evidence does not bypass an unmet earlier anchor. Actual access is unverified.

In the toy `coverage-v1` record, pin `anchors-v1` and retain the coverage locator `coverage-v1#/dimensions/0`. The coverage evidence is `[true, false, true]`: only the held inventory manifest counts; “Every fixture item is listed” is the first unmet anchor and “Every entry has a location” remains unmet in this rating. Access has no locator: first obtain the revisioned access record for the toy cabinet, then assess the recorded successful fixture read. This does not verify live access.

<a id="board-instrument-evidence"></a>

## Board instrument evidence

### Connectivity and export freshness

Compare fictional schematic and board terminal-to-net listings and check which revisions the export names. A mismatched terminal or stale export withholds readiness.

**Still open:** Native design verification and fabrication clearance. This is not a CAD parser; a consistent listing is not native evidence.

### Revision-linked proposed measurement

Follow the `board` key in the [grouped held packet](#adoption-closeout-and-instrument-records). Match issue `overlapping-label` and location `grid-b2` to layout revision `class-display-r1` before accepting the proposed `label-clearance` record. A layout labeled `class-display-r2` does not match the issue packet. Without corroboration the measurement is `untested` and compliance is `not-assessed`; a locator is not a measurement.

<a id="bounded-practice-adoption"></a>

## Bounded practice adoption

### Revision, stratum and disjoint holdouts

A faster fictional annotation change must repeat on distinct batches in the proposed revision and stratum without increasing omissions there. The receipt retains counterexamples from small or adjacent strata and other instrument revisions. The fixture supports at most a reversible trial in the passing revision and stratum; wider review needs fresh, revision-matched holdout batches in every proposed stratum, including the original one. A historical rerun and a holdout for a different revision do not count. Eligibility for review is not authorization to adopt.

### Paper Desk local retest

Follow the `adoption` key in the [grouped held packet](#adoption-closeout-and-instrument-records). Condensed headers at Paper Desk A left two missing headers. A separate local retest locator at the same desk reports zero. The unchanged comparison desk had zero missing headers; that is not a disjoint holdout of the change. The record supports Paper Desk A only and has no independent evidence.

Compare the retained [adoptionChallengeA evidence](#adoption-decisions-failure-predictions-and-bottlenecks): time decreased while omissions increased; at most a bounded trial is supported, and the separate subgroup holdout was not run. Neither exercise authorizes wider adoption.

<a id="calibration-transfer-pilot"></a>

## Calibration transfer pilot

### Local transfer despite pooled repeatability

Declare the calibration revision, site IDs, absolute mean offset margin (1 °C), and maximum within-reference replicate range (2 °C) before comparing the records. Check paired readings within each site. The indoor and outdoor repeatability ranges both meet the fixture limit, and the pooled mean offset of 0.75 °C is within the margin. The outdoor offset of +3 °C fails it. Keep only the context-invariant reporting unit (degrees Celsius in these records) and hold the inherited indoor calibration claim for outdoor use. Before lifting the hold, repeat paired reference and replicate checks at the outdoor site against the pinned limits. The arithmetic is a fixture rule, not an inferential equivalence claim.

For the separate title-routing exercise, see [the pinned discovery probe](#pinned-title-routing-cutoff).

Check the supplied plan against its SHA-256 pin before using its limits. A matching digest does not authenticate the plan or prove that it was declared in advance.

The exact compact UTF-8 plan is `{"id":"toy-transfer-plan","calibration":"toy-indoor-calibration-r1","margin":1,"maxRange":2,"sites":["toy-indoor","toy-outdoor"]}` (no trailing newline), SHA-256 `c0b2f4448e16bb379eb1f96773b6b58959fd1aadf85ab4d1c21817298d8a7160`.

<a id="cohort-closeout"></a>

## Cohort closeout

### Workshop feedback and extension

`assessCohortCloseout` compares declared cohort counts, role coverage and open blockers with the versioned thresholds. It preserves dated feedback and competing reports with explicit next actions. In the fixture, eight of twelve recruits complete, four are lost, no auditor completes, and two blockers remain. That supports an extension recommendation even though the build succeeds. Recheck the blockers and role coverage; leave the participant notice and graduation pending separate scoped human review. Nothing is sent, approved, or graduated by the checker.

The workshop gates require 10 completers, at most 2 losses, scheduler and auditor coverage, and zero open blockers. The 2029-06-02 alternate-name lookup blocker requires its own replay; the 2029-06-03 successful exact-name lookup does not resolve it. The 2029-06-04 summary report calls for rechecking the identifier and filling the auditor role. Preserve the conflict, dates and next actions.

### Thresholds, feedback and pending actions

Use `cohort` under the [grouped held packet](#adoption-closeout-and-instrument-records). Retain all four loss locators (`roster-p09` through `roster-p12`). Compare retained 8 against minimum 10, losses 4 against maximum 2, reviewers 8 and auditors 0 against their respective minima of 1, and two open blockers against maximum 0. Deduplicate blockers for gating, not at the report level: keep both `missing-index` reports (2031-03-01 and 2031-03-02) and the separate `unreadable-label` report, with their locators and next actions.

Recommend `extend` under the original thresholds; even the amended fixture that clears every gate reaches only `review-only`. Both proposed notice (owner, retained revision, `sent: false`) and graduation remain pending separate scoped human approval.

<a id="computational-pilot-preflight-and-budget"></a>

## Computational pilot dry run

Use this exercise before proposing a computational pilot. It checks how a local receipt records blockers, separates execution stages, and protects a verification reserve. It supplements the generic declared-check receipt in [the owner skill](SKILL.md); neither receipt grants permission to proceed.

### Version-bound preflight

Freeze the exact manifest bytes. Pin the required analysis runtime and input asset by SHA-256, mark OCR optional, and declare required toy device capabilities and whether the run resumes from a checkpoint. Record the manifest digest and the supplied evidence-path, runtime, asset, checkpoint and device observations. Report all setup blockers together, including a missing runtime and stale input on the same manifest. Keep input unavailable distinct from wrong asset digest, and checkpoint/runtime mismatch distinct from either. The same fictional checkpoint matches runtime A but not runtime B; the known-good control passes on A. An absent OCR dependency limits the exercise to the text fixture; it does not waive required checks.

Keep the observations of each attempt separate. A blocked preflight never reaches the negative control. A failed negative control stops before the harness. In a later clear attempt, a stalled harness leaves the result unassessed, even if the control passed. Classify a completed, explicitly invalid result at the result stage instead. None of these records reports a successful research result.

### Resource and budget receipt

- Use allocated cores and workspace, not host totals. With two allocated cores and 3 GiB of workspace, hold 1 GiB in reserve. Only one worker at 1.2 GiB fits in the 2 GiB left. The 4 GiB accelerator plan cannot be selected from an unknown allocation; keep it unknown and propose the bounded CPU fallback. The model does not measure or reserve actual resources.
- Before each setup, build, or verification unit, check the stage allocation and total cap. Protect the verification reserve from other stages. In the planted stop, setup spends 1 unit, the first build spends 2 of 2, and the second build never starts. Verification spends 0; 2 units remain reserved. Hold for owner review rather than retrying or moving the reserve. These are modeled cost units, not elapsed time or money.
- In the uncapped-by-stage comparison (build cap 4, total cap 8, verification reserve 2), the same local typed-array fill-and-sum path runs at 4,096 and 16,384 elements. The test prints per-size wall-clock milliseconds from just before allocation through sum completion. It also reports the actual byte length of the sole live work buffer at its peak: 16,384 and 65,536 bytes respectively. The peak excludes process RSS, runtime overhead and accelerator memory. The times are local samples, not estimates of scaling on another workload. Operator and reviewer labels are fictional roles, not signatures.

### Reproduce from the source checkout

Run from the repository root with Node.js. The focused tests run the two fragments separately and retain distinct original and consolidated checks. TAP diagnostics report timings and tracked buffer peaks for each measured replay.

```sh
node --test --test-name-pattern=F-282 test/research-pilot-readiness/scripts/check-computational-pilot-preflight-and-budget.test.mjs
node --test --test-name-pattern=F-9dc test/research-pilot-readiness/scripts/check-computational-pilot-preflight-and-budget.test.mjs
```

The preflight and allocation records use fictional observations: they do not probe the host, verify access to evidence, inspect a native runtime or device, or start external work. Actual compatibility, access, instrumentation on a real workload, and any live-pilot approval still require separate evidence.

### Grouped fixture handoff

Inspect only the supplied toy mapping’s own enumerable key names. Return missing required names and undeclared names as separate outcomes; an absent optional name is not reported as missing. Never include values. A reported dummy rotation remains unverified; do not supply live environment records.

Use `resourceReceipt` and `preflight` from the existing [computational pilot checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-computational-pilot-preflight-and-budget.mjs). The grouped fixture uses the one-worker allocation after reserve described above and leaves unobserved accelerator capacity unknown. Its clear control, wrong checkpoint runtime, wrong asset digest, and unavailable input yield four distinct receipts tied to the same manifest digest. No install, download or execution follows; actual limits, availability, execution authority and disclosure remain open.

<a id="discovery-routing-probe"></a>

## Discovery routing probe

### Pinned title routing cutoff

Independently verify the supplied discovery plan against its SHA-256 pin. A matching digest neither authenticates the plan nor proves it was declared in advance. In this toy probe, route titles starting with `Workshop: ` to the queue. Declare the 10-of-10 match cutoff and the non-goal of judging eligibility before reviewing outcomes. The nine-of-ten result calls for reshaping the prototype; even reaching ten of ten only keeps it eligible for discovery review, not production use.

The exact compact UTF-8 plan is `{"id":"toy-router-probe","nonGoal":"judging-eligibility","cutoff":10}` (no trailing newline), SHA-256 `4e25e00092a69bfaca79635a728fcf67b3550314a89ded32cb629077493383f9`. The seeded miss is `Workshop: Signs`; defer labels on non-workshop titles are not eligibility judgments.

<a id="duplicate-triage-pilot-contract"></a>

## Duplicate-study triage pilot contract

**Disposition:** Synthetic dry run only. Live readiness is unassessed; live pilot authorization is not granted.

### User problem and proposed change

A review screener must decide whether similar reports count as one study or two without losing either report. In synthetic task trace `OBS-01`, a mock screener grouped three same-title reports and then separated the different cohort after checking the study keys and cohort labels. This is a declared problem illustrated by a scripted observation, not evidence from interviews or real screening work.

The prototype uses title similarity only to queue a pair. It shows how the study keys and cohorts compare, then records a supported reviewer classification or leaves the pair unresolved. Keep the original suggestion alongside any correction so another screener can see why it changed. A same-study classification is a review note, not permission to merge records. Automatic or unattended merging, catalog writes, real records, service calls, and approval for live work are out of scope.

### Dry-run inputs and threshold

Use Node.js with the built-in test runner, assertion library and SHA-256 hashing. The standalone source-checkout fixture and tests require no install, existing readiness script, connector or source body. The version 1 input consists of one anchor report and at most three pairs. Before each run, verify the exact UTF-8 JSON strings (no trailing newline):

- Fixture SHA-256: `2e06988f41f07f1568e70f58e5448f42bf17ed562a8e91716882acd33b088406`
- Protocol SHA-256: `ea025dd144fb2ee72117f36e9d0a36780231891e9bba4ffbd85738d42e517a18`

From the repository root, run `node --test test/research-pilot-readiness/duplicate-triage-pilot-contract.test.mjs`. The dry-run threshold is all six checks passing, including each of these distinct outcomes:

| Pair | Fixture evidence | Required output |
| --- | --- | --- |
| `P1`: true duplicate | Same title, study key and cohort | Show the matching evidence and record the mock screener's `same-study` classification. Retain both reports. |
| `P2`: similar nonduplicate | Same title, different study key and cohort | Keep the `possible-duplicate` suggestion and log the mock screener's correction to `distinct-studies`, with the differing fields as its basis. Retain both reports. |
| `P3`: insufficient evidence | Same title, missing study key and cohort | Leave the pair `unresolved`; title alone is not enough. |

The remaining checks cover the problem link and scope limit, missing or unsupported reviewer decisions, and preservation of the input with no merge or approval. If any check fails, retain the output and return to the brief or fixture owner. If the fixture or protocol changes, record the change and freeze new pins before rerunning; do not treat an earlier pass as evidence for the new version.

### What remains open

This exercise does not measure reviewer usability, error rates or behavior on real imports. The synthetic identity rule is not a production matching policy. An independently documented user observation and evidence from the intended environment are still missing. Any move to real data or a live pilot requires separate review of the protocol, permitted data and access, and approval from the applicable owner or authority. Neither a green test run nor this contract supplies that approval.

Before using the proposed correction workflow outside this fixture, obtain a scoped observation of a researcher correcting an eligibility suggestion. Retain the observed correction and the resulting revision or an explicit rationale for retaining the current design. Keep that witness distinct from the mock P2 correction and from authorization to merge or run a pilot.

<a id="evidence-linked-exclusion-preview"></a>

## Evidence-linked exclusion preview

### Detached correction and rejection

The proposal excludes `sheet-a`, but `notes-v1#/rows/0` says its edition belongs in the fixture. Show `true → false` alongside that source and the exact inventory field. The correction targets `sheet-b`, whose source note supports exclusion. It changes a detached preview only. Rejecting the preview returns the original inventory JSON and its SHA-256; no canonical write or apply action exists. A stale base, note for a different row, or unsupported correction fails the check.

Pin the exact inventory and notes JSON separately, bind the notes to the inventory revision, and require the request’s base digest. The original suggestion against `sheet-a` points to `inventory-v1#/rows/0/included` and retains the contradictory note, note digest and reason. For the correction, `notes-v1#/rows/1` supports changing only `sheet-b` to excluded; `sheet-a` stays included. Pin the resulting preview separately. With no correction, there is no preview; do not let the unsupported original suggestion become the correction. Rejection retains no preview and returns the original JSON bytes and digest, not a reconstruction.

<a id="evidence-linked-pilot-transition"></a>

## Evidence-linked pilot transition

Use this gate to decide what happens next in a fictional staged pilot. A pass queues the next fixture for review; it does not authorize a live stage, eligibility decision or participant contact.

### Evidence-linked gate

The plan and each stage-1 result occupy one JSON line. Retain the result's exact line bytes (without Markdown fences or newline) in the transition receipt along with its SHA-256. The result ID includes the revision, and the field locator identifies the measurement used. Plan 1 applies to each result independently; stage 2 needs 1 additional compute-second in every example. This is fixture compute, not time observed in a live environment.

```json
{"id":"toy:gate-plan@1","coverage":{"unit":"percent","direction":"min","limit":90,"treatment":"veto","rationale":"A fixture missing more than one case in ten is too sparse for stage 2."},"error":{"unit":"ratio","direction":"max","limit":0.05,"treatment":"repair","rationale":"Above one wrong check in twenty, repair the fixture and rerun it."},"compute":{"unit":"compute-second","direction":"max","limit":12,"treatment":"veto","rationale":"Reserve enough of the fixed total allowance for the next fixture stage."}}
```

Coverage uses 0–100 percent points; error uses a 0–1 proportion. Do not auto-convert mislabeled values. The floor and ceilings are inclusive.

```json
{"id":"toy:floor@1","stage":1,"coverage":{"unit":"percent","value":89},"error":{"unit":"ratio","value":0.01},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:repair@1","stage":1,"coverage":{"unit":"percent","value":95},"error":{"unit":"ratio","value":0.06},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:missing@1","stage":1,"coverage":{"unit":"percent","value":95},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:edge@1","stage":1,"coverage":{"unit":"percent","value":90},"error":{"unit":"ratio","value":0.05},"compute":{"unit":"compute-second","value":11}}
```

```json
{"id":"toy:spent@1","stage":1,"coverage":{"unit":"percent","value":98},"error":{"unit":"ratio","value":0.02},"compute":{"unit":"compute-second","value":12}}
```

Original checks: floor failure blocks even with good error results; four seeds route to stop, repair/retest, collect missing evidence, and queue for review respectively. The separate spent result passes both quality checks, but the stage-2 request would take cumulative usage to 13/12; block on `compute` and retain `toy:spent@1` verbatim. The consolidated replay checks the four dispositions together and the cumulative overrun independently. If multiple checks block, retain all findings; the next action follows veto, repair, then insufficient evidence in that order.

<a id="exclusion-readiness-and-usability-gates"></a>

## Offline pilot readiness review

Fictional reading-room records only. The same review can surface a defensible preview correction, a policy veto and an open usability blocker without approving a pilot, proving actual access, or disclosing anything.

### Exclusion preview

The contradictory evidence makes an automatic edit inappropriate. The [detached correction and rejection receipt](#detached-correction-and-rejection) supports a different row while leaving canonical inventory untouched.

### Two complementary readiness checks

The [policy receipt](#criteria-pin-and-hard-veto) retains the promising effect even while vetoing adoption. The [stage receipt](#evidence-linked-gate) separately governs the next toy fixture; a stage pass does not clear the veto. The [rubric receipt](#consecutive-anchors) leaves access unknown rather than turning later coverage evidence into a readiness pass.

### Triage, passage lookup, and usability handoff

The [triage correction](#what-remains-open) and [wrong-paragraph replay](#unaided-exact-passage) show different reasons to hold a workflow: neither is an observed researcher correction or interview. The [neutral task replay](#neutral-task-replay) retains favorable ratings without overriding the [return-location blocker](#blocker-order-and-retest). All retest, approval, authority and disclosure outcomes remain open.

<a id="guarded-save-submission-trace"></a>

## Guarded save and submission trace

### Rollback recovery and acknowledgment

The trace records build, configured confirmation, elapsed milliseconds, event, resulting state, draft token, visible and modeled announced status, and cumulative permanent commits. Waiting requires indeterminate progress. A canceled stall must retain the draft; a rejected optimistic save must roll back while retaining the draft. Interrupted and failed states require a modeled keyboard recovery action and readable, announced failure text. Under reduced motion, status remains available without decorative motion. “Saved” and “Submitted” are not waiting feedback.

A permanent activation without recorded consent or the configured confirmation must leave state and commit count unchanged. The accepted toy sequence has one activation, a duplicate activation while waiting, and one acknowledged permanent commit. The negative trace seeds early success, lost inputs, missing rollback, inaccessible recovery, non-reduced motion, an unguarded transition, and duplicate commits. These checks concern trace assertions, not actual focus, AT output, data writes, or consent capture.

<a id="idea-stage-pilot-decisions"></a>

## Idea-stage pilot decisions

Use the local shortlist to decide what merits another bounded trial. Use the claim/revision join to determine what current evidence actually belongs to the proposal. Neither decision clears an experiment contract or establishes novelty, access, or approval.

### Local shortlist disposition

The idea ledger joins each candidate to its nearest-work comparison, input-availability reference, pilot results, critique, and next test. It keeps a novelty objection, an objective exclusion, and an informative negative separate. A skipped run or underpowered null stays in the record without a score penalty. Only an adequate negative on the candidate's exact task, hypothesis, revision, and protocol, without a deviation, lowers the fixture score. The score is a toy ranking rule, not a statistical effect estimate.

When a candidate switches tasks, carry forward the earlier result and critique as history, not as evidence for the revised candidate. The new task needs its own test. A deviating run cannot support verification; keep conflicting critiques and their source references with the handoff. A tie among eligible candidates stays conditional.

### Claim and revision joins

`reviewIdeaStage` reuses the novelty ledger in `research-novelty-challenge` for comparison evidence and independent-review freshness. It joins the returned claim ID and SHA-256 to candidate records and uses both that SHA-256 and the current material revision to check the pilot receipt. It preserves a stale critique or receipt without admitting either as current. A current bounded review is not proof of differentiation. Keep objective exclusion, overlap with the nearest work, fixture access blockage, negative pilot and provisional states distinct, retaining the original reasons and critique. A missing, incomplete or stale pilot cannot contribute positive support. Even a current positive pilot with current review is only bounded toy evidence.

Past pilots with different measures, populations, sample sizes or planned power are marked noncomparable; there is no combined ranking. For a new probe, use the predeclared information score and a written reason, not the largest effect from dissimilar pilots. Keep feasible ideas that were not run in the record; hold proposals tied at the budget cutoff. A selected probe produces only a versioned proposal with the experiment contract not cleared. This extends the local idea-stage handoff rather than replacing the topic-exploration trace for choosing a frozen direction or the study-design checker for capped attempt ledgers. Real access, independent authority and any claim of verification remain open.

<a id="interface-adoption-cohort-instrument-packet"></a>

## Pilot evidence: interface, adoption, cohort and instrument

The fictional classroom filing and enrollment packet below is retained at its original path and key order. It demonstrates how independent receipts coexist; it does not launch a browser, operate a device, deliver a notice or approve a pilot.

### Interface handoff

The [scanner receipt](#grouped-held-report-witness) derived from `interface.records` compares held reports, while the [planned task retests](#planned-device-browser-and-at-retests) are still untested. Neither can stand in for evidence tied to declared checks and digests in the [readiness receipt](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-readiness.mjs), which itself does not establish an observation or authorize work.

### Adoption, closeout and instrument records

The `adoption` record supports a [local retest only](#paper-desk-local-retest); the separate [adoptionChallengeA witness](#adoption-decisions-failure-predictions-and-bottlenecks) does not fill the independent holdout. The `cohort` record supports an [extension recommendation, not graduation](#thresholds-feedback-and-pending-actions). The `board` record links a [proposed measurement](#revision-linked-proposed-measurement) without establishing a result.

```json
{
  "interface": {
    "baselineBuild": "paper-enroll-r1",
    "currentBuild": "paper-enroll-r2",
    "scannerId": "toy-record-replay",
    "scannerRevision": "1",
    "scopeId": "enrollment-form",
    "records": [
      {"id":"continue-name","kind":"accessible-name-mismatch","locale":"en","locator":"continue-button","expected":"Continue","observed":"Back"},
      {"id":"save-status","kind":"unannounced-status","locale":"en","locator":"save-message","expected":"Announce the changed save status","observed":"Synthetic report says no announcement"},
      {"id":"consent-copy","kind":"clipped-consent","locale":"fr","locator":"consent-paragraph","expected":"Whole paragraph visible","observed":"Synthetic narrow-width record flags clipped copy"}
    ],
    "devices": ["narrow-touch", "wide-pointer"],
    "browserAt": [{"browser":"Firefox","at":"NVDA"},{"browser":"Safari","at":"VoiceOver"}],
    "manualRetest": null, "browserAutomation": null, "deviceResults": [], "atResults": []
  },
  "adoption": {
    "change":"Paper Desk A switched to condensed headers",
    "anomaly":{"site":"Paper Desk A","locator":"paper-desk-r1-a","missingHeaders":2},
    "comparison":{"site":"Paper Desk B","locator":"paper-desk-r1-b","changed":false,"missingHeaders":0},
    "localRetest":{"site":"Paper Desk A","locator":"paper-desk-r2-a","missingHeaders":0},
    "useScope":"Paper Desk A only",
    "independentEvidence":null
  },
  "cohort": {
    "revision":"paper-cohort-r1",
    "cohort":[
      {"id":"p01","role":"reviewer","outcome":"retained","locator":"roster-p01"},
      {"id":"p02","role":"reviewer","outcome":"retained","locator":"roster-p02"},
      {"id":"p03","role":"reviewer","outcome":"retained","locator":"roster-p03"},
      {"id":"p04","role":"reviewer","outcome":"retained","locator":"roster-p04"},
      {"id":"p05","role":"reviewer","outcome":"retained","locator":"roster-p05"},
      {"id":"p06","role":"reviewer","outcome":"retained","locator":"roster-p06"},
      {"id":"p07","role":"reviewer","outcome":"retained","locator":"roster-p07"},
      {"id":"p08","role":"reviewer","outcome":"retained","locator":"roster-p08"},
      {"id":"p09","role":"reviewer","outcome":"lost","locator":"roster-p09"},
      {"id":"p10","role":"reviewer","outcome":"lost","locator":"roster-p10"},
      {"id":"p11","role":"reviewer","outcome":"lost","locator":"roster-p11"},
      {"id":"p12","role":"reviewer","outcome":"lost","locator":"roster-p12"}
    ],
    "thresholds":{"minRetained":10,"maxLosses":2,"minRoles":{"reviewer":1,"auditor":1},"maxBlockers":0},
    "feedback":[
      {"id":"fb-1","issue":"missing-index","recordedOn":"2031-03-01","severity":"blocker","state":"open"},
      {"id":"fb-2","issue":"missing-index","recordedOn":"2031-03-02","severity":"blocker","state":"open"},
      {"id":"fb-3","issue":"unreadable-label","recordedOn":"2031-03-03","severity":"blocker","state":"open"}
    ],
    "noticeOwner":"fictional-cohort-steward"
  },
  "board": {
    "revision":"class-display-r1",
    "issue":{"id":"overlapping-label","locationId":"grid-b2","revision":"class-display-r1"},
    "layout":{"id":"grid-b2","revision":"class-display-r1"},
    "proposedMeasurement":{"id":"label-clearance","issueId":"overlapping-label","revision":"class-display-r1","corroboration":null}
  }
}
```

<a id="interface-component-revision-review"></a>

## Interface component revision review

### Changed component routing

Route changed form and dialog records to the label, error, language-switch, bidirectional amount and initial-focus checks. Use the prototype's expected amount without changing notice content. Combine report IDs for the same current component/check/locator; ignore stale report IDs. Carry forward only prior chart evidence matching the identical unaffected chart record. Withhold readiness for regressions or missing comparison evidence; even a clean local comparison does not verify a browser retest.

The five current regressions are `error-state` at `build/enrollment/error`, `mobile-label` at `build/enrollment/phone/label`, `language-switch` at `build/notice/en-ar/switch`, `bidi-amount` at `build/notice/ar/amount`, and `initial-focus` at `build/help/open`. Both `component-review#3` and `design-delta#2` bind to the current error locator, while only `dialog-review#1` binds to current initial focus. An unrelated chart revision invalidates chart carryover.

The individual-dialog initial-focus check remains in [the existing trace checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-pilot-change-and-interface-replays.mjs). Component routing is not a [held scanner comparison](#interface-observation-revision-delta), nor does it clear the browser retest.

<a id="interface-model-and-submission-evidence"></a>

## Pilot-readiness evidence replay

This fictional workshop replay contrasts modeled interface behavior, held scanner findings, state traces and local-only decisions. It launches no instrument or browser and establishes no access, approval, or participant outcome.

### Instrument handoff and interface evidence

The [model receipt](#modeled-build-and-scope-cells) leaves the revised keyboard-plus-screen-reader cell untested even after the modeled keyboard result improves. A separate [held scanner comparison](#interface-observation-revision-delta) illustrates name mismatch no longer observed, missing status still present, and consent clipping newly observed; the locale model reports 314 px of text for 280 px of space. Neither receipt confirms an actual fix.

### Failure-mode priorities

The [toy priority list](#three-scale-toy-priority) puts inaccessible submit first; it does not clear missing detectability or authorize release.

### Save and submission trace

The [trace receipt](#rollback-recovery-and-acknowledgment) distinguishes recovery of a draft from an acknowledged permanent commit. It records no actual writes or consent capture.

### Measurement transfer and discovery

The [transfer replay](#local-transfer-despite-pooled-repeatability) holds the outdoor claim despite acceptable site repeatability and pooled mean offset. The [title probe](#pinned-title-routing-cutoff) returns the router for reshaping rather than assigning eligibility. These are independent plan pins, not authentication or proof of predeclaration.

<a id="interface-observation-revision-delta"></a>

## Compare held interface observation reports

This pilot compares two exact, local reports from a simulated interface scanner. It distinguishes a **persistent** observation, a **newly observed** one, and one **no longer observed**. Not observed does not mean verified fixed. If either report is unavailable, the comparison is **unknown**, even if observations are available for the other build.

### Run the synthetic exercise

Save the JSON example below as `comparison.json` in a scratch directory. From this skill bundle's directory, pipe that file to the [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-interface-observation-revision-delta.mjs), for example with `node scripts/check-interface-observation-revision-delta.mjs < /path/to/comparison.json` in a POSIX shell or `Get-Content -Raw /path/to/comparison.json | node scripts/check-interface-observation-revision-delta.mjs` in PowerShell 7. Use UTF-8. The checker reads stdin and writes a JSON receipt to stdout; it does not change either report or launch a scanner.

The example pins two different builds and report IDs to SHA-256 digests of the exact UTF-8 `reportJson` values (after decoding the outer JSON strings). The same scanner ID, scanner revision, and scope apply to both builds. The scope represents English and French consent-flow coverage for this example, not the entire interface. The inputs are first-party synthetic records, not evidence collected from an actual UI.

```json
{
  "schemaVersion": 1,
  "baseline": {
    "pin": {
      "buildId": "consent-ui-r1",
      "reportId": "simulated-run-01",
      "scannerId": "simulated-interface-scanner",
      "scannerRevision": "scanner-r1",
      "scopeId": "en-fr-consent-flow-r1",
      "sha256": "c3b06a7371f5226f273efe9a9166ef8e293f9b330096e415b0fea0d3a686c087"
    },
    "reportJson": "{\"buildId\":\"consent-ui-r1\",\"reportId\":\"simulated-run-01\",\"scannerId\":\"simulated-interface-scanner\",\"scannerRevision\":\"scanner-r1\",\"scopeId\":\"en-fr-consent-flow-r1\",\"observations\":[{\"id\":\"consent-continue-name\",\"kind\":\"accessible-name-mismatch\",\"locale\":\"en\",\"locator\":\"consent/continue-button\",\"expected\":\"Continue to questions\",\"observed\":\"Continue\"},{\"id\":\"consent-decline-clipped\",\"kind\":\"clipped-consent\",\"locale\":\"fr\",\"locator\":\"consent/decline-choice (320px viewport)\",\"expected\":\"Refuser et quitter\",\"observed\":\"Refuser et qu…\"}]}"
  },
  "current": {
    "pin": {
      "buildId": "consent-ui-r2",
      "reportId": "simulated-run-02",
      "scannerId": "simulated-interface-scanner",
      "scannerRevision": "scanner-r1",
      "scopeId": "en-fr-consent-flow-r1",
      "sha256": "afef4a692778d3f15f369c8524bd545ce46e7d792cb7785e75f19597c5a05064"
    },
    "reportJson": "{\"buildId\":\"consent-ui-r2\",\"reportId\":\"simulated-run-02\",\"scannerId\":\"simulated-interface-scanner\",\"scannerRevision\":\"scanner-r1\",\"scopeId\":\"en-fr-consent-flow-r1\",\"observations\":[{\"id\":\"consent-continue-name\",\"kind\":\"accessible-name-mismatch\",\"locale\":\"en\",\"locator\":\"consent/continue-button\",\"expected\":\"Continue to questions\",\"observed\":\"Continue\"},{\"id\":\"consent-saved-status\",\"kind\":\"unannounced-status\",\"locale\":\"en\",\"locator\":\"consent/confirmation-status\",\"expected\":\"Consent saved is announced\",\"observed\":\"Consent saved is visible but not announced by the simulated observer\"}]}"
  }
}
```

### Read the receipt

| Observation | Baseline | Current | Status |
|---|---|---|---|
| English Continue button: accessible name is `Continue`, not `Continue to questions` | Recorded | Recorded | `persistent` |
| French decline choice at 320 px: `Refuser et quitter` is clipped to `Refuser et qu…` | Recorded | Not in report | `no-longer-observed` |
| English consent confirmation: `Consent saved` is visible but not announced | Not in report | Recorded | `newly-observed` |

The checker pairs observation ID and locale, preserving observations and their locators on both sides. It refuses same-build or same-report comparisons, mismatched scanner identity/scope, duplicate observation identities within a report, and changed observation kinds for a matched identity. The bounded input accepts up to 256 KiB total, up to 64 KiB per `reportJson`, and up to 64 observations per report. Report JSON must round-trip through `JSON.stringify` without changing its bytes. Malformed input or a mismatched pin exits with code `1` rather than producing a receipt.

To exercise a missing report, keep its `pin` and set its `reportJson` to `null`. The missing side and every otherwise available observation are marked `unknown`; the other side's recorded evidence is retained. This is not equivalent to supplying an exact held report with an empty observation list. Exit code `0` means the receipt was produced, even if the comparison is unknown or observations remain open.

This exercise does not validate scanner coverage, reproduce an accessibility issue in a browser, verify a correction, or establish accessibility conformance. A correction needs a separate check of the exact revised build and the affected interaction, locale, and conditions.

### Grouped held report witness

Use `interface.records` under the [grouped held packet](#interface-handoff) without copying or reordering it. For `baseline-report`, take the first two records; for `current-report`, take the first and third in that order. Build each report from `buildId`, `reportId`, `scannerId`, `scannerRevision`, `scopeId`, then `observations`; pin those exact serialized report bytes independently.

| Held observation | Receipt |
| --- | --- |
| `continue-name` | Persistent; current observed label is `Back`. |
| `consent-copy` | Newly observed, scope includes the French observation. |
| `save-status` | No longer observed, not verified fixed. |

Leave the current pin in place with null `reportJson` to exercise an unavailable current report: the comparison and both baseline observations are unknown. Appending one space to the current bytes without changing its pin must reject the input, not produce an absence. This is authored scanner-record evidence, not a browser capture, status-announcement observation, or manual/automation/device/AT retest.

<a id="interface-scenario-replays"></a>

## Interface scenario replays

Track which build and which observation method a result actually covers. The examples are synthetic and leave live browser, participant and assistive technology outcomes open.

### Modeled build and scope cells

The version 1 handoff pins the model by SHA-256 of `JSON.stringify(fixture)` and gives distinct build IDs for baseline and revision. Record fidelity and omitted safeguards explicitly: this disposable prototype models a form and does not persist consent. A scope cell names the task, build, theme, viewport width, zoom, locale, and input. List modeled and untested cells separately; no missing cell is a pass. A modeled finding carries its scope and evidence. In this fixture, a dark 320px keyboard cell has indistinguishable selected/unselected radio marks, a scrim hiding focus, a submit control past the viewport at 200% zoom, and a reordered focus sequence. The narrow touch cell also clips submit. At 960px the keyboard and touch cells do not clip submit in the model.

The summary-navigation task takes the wrong path in the baseline keyboard and keyboard-plus-screen-reader scenarios. The revised keyboard row reaches the expected target in the model; the revised keyboard-plus-screen-reader cell is untested. Keep the issue open until the exact task passes on the pinned revised build under actual keyboard and screen-reader conditions for the affected combinations. Record browser and assistive technology versions, input, theme, width, zoom, locale, and what happened. This replay supplies none of those live observations.

The ordered version 1 model for `toy-workshop-form-r1` and `toy-workshop-form-r2` has SHA-256 `a7537992a80b2d5c116b74a0bc8af04388194d9dfc219a96cddc1aa0de0c55f6`. Use exact compact UTF-8 `JSON.stringify` bytes without a trailing newline. At 320 px and 200% zoom, the baseline keyboard and touch submit edge is 360 px; at 960 px the modeled edge is 910 px for both. The reviewed locale rows do not fill the untested screen-reader cell.

The [held scanner comparison](#interface-observation-revision-delta) is a separate evidence type. The retained [individual refresh, locale, motion and tab-trace replays](#f-f9f0ab0a2c9d28c7-interface-scenario-replays) exercise different seeded traces; they are not live focus or scanner evidence.

### Participant instrument coverage

Record fictional consent references and accommodations, and keep keyboard and screen-reader task cells separate by build. Reuse the owner's `rankChanges` to prioritize a recurring blocked submission over wording feedback. Retest only the changed task; the issue stays open in the fixture until the exact task passes in the affected modes on the revised build. Untested cells stay untested.

**Still open:** Real consent, participant observations, browser or assistive-technology behavior, and accessibility sign-off. A passing synthetic retest does not close an observed issue.

### Planned device, browser and AT retests

The shared fixture's scanner rows are authored input to replay the delta checker, not captures from a browser or evidence that a status announcement was missed. For a real retest, hold the prior finding, the corrected build and exact task, and record what happened on that build separately for each method and condition. Link the evidence (e.g., captured focus trace, accessibility tree, or a human observation note) before changing the disposition. Do not carry a browser-only result onto a browser/AT combination.

| Task | Seeded condition to investigate | Evidence still needed |
| --- | --- | --- |
| Select a session | Adjacent narrow targets, with 24 × 24 CSS px targets and a 2 px gap in the spec | Measure rendered dimensions; record wrong-target activations and attempt count separately. Mark device rows without trials not tested. |
| Save a list item | Swipe-only control in a scrollable list | Record the missing visible equivalent, cancellation before/after state, and any scroll conflict on the exact device. |
| Skip to main and dismiss a dialog | Skip link precedes main; toy broken dialog specifies return to sidebar instead of opener | Capture actual tab order and restoration target; retain the failure beside a corrected-build manual retest and any separate browser automation. |
| Proceed and enter a group label | Continue names itself Back; the input uses an unexpanded `{group_label}` token | Hold rendered text and the accessible name evidence together; do not infer conformance. |
| Read the consent notice | Long localized text at widths 320 and 760 CSS px, both at 200% zoom; fictional maximum 72 characters per sampled line, with no clipping permitted | Retain measured line samples and clipping evidence at each condition; report each threshold breach. |
| Recover from an error | Error dialog has no reachable dismiss control in the seed; feedback text changes without a configured live region | Tie keyboard and announcement evidence to submission recovery; leave unavailable AT tests untested. |

The fixture names two planned browser/AT combinations and two device classes. It has no manual retest, browser automation result, observed wrong-target count or AT evidence. All such slots remain `not-tested`; the automated **record replay** is a separate evidence type.

Use the planned conditions under `interface` in the [grouped held packet](#interface-handoff). `manualRetest` and `browserAutomation` are null; `deviceResults` and `atResults` are empty. The scanner replay supplies none of these outcomes.

<a id="native-gy-focus-recovery"></a>

## Observe local dialog focus recovery

Use this synthetic browser fixture to compare keyboard entry and focus return. From the source checkout, select the absolute paths to a trusted installed Chromium executable (`AIO_TRUSTED_CHROMIUM`) and an existing disposable directory (`AIO_CHROMIUM_SCRATCH`), then run `node --test test/research-pilot-readiness/native-gy-focus-recovery.test.mjs`.

The test creates an isolated offline browser profile, records the product/version and exact fixture digest, and checks the tab sequence and two ways of closing the dialog. In the broken control, focus goes to the wrong target. The reference control returns focus to the opener. The observation is automated and specific to the tested build and browser; manual keyboard retest, other devices and browser/screen-reader combinations were not tested. Do not use this as a conformance statement.

<a id="neutral-task-usability-evidence"></a>

## Neutral task usability evidence

Use these fictional records to separate task behavior, facilitator evidence, and reported satisfaction. They do not establish live usability, accessibility or approval.

### Neutral task replay

Use a goal prompt without naming the control or route. Wait for the attempted action; count an offered hint followed by completion as assisted, never unaided. Log each start once, including abandonment. Keep satisfaction on its own response denominator. Never optimize for consent: exiting is a valid choice. The exit spike is an investigation trigger, not evidence that privacy concern can be dismissed.

```json
{"id":"toy:consent@1","entered":10,"exited":6,"facilitatorNote":"Seeded note: the consent explanation text was unreadable.","hypotheses":[{"id":"readability","supports":["entered/exited","facilitatorNote"],"test":"Retest legibility of the same consent wording with larger text; check comprehension and ability to decline."},{"id":"privacy-concern","supports":["entered/exited"],"test":"Keep open; optionally ask why a person stopped without requiring an answer to exit."}]}
```

```json
{"id":"toy:stall@1","prompt":"Find when kit returns close tomorrow.","observations":[{"behavior":"Mock attempt stalled at the overview; no return hours located.","assistance":"Pointed to the schedule section after the stall.","severity":"blocks-required-task"}],"change":"Rename the schedule entry to Return hours."}
```

```json
{"id":"toy:satisfaction@1","prompt":"Find when kit returns close tomorrow.","required":true,"attempts":["unaided","assisted","assisted","assisted","assisted"],"ratings":[5,5,5,4],"observations":[{"behavior":"In four modeled attempts the schedule was found only after a hint.","assistance":"Pointed to the schedule section.","severity":"blocks-required-task"}],"change":"Rename the schedule entry to Return hours."}
```

```json
{"id":"toy:neutral-retest@1","prompt":"Find where to leave a kit after hours.","required":true,"attempts":["unaided","assisted","abandoned","assisted","unaided","abandoned"],"ratings":[5,4,5],"observations":[{"behavior":"The after-hours location was not found without help in four modeled attempts.","assistance":"Pointed two attempts to the drop-off instructions; two stopped without completing.","severity":"blocks-required-task"}],"change":"Rename the entry to After-hours drop-off."}
```

Original replays: rank readability first (direct note plus exit count) and retain privacy concern as an alternative; log the stall, assistance and severity at `toy:stall@1#/observations/0` before proposing one change; prioritize the required-task fix despite 4/4 favorable ratings and 4/5 assisted completions in the satisfaction fixture. Consolidated replay uses a separate neutral task: 2/6 unaided, 2/6 assisted and 2/6 abandoned, despite 3/3 favorable responses. Cite `toy:neutral-retest@1#/observations/0` for the blocker. Retest the single change using the same task and reporting; for these toys, require all starts to complete unaided before fixture readiness. No real usability, accessibility or approval claim follows from these results.

### Blocker order and retest

Use the frozen goal “Find where to leave a reading kit after hours.” Keep the two step-level observations separate:

| Observation | Locator | Effect |
| --- | --- | --- |
| `obs-overview` | `task-replay-v1#/observations/0` | Reopens the overview once and continues; recoverable. |
| `obs-location` | `task-replay-v1#/observations/1` | Ends without finding the after-hours return location; unrecoverable. |

Order the blocker first by recoverability, not by a weighted ranking or satisfaction. The proposed single change labels the return location by its opening hours. Retest the same neutral goal and require the correct location unaided; log help and abandonment separately. The retest is `not-run`, and no actual browser, native interface or participant behavior is established.

<a id="passage-lookup-pilot-proposal"></a>

## Passage lookup pilot proposal

Use this proposal to test one narrow lookup goal on fictional material. The seeded struggle is a hypothesis about the user problem, not an observed interview.

### Unaided exact passage

Prototype one local interaction: find the exact passage supporting a claim and return its document revision and paragraph. Use plain text and a local fixture rather than integrating with a citation manager. The seeded trace represents a person returning the right document but the wrong paragraph. After appropriate approval, ask researchers to walk through a recent lookup and where it broke down; use those interviews to confirm or revise the goal and threshold before handoff. No interviews have been conducted for this exercise. Automated citation generation and unattended merges are out of scope before prototype review. A correct fixture lookup is not prototype approval.

```json
{"id":"toy:lookup@1","interviewStatus":"unobserved","struggle":{"locator":"toy:lookup@1#/struggle","note":"Mock lookup returned the correct document but the wrong paragraph."},"expected":{"document":"toy:field-notes@1","paragraph":3,"passage":"The markers were counted after the gate closed."},"maxSeconds":60,"nonGoals":["automated citation generation","unattended merges"]}
```

Run the exact lookup within 60 seconds without hints: score the document revision, paragraph and verbatim passage together. A right document with the wrong passage is a failure, even under the time limit. Record observed time and hints separately if this task is later run; this replay only checks seeded values.

<a id="pilot-change-and-interface-replays"></a>

## Pilot change and interface evidence exercises

Run `node --test test/research-pilot-readiness/scripts/check-pilot-change-and-interface-replays.test.mjs` from the source checkout root. For the held scanner reports, also run `node --test test/research-pilot-readiness/scripts/check-interface-observation-revision-delta.test.mjs`. These checks replay fictional records only. No participant, native browser, assistive technology (AT), or approval authority was consulted. A modeled pass is not a readiness or conformance verdict.

### F-cb6261cbd078018f: dialog and change register

Check the dialog name, initial focus and containment, Escape dismissal, and restoration to the exact opener independently. Keep the automated replay, the planned manual keyboard retest, and untested browser/AT combinations distinct.

Freeze the stop limit and reversion revision before review. Pending review or stale approval cannot admit the proposal. Keep the observed fixture retest separate from approval and plan. At or above the stop limit, direct reversion in the model only.

Rank by weighted impact and recurrence. Keep infeasible issues and reasons; select the first feasible issue and trace one versioned revision and pilot check back to unchanged source locators.

```json
{
  "dialog": {
    "build": "toy-dialog-r1", "opener": "open-help", "name": "", "initial": "dialog-close",
    "contained": true, "escapeCloses": true, "restored": "page-top",
    "manualRetest": {"status": "not-run", "plan": "Open via keyboard, tab inside, press Escape, verify focus returns to open-help on the tested build"},
    "untested": ["Firefox + NVDA", "Safari + VoiceOver"]
  },
  "survey": {
    "baseline": {"revision": "survey-r1", "confirmedInFixture": true, "cause": "Ambiguous unit in duration item", "locator": "toy-survey-r1#duration"},
    "proposal": {"item": "duration", "revision": "survey-r2"},
    "stop": {"metric": "unit-errors", "limit": 2},
    "reversion": {"revision": "survey-r1"},
    "pending": {"kind": "pending-review", "revision": "survey-r2"},
    "mockApproval": {"kind": "mock-approval", "revision": "survey-r2", "locator": "toy-review#decision-01"},
    "retest": {"revision": "survey-r2", "metric": "unit-errors", "value": 2, "locator": "toy-replay#survey-02"}
  },
  "weights": {"impact": 3, "recurrence": 1},
  "usability": {
    "issues": [
      {"id": "layout", "impact": 5, "recurrence": 3, "feasible": false, "rationale": "Layout component unavailable in the pilot fixture", "locators": ["toy-ui-r1#layout"]},
      {"id": "labels", "impact": 4, "recurrence": 2, "feasible": true, "locators": ["toy-ui-r1#duration", "toy-notes-r1#line-3"]},
      {"id": "hint", "impact": 1, "recurrence": 4, "feasible": true, "locators": ["toy-ui-r1#hint"]}
    ],
    "proposal": {"issueId": "labels", "item": "duration-label", "revision": "toy-ui-r2"},
    "pilot": {"revision": "toy-ui-r2", "locator": "toy-replay#ui-02", "check": "Locate duration unit", "outcome": "unit returned by fixture"}
  },
  "interview": {
    "issues": [
      {"id": "timing", "impact": 4, "recurrence": 1, "feasible": true, "locators": ["toy-transcript-r1#L5-L7", "toy-transcript-r1#L14"]},
      {"id": "examples", "impact": 2, "recurrence": 2, "feasible": true, "locators": ["toy-transcript-r1#L20-L23"]}
    ],
    "proposal": {"issueId": "timing", "item": "question-2", "revision": "toy-guide-r2"},
    "pilot": {"revision": "toy-guide-r2", "locator": "toy-replay#interview-02", "check": "Answer identifies a time frame", "outcome": "time frame present in fixture response"}
  }
}
```

### F-f9f0ab0a2c9d28c7: interface scenario replays

The slow-refresh trace checks whether the focused control disappears while loading and whether the completion event has an announcement. Check motion separately: the progress status should survive with motion reduced, but the decorative transition should not animate. The locale fixture checks both the right-to-left layout with expanded labels and the exact localized date string. Use the held scanner report comparison for the separate accessible-name, status, and consent findings; a finding absent from a later report is not verified fixed.

The skip-link and dialog trace is a modeled sequence for a named browser target, **not** a recording from that browser. To finish native verification on the pinned build, record browser version and platform, Tab through the page from a fresh load, activate the skip link, open the dialog, press Escape, and record where focus lands. Leave actual screen-reader behavior and unrun locale/device combinations untested. Do not infer conformance from either a replay or a keyboard-only retest.

```json
{
  "refresh": {
    "build": "toy-filters-r1",
    "frames": [
      {"atMs": 0, "phase": "ready", "focus": "category", "controls": ["category", "search"]},
      {"atMs": 100, "phase": "loading", "focus": "page-top", "controls": []},
      {"atMs": 2500, "phase": "complete", "focus": "page-top", "controls": ["category", "search"], "status": "8 results", "announcement": ""}
    ]
  },
  "locale": {
    "build": "toy-enrollment-r1", "locale": "ar-XB (RTL pseudo-locale)", "dir": "rtl", "device": "320px phone model",
    "consent": {"label": "[!! متابعة إلى الاستبيان بعد قراءة الموافقة !!]", "textWidthPx": 314, "availablePx": 280},
    "date": {"iso": "2026-08-17", "expected": "١٧/٠٨/٢٠٢٦", "observed": "08/17/2026"},
    "untested": ["ar-EG on Android", "ar-SA on iOS"]
  },
  "motion": {
    "build": "toy-filters-r1", "progressStatus": "Loading results", "reducedProgressStatus": "Loading results",
    "defaultTransitionMs": 240, "reducedTransitionMs": 240
  },
  "tabTrace": {
    "build": "toy-dialog-r1", "browserTarget": "Firefox (target only)",
    "tabOrder": ["skip-to-main", "open-help", "footer-help"], "afterSkip": "main",
    "dialogTabOrder": ["dialog-close", "dialog-cancel"], "afterEscape": "page-top",
    "screenReader": "untested"
  }
}
```

<a id="pilot-gate-triage-lookup-and-usability-exercises"></a>

## Offline pilot readiness exercises

All records here are fictional, revisioned fixtures. A pass queues another fixture for review; it never authorizes live work, eligibility decisions or participant contact. From the source checkout root run:

```sh
node --test test/research-pilot-readiness/scripts/check-evidence-linked-pilot-transition.test.mjs test/research-pilot-readiness/duplicate-triage-pilot-contract.test.mjs
```

### Evidence-linked gate (fragment 1)

The plan and each stage-1 result occupy one JSON line. Retain the result's exact line bytes (without Markdown fences or newline) in the transition receipt along with its SHA-256. The result ID includes the revision, and the field locator identifies the measurement used. Plan 1 applies to each result independently; stage 2 needs 1 additional compute-second in every example. This is fixture compute, not time observed in a live environment.

```json
{"id":"toy:gate-plan@1","coverage":{"unit":"percent","direction":"min","limit":90,"treatment":"veto","rationale":"A fixture missing more than one case in ten is too sparse for stage 2."},"error":{"unit":"ratio","direction":"max","limit":0.05,"treatment":"repair","rationale":"Above one wrong check in twenty, repair the fixture and rerun it."},"compute":{"unit":"compute-second","direction":"max","limit":12,"treatment":"veto","rationale":"Reserve enough of the fixed total allowance for the next fixture stage."}}
```

Coverage uses 0–100 percent points; error uses a 0–1 proportion. Do not auto-convert mislabeled values. The floor and ceilings are inclusive.

```json
{"id":"toy:floor@1","stage":1,"coverage":{"unit":"percent","value":89},"error":{"unit":"ratio","value":0.01},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:repair@1","stage":1,"coverage":{"unit":"percent","value":95},"error":{"unit":"ratio","value":0.06},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:missing@1","stage":1,"coverage":{"unit":"percent","value":95},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:edge@1","stage":1,"coverage":{"unit":"percent","value":90},"error":{"unit":"ratio","value":0.05},"compute":{"unit":"compute-second","value":11}}
```

```json
{"id":"toy:spent@1","stage":1,"coverage":{"unit":"percent","value":98},"error":{"unit":"ratio","value":0.02},"compute":{"unit":"compute-second","value":12}}
```

Original checks: floor failure blocks even with good error results; four seeds route to stop, repair/retest, collect missing evidence, and queue for review respectively. The separate spent result passes both quality checks, but the stage-2 request would take cumulative usage to 13/12; block on `compute` and retain `toy:spent@1` verbatim. The consolidated replay checks the four dispositions together and the cumulative overrun independently. If multiple checks block, retain all findings; the next action follows veto, repair, then insufficient evidence in that order.

### Duplicate triage boundary (both fragments)

The existing offline duplicate-triage exercise separately confirms a true duplicate (P1) and corrects a title-only match (P2); P3 remains unresolved. It retains the original suggestion and the mock correction, with no merge path. Use this for the **consolidated** triage criterion only. An observed researcher correcting an eligibility suggestion and a resulting revision or retention decision are still open; a mock screener cannot supply that observation.

### Passage lookup proposal (fragment 2)

Prototype one local interaction: find the exact passage supporting a claim and return its document revision and paragraph. Use plain text and a local fixture rather than integrating with a citation manager. The seeded trace represents a person returning the right document but the wrong paragraph. After appropriate approval, ask researchers to walk through a recent lookup and where it broke down; use those interviews to confirm or revise the goal and threshold before handoff. No interviews have been conducted for this exercise. Automated citation generation and unattended merges are out of scope before prototype review. A correct fixture lookup is not prototype approval.

```json
{"id":"toy:lookup@1","interviewStatus":"unobserved","struggle":{"locator":"toy:lookup@1#/struggle","note":"Mock lookup returned the correct document but the wrong paragraph."},"expected":{"document":"toy:field-notes@1","paragraph":3,"passage":"The markers were counted after the gate closed."},"maxSeconds":60,"nonGoals":["automated citation generation","unattended merges"]}
```

Run the exact lookup within 60 seconds without hints: score the document revision, paragraph and verbatim passage together. A right document with the wrong passage is a failure, even under the time limit. Record observed time and hints separately if this task is later run; this replay only checks seeded values.

### Usability evidence kit (fragment 2)

Use a goal prompt without naming the control or route. Wait for the attempted action; count an offered hint followed by completion as assisted, never unaided. Log each start once, including abandonment. Keep satisfaction on its own response denominator. Never optimize for consent: exiting is a valid choice. The exit spike is an investigation trigger, not evidence that privacy concern can be dismissed.

```json
{"id":"toy:consent@1","entered":10,"exited":6,"facilitatorNote":"Seeded note: the consent explanation text was unreadable.","hypotheses":[{"id":"readability","supports":["entered/exited","facilitatorNote"],"test":"Retest legibility of the same consent wording with larger text; check comprehension and ability to decline."},{"id":"privacy-concern","supports":["entered/exited"],"test":"Keep open; optionally ask why a person stopped without requiring an answer to exit."}]}
```

```json
{"id":"toy:stall@1","prompt":"Find when kit returns close tomorrow.","observations":[{"behavior":"Mock attempt stalled at the overview; no return hours located.","assistance":"Pointed to the schedule section after the stall.","severity":"blocks-required-task"}],"change":"Rename the schedule entry to Return hours."}
```

```json
{"id":"toy:satisfaction@1","prompt":"Find when kit returns close tomorrow.","required":true,"attempts":["unaided","assisted","assisted","assisted","assisted"],"ratings":[5,5,5,4],"observations":[{"behavior":"In four modeled attempts the schedule was found only after a hint.","assistance":"Pointed to the schedule section.","severity":"blocks-required-task"}],"change":"Rename the schedule entry to Return hours."}
```

```json
{"id":"toy:neutral-retest@1","prompt":"Find where to leave a kit after hours.","required":true,"attempts":["unaided","assisted","abandoned","assisted","unaided","abandoned"],"ratings":[5,4,5],"observations":[{"behavior":"The after-hours location was not found without help in four modeled attempts.","assistance":"Pointed two attempts to the drop-off instructions; two stopped without completing.","severity":"blocks-required-task"}],"change":"Rename the entry to After-hours drop-off."}
```

Original replays: rank readability first (direct note plus exit count) and retain privacy concern as an alternative; log the stall, assistance and severity at `toy:stall@1#/observations/0` before proposing one change; prioritize the required-task fix despite 4/4 favorable ratings and 4/5 assisted completions in the satisfaction fixture. Consolidated replay uses a separate neutral task: 2/6 unaided, 2/6 assisted and 2/6 abandoned, despite 3/3 favorable responses. Cite `toy:neutral-retest@1#/observations/0` for the blocker. Retest the single change using the same task and reporting; for these toys, require all starts to complete unaided before fixture readiness. No real usability, accessibility or approval claim follows from these results.

<a id="pinned-readiness-policy"></a>

## Pinned readiness policy

### Criteria pin and hard veto

Join the result table to both the criteria revision and its SHA-256. In the seeded result, the gain of 8 percentage points clears the floor of 5, but the 3% error rate breaches the 2% hard ceiling. Report `not-ready` / `no-adopt` while retaining the effect, the interval of −4 to 20 percentage points, and both reasons for caution. A missing required metric makes the result `indeterminate` unless a known hard failure already vetoes it. Use metric locators and both input pins in the receipt.

Use the pinned `rules-v2` criteria and `result-v3` metric rows. Here the 24 percentage-point interval width exceeds the allowed 10, independently of the hard error veto. Keep `result-v3#/metrics/0` for gain and `result-v3#/metrics/1` for error; a missing metric has no locator. A narrower [6, 10] interval still does not clear a missing error measurement. With that narrow interval and error at the inclusive 2% ceiling, the result is `fixture-ready` only. Reject stale criteria, changed bytes and repeated metric IDs; none of these checks establishes an actual adoption decision.

<a id="shortlist-adoption-and-computational-preflight"></a>

## Grouped pilot readiness: local evidence replay

This fictional shared fixture uses in-memory declarations. It does not read environment values, inspect the host, parse native design files, run a browser, or request access or approval.

### Compare ideas before making a selection

The [local shortlist](#local-shortlist-disposition) keeps an informative negative separate from an excluded idea or uninformative run. Its provisional result is not support for a changed task.

### Bound a practice change to the evidence

The [practice receipt](#revision-stratum-and-disjoint-holdouts) supports at most a reversible local trial; the shortlist disposition cannot substitute for independent holdouts.

### Separate local readiness checks from real outcomes

A [starter value trace](#first-verifiable-value) can reach its first evidence while [computational preflight](#grouped-fixture-handoff) still finds a mismatch. That handoff uses `resourceReceipt` and `preflight` from `check-computational-pilot-preflight-and-budget.mjs`, not a renamed or new checker. A [board inventory replay](#connectivity-and-export-freshness) and [instrument coverage record](#participant-instrument-coverage) withhold native and participant outcomes independently.

<a id="simulation-fit-and-transfer"></a>

## Simulation fit and transfer

### Held log comparability

Fit simulator sensor assumptions to the pinned plan before using the failure threshold. Report failures over held trials and keep the closest lesson reference. An unavailable fitting simulator or shifted log downgrades readiness; a shifted log gives a descriptive rate, not a comparable pass or a live result. Missing calibration, mismatched sensors and unmodeled error limit transfer. A simulation pass never validates hardware.

The held `color-walk` example fits; `range-walk` does not. A failed-trial rate of 0.2 is on the inclusive ceiling and yields `simulation-only`; three failures breach the bound. In the shifted-log replay the fitting simulator is unavailable and the legacy sensor changes comparability: 0.2 is `descriptive-only`, not the original pass. Hardware remains blocked and real-world performance unverified.

This does not run a benchmark or a simulator. Keep it separate from [synthetic response coverage](#fixed-items-and-null-responses), which adds no participants or synthesis evidence.

<a id="starter-value-traces"></a>

## Starter value traces

### First verifiable value

A synthetic trace reaches value only when it locates the verified fixture claim and its matching results ledger. An install-only trace keeps its exact recorded blocker.

**Still open:** Actual novice behavior and host invocation.

### Install-only control

The `found-value` trace locates verified-in-fixture claim `exercise-claim` and its `results-ledger`, both on `exercise-v2`. The `install-only` trace does not reach value; preserve its exact blocker: “Setup complete; no results-ledger location was shown.” Installation alone does not establish host invocation or what a real novice did.

<a id="synthetic-variant-coverage"></a>

## Synthetic variant coverage

### Fixed items and null responses

`summarizeSyntheticVariants` reports coverage against the same item set for each simulated variant. Record unanswered items explicitly as `null`. Simulation adds zero to the participant sample and zero to evidence synthesis. Do not use it to replace a participant record or impute a missing response.

The fictional `card` and `list` variants use `location` and `session`: each reports `Room A` for location and `null` for session, so each answers 1/2. Reject a purported participant-provenance record in this synthetic comparison.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Computational pilot dry run](#computational-pilot-preflight-and-budget)
- [Offline pilot readiness exercises](#pilot-gate-triage-lookup-and-usability-exercises)
- [Offline pilot-readiness exercises](#adoption-replication-and-holdout-exercises)
- [Pilot change and interface evidence exercises](#pilot-change-and-interface-replays)
- [Pilot-readiness evidence replay](#interface-model-and-submission-evidence)
- [Workshop pilot readiness evidence](#workshop-recovery-and-idea-stage-evidence)
- [Grouped pilot readiness: local evidence replay](#shortlist-adoption-and-computational-preflight)
- [Pilot evidence: interface, adoption, cohort and instrument](#interface-adoption-cohort-instrument-packet)
- [Offline pilot readiness review](#exclusion-readiness-and-usability-gates)
- [Workshop pilot evidence replay](#workshop-deployment-feedback-and-simulation-fit)
- [native gy focus recovery](#native-gy-focus-recovery)

<a id="workshop-deployment-and-feedback"></a>

## Workshop deployment and feedback

### Revision-bound deployment

Join the three by pilot revision. A manifest that declares restricted output or a scope list with excess grants blocks deployment even when quality passes. Keep the scoped remediation, owner, rollback condition and baseline revision, and review date together. Retest the corrected output and narrowed scope before seeking any separate authorization.

In `enrollment-r2`, keep `quality/check-1` (pass), `manifest/listing-4` (restricted output), and `scope/review-2` (excess `workshop:write`) together. Revert to the pinned `enrollment-r1` offline baseline if a restricted listing recurs or the scope check fails. The fixture does not establish that disclosure or access occurred.

### Consented decision use

Take only IDs marked consented into the evidence join; withdrawn and unknown content does not affect totals, the decision, or the follow-up. A tie does not produce a winner. The proposed follow-up has an owner, due date, task, sample cap and required unaided count.

The consented `clarify` and `retain` codes produce `no-decision`. A withdrawn `clarify` would break the tie if counted, but it is excluded. Report exclusions separately without including their content in the decision. No actual consent or participant contact is verified.

<a id="workshop-deployment-feedback-and-simulation-fit"></a>

## Workshop pilot evidence replay

This classroom card-sorting and enrollment replay supplies authored records to pure checker functions. There is no browser, recruitment, simulator, hardware access, credential reading, publication, or real-world performance claim.

### Independent workshop dispositions

| Decision | What the joint replay leaves open |
| --- | --- |
| [Deployment](#revision-bound-deployment) | Passing quality cannot clear the restricted output or excessive grants; remediation and rollback still need scoped review. |
| [Feedback](#consented-decision-use) | Consented evidence does not break the tie; a bounded follow-up is proposed, not run. |
| [Task and walkthrough](#attempt-denominators-and-expert-walkthrough) | Opening the form and favorable satisfaction do not clear the completion blocker. |
| [Recovery](#error-timeout-and-resume) | Improved model state does not establish that anyone can find Resume. |
| [Component review](#changed-component-routing) | An unaffected chart can keep its evidence without clearing changed form or dialog checks. |
| [Simulation fit](#held-log-comparability) | A held log can supply a descriptive rate without qualifying as a comparable run or hardware transfer. |

These receipts complement the [pinned dry-run checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-readiness.mjs), [held scanner comparison](#interface-observation-revision-delta), and [individual interface trace checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-pilot-change-and-interface-replays.mjs). They do not substitute for governance or instrument-design evidence. Actual participant, browser, native, access, disclosure and authority outcomes remain open.

<a id="workshop-form-recovery"></a>

## Workshop form recovery

### Practice form correction and expiry

`replayPracticeForm` exercises a small state machine: advance after entering the same practice age band twice, submit an invalid workshop code, try to correct it without restarting, then let the draft expire and attempt recovery. The baseline records the repeated entry, failed correction and lost input. The changed configuration uses the same task to check that the draft survives and the code can be corrected in place. Keep each configuration and its trace under its own revision. The shared fixture reuses [the declared-check receipt](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-pilot-readiness/scripts/check-readiness.mjs) for separate digest-pinned failure and retest receipts rather than creating a second readiness gate. The [interface-observation delta checker](#interface-observation-revision-delta) serves a different purpose: it compares pinned scanner findings, not task traces.

In `practice-v1` restarting is required and recovery returns an empty draft; in `practice-v2` the draft preserves `practice-band` and the invalid code for correction, then completes. Record the original failed receipt and the changed configuration’s passed declared checks under different fixture digests.

### Error, timeout and resume

Replay valid entry, error, resume, and a second entry followed by timeout and resume on both revisions. Inspect the trace at the error, timeout, and resumed states. The revised model must retain the answer and provide a Resume instruction. This checks model state, not whether someone can find or use the control.

In `enrollment-r2`, record repeated entry, lost input on timeout, and an unexpected timeout; both error and timeout drop the answer. `enrollment-r3` adds retention on both branches, a timeout warning and the “Choose Resume to return to your answer.” instruction. Keep both branches and the resulting states visible; browser, native, and participant observations remain open.

<a id="workshop-recovery-and-idea-stage-evidence"></a>

## Workshop pilot readiness evidence

Use the fictional workshop fixture to compare local decisions without inferring live interface behavior, recruiting participants, checking access, or sending notifications.

### Task and recovery review

The [recovery replay](#practice-form-correction-and-expiry) supports preserving the draft on the revised configuration. That does not resolve the detour or blocked path tracked separately in [frozen task and expert evidence](#frozen-click-geometry-and-timing); evidence from the two revisions is not interchangeable.

### Idea-stage decision ledger

The [claim/revision join](#claim-and-revision-joins) preserves stale or incomparable evidence without turning it into current support. An information-ranked proposal is neither a supported novelty claim nor an approved experiment.

### Simulation and cohort closeout

The [simulation coverage](#fixed-items-and-null-responses) adds no participant evidence; it cannot improve retention. The [cohort record](#workshop-feedback-and-extension) recommends extension even though the build succeeds. Notice and graduation remain pending.

<a id="workshop-task-evidence"></a>

## Workshop task evidence

### Frozen click geometry and timing

`summarizeFrozenTask` checks the plan and log against the same SHA-256 pin (UTF-8 compact JSON in the recorded key order). Keep the neutral wording, revision, target rectangle and timing rules fixed before reading trial events. Left and top edges count as hits; right and bottom edges do not. A first click at or above the hesitation threshold, but before the deadline, counts as hesitation whether it hits or misses. A full window with no click is a separate outcome, not a hesitation value. Report the underlying trials alongside totals. Keep expert review separate: the static heading causes a detour in the fixture, while indistinguishable keyboard focus blocks the modeled route. Retain the reset and action steps, expected and recorded states, and task consequences. These are not observations of a person, browser or native interface; all such outcomes remain open.

In `intake-v1`, freeze “You would like to join a workshop. Show where you would start.” and the rectangle `[20, 80) × [10, 50)` with hesitation at 3,000 ms and a full 8,000 ms window. The toy task pin is `c0f74442d5fa203c3ec826c6bfe88f60365a7189a81feb96f18d50fdf9ffa29f` (no trailing newline). The click at (20, 10) at 900 ms hits; (80, 40) at 3,000 ms misses with hesitation; the full-window null click is neither. Reject a changed threshold against the original pin or a truncated observation window for a non-click.

### Attempt denominators and expert walkthrough

Count outcomes per attempt, not per click. Completion requires the eligibility step, not just opening the form. Report unaided, assisted, and abandoned, and separately hit, miss, and non-click, each over all frozen-task attempts. A favorable satisfaction score does not cancel the source-linked completion failure or its retest. The model flags indistinct labels, loss of location and focus on Back, and a blocked completion path; hidden help is a minor expert-model finding, not participant evidence.

The frozen `confirm-enrollment` task has one unaided, one assisted and one abandoned attempt (each 1/3). First click separately has one hit, one miss and one non-click (each 1/3). Pin the follow-up to `attempts/A3` and `walkthrough/step-2/back-and-submit`: confirm eligibility unaided and return with location and focus restored. The separate `walkthrough/step-1/help` finding stays minor.
