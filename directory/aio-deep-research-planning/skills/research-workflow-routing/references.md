# research-workflow-routing references

Worked examples and method guides for the research-workflow-routing skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="dependency-ledger-and-review-handoffs"></a>

## Review a research workflow without running it

Use this route to inspect a dependency plan, replay supplied stage records, or prepare a research review handoff. All examples use fictional records. The checks neither dispatch work nor establish who performed a review, whether a conclusion is correct, or whether access is authorized.

From the checkout root, the shared acceptance fixture is:

```sh
node --test test/research-workflow-routing/dependency-ledger-and-review-handoffs.test.mjs
```

The imports are in [the local routing helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-workflow-routing/scripts/check-dependency-ledger-and-review-handoffs.mjs). No provider, external source, or subprocess is needed by the fixture.

### Plan the hard dependencies

Pass `reviewDependencyPlan(units)` records with an `id`, typed `outputType`, `inputs` (`from`, `type`, `kind`), estimated `durationMinutes`, and numeric `risk`. An optional `retry` policy must have a positive `maxAttempts`. Supply unit IDs and matching handoff types even for advisory edges. The existing typed dependency check rejects incompatible handoffs and uncapped retries. The delivery-graph analyzer computes the duration and path using only hard prerequisites; a hard cycle is reported separately and invalidates the plan. A compatible advisory edge is recorded but cannot block a unit, extend the hard critical path, or create a hard cycle.

The proposal contains at most two hard-ready units, highest risk first, with ties broken by ID. This is a static planning snapshot for pending units, not a scheduler. It excludes downstream units rather than assuming they can start alongside their prerequisites.

### Replay the dependency ledger

`replayRun(units, events)` takes the same typed topology with an initial `revision`, declared `author`, and `retry.maxAttempts` per stage. Each ordered event has a unique `id`, stage `unit`, `revision`, and `kind`:

- `checkpoint` and `provisional` stay in the history without granting clearance. A `pass` or `fail` counts as a final attempt; both must pin every direct hard prerequisite to its current receipt ID in `prerequisites`. A `pass` additionally needs a declared reviewer distinct from the stage author. This is a record-level check, not identity verification.
- `revise` starts a new, unused revision for its stage and resets that stage's attempt count. Stages without a new revision do not get more attempts merely because one of their prerequisites changed. Superseded events remain visible.
- A stale receipt and a blocked stage are different facts: a join can have a stale receipt and still be blocked by its upstream branch. `rows` retain current and recorded revision IDs, receipt IDs, prerequisite pins, and blockers. An affected stale stage with capacity can appear in `refresh`, but it is not eligible to record another final attempt until its blockers clear. The unaffected branch keeps its receipt. New upstream clearance does not make old downstream pins current again.

### Choose a review handoff

- `routeDesign({ dyads, waves })` routes a repeated dyad member to dependence-aware design. Distinct supplied employment definitions route to harmonization review. Neither signal permits naive pooling; no detected signal means pooling was not assessed, not cleared.
- `recommendRoute({ goal, intents, notes })` takes explicit intent labels, not a natural-language classifier. Use `eligibility-screening` for applying eligibility criteria and `literature-synthesis` for combining evidence. Mixed intent returns one question without choosing a route. Unless `notes.permission` is declared `allowed`, the notes are not forwarded to the existing exact-revision handoff check. This declaration does not grant or verify access.
- `reviewSynthesis({ screening, records, synthesisReceipt })` starts with the existing criterion-linked screening replay. Supply two distinct judgments per report pinned to its source and protocol revisions. For a disagreement, supply a third declared reviewer and an adjudication pinned to the exact pair. Included records need a cohort label and an appraisal pinned to the exact source revision and decision hash. Reports sharing a cohort label are withheld from pooling together; different labels alone do not establish independence. Keep both judgments and the resolution in the handoff. A changed adjudication changes the decision pin and reopens prior synthesis even after appraisal is updated. No quantitative pooling is performed.

<a id="iteration-loop-gates"></a>

## Run an iterative experiment loop with budgets, stopping rules, and a promotion gate

Fast experiment loops (change, run, compare, repeat) find improvements quickly, and they also overfit to the evaluation set, chase noise, and run until the budget is gone. Set the loop's rules before the first iteration and record each iteration so the loop can be audited.

### Two loops

| Loop | Runs | Decides |
|---|---|---|
| Inner loop | One change at a time against a fixed development evaluation | Keep or discard the change |
| Outer loop | After a batch of inner iterations, or when the inner loop stalls | Whether the direction is working, what to try next, and whether to stop |

The outer loop is where a person (or a reviewing role) reads the iteration log, looks for patterns, and redirects. Do not let the inner loop change its own target, data split, or metric.

### Set before the first iteration

| Rule | Example |
|---|---|
| Target metric and direction | Validation macro-F1, higher is better |
| Development evaluation | Frozen validation split at a recorded revision; the test split is not used in the loop |
| Noise floor | Spread of the metric across 5 seeds of the unchanged baseline, for example ±0.6 points |
| Keep rule | Keep a change only if it improves the mean by more than the noise floor across the same seeds |
| Budget | At most 40 inner iterations or 30 GPU-hours, whichever comes first |
| Stall rule | Stop the inner loop after 8 consecutive discarded changes and run the outer loop |
| Stop rule | Stop when the target is met, the budget is spent, or two outer reviews find no promising direction |
| Promotion gate | See below |

### Record every iteration

For each iteration: an ID, the parent iteration, the single change made, the code and configuration revision, seeds, the metric values, the decision (keep or discard), and the reason. Use `research-run-comparison` to compare runs at the same step, and `research-checkpoint-resume` to restart from the last kept iteration. Discarded iterations stay in the log; they are part of the evidence.

### Promotion gate

A result leaves the loop and becomes a reported result only when all of these hold:

1. It clears the keep rule against the original baseline, not only against its parent.
2. It is rerun from a clean checkout at its recorded revision and reproduces within the noise floor (`research-result-reproduction`).
3. It is evaluated once on the held-out test split, which the loop never used. If the test result falls short of the development result by more than the noise floor, record the gap and treat the development gains as partly overfit.
4. The number of iterations tried is reported with the result, so readers can judge how much search produced it.
5. Any change to the target, split, or metric during the loop is recorded as a protocol deviation.

### Handoff

Return the loop rules, the full iteration log, the promoted result with its gate evidence, and the reason the loop stopped. Results that did not pass the gate remain exploratory.

<a id="local-routing-and-manuscript-readiness"></a>

## Local research routing and readiness

Use the routing skill to propose a next action, not to advance the workspace. These in-memory checks work on fictional records and report what the supplied evidence supports. They neither run the proposed action nor authenticate a receipt.

From the checkout root, replay the integrated fixture with:

```sh
node --test test/research-workflow-routing/manuscript-integrity-and-local-readiness.test.mjs
```

### Discover a phase and review readiness

Reuse `manuscriptStage` from the existing local routing helper to identify supported localized headings by line number. An empty results heading still suggests a possible phase, but it is not evidence that results exist. Compare each review pin to the current manuscript bytes, then ask for confirmation of the intended stage and review revision. Do not update a stage or edit the manuscript.

Use `localReadiness` from `../scripts/check-local-routing-and-manuscript-readiness.mjs` to review supplied units in declared order. Each unit has an ID, a declared state, and predecessor IDs (`after`). A declared completion is current only if it pins the current bytes and binds the latest passing review for those bytes, and every predecessor has a current completion. Supply reviews oldest first. Keep all recorded blocker reasons and the completion and review locators. A unit can be active without being verified, and a successor waits on a stale predecessor even when an independent unit can proceed. The first eligible ID is a suggestion only. Keep recorded decisions, checkpoint freshness and unsaved observations separate. Configured providers stay unknown in this local view; historic success does not show reachability. This check does not estimate host context or token usage.

### Bind manuscript integrity to one paper

Use `manuscriptIntegrity` with a stable `paperId`, current artifact bytes by role, and receipts in chronological order. A similar title or identical input bytes cannot make another paper's figure receipt admissible. Keep accepted-paper receipt history even when a receipt goes stale; report rejected locators separately. Each check requires the exact role set and byte digests, including roles inherited from its prerequisites. The latest matching-paper receipt for a check controls its disposition; do not fall back to older passes. Missing, stale, nonpassing and dependency-blocked records remain distinct.

The initial review hold requires passing bibliography and data checks. The final hold independently requires final-candidate citation and data checks, the build record and the final review. A pre-review pass cannot fill a final condition. Replacing a bibliography or data input reopens the final checks. A changed source table reopens its dependent claims, build and final review but not the independent section's claim check. Use result locators to request fresh records; do not compile, submit, publish, or claim that recorded checks represent a native build.

### Report bounded branch coverage

Use `branchCoverage` for one modeled planning wave. It reuses the typed dependency planner and its two distinct views: proposed slots under a caller-supplied cap, and the supplied outcomes with their dependency states. Recorded and timed-out attempts must belong to the wave. An unavailable branch consumes no slot and supplies no evidence. Report timeouts separately, keep their dependents blocked, and supply only completed pins to the synthesis handoff. Questions that require missing, unavailable, stale or timed-out evidence stay pending. The output is a local coverage record, not a worker scheduler or a claim about actual throughput.

### Recommend a skill without invoking it

Use `recommendRoute` with a goal, confirmed target and evidence pins (`locator`, `sha256`). A small cue catalog distinguishes figure audit, eligibility screening, evidence synthesis, instrument design, qualitative analysis, revision verification, and claim audit. For a revised table, put revision verification first and keep claim audit visible with its additional claim-revision requirement. Explain each candidate's missing exact pins. Ask one question on mixed or underspecified research intent; return no fit for unrelated goals and missing context when the target is unconfirmed. Do not invoke a skill.

For interview planning, recommend instrument design using the study-brief pin. For qualitative findings, block notes unless the supplied permission record names the same target and notes digest. If allowed in the model, hand off only findings linked to that revision and preserve a negative case or name it as pending. This is not proof of consent and does not authorize collecting, soliciting, or transferring any notes.

<a id="provisional-routing-and-stewardship-handoffs"></a>

## Provisional routing and stewardship handoffs

Use this companion when route intent, current receipts, or independent work are unclear. The phase routing guide still owns phase definitions. For one next unit from the versioned worklist format, keep using `select-ready-unit.mjs`; the typed dependency plan below is a distinct planning input, not a replacement worklist.

- **Route and transition.** Record the goal and exact prior artifact locator and digest. Ask one question at a time: clarify mixed intent first, then unknown verification. Until answered, return the evidence and question without selecting a phase. A current pin permits a resume proposal, while known unverified input returns to its check. Enter screening only for that route; a missing second supplied judgment stays pending and any triage stays advisory. Two reviewer labels do not establish blindness, independence or editorial authority.
- **Review and revision.** Supply a separate receipt per gate with its complete set of exact input pins. Include the relevant manuscript, cited artifacts and criteria where they affect the check; use explicit scoped artifacts for checks that can be independently retained. Compare pins to current bytes and reopen missing or changed dependencies rather than treating history as clearance. Keep both dissenting findings and recheck the revised bytes. When a revision cap is reached, return unresolved dissent; do not quietly increase the budget. Neither a digest nor a supplied review proves semantic quality.
- **Capacity and dependencies.** Allocate protected blocks in priority order within the stated free hours and explain carryover. In the separate resource schedule, each named resource has capacity one; the schedule is a deterministic estimate, not an optimality claim. Join on all prerequisites and show resource waits. The typed plan validates each producer/consumer edge, finite retries, cycles and the branch cap; diagnosable independent work may be listed on invalid plans, but no proposal is released. A timeout is a supplied label, not a measured deadline. Its missing output blocks dependents; only matching output bytes and dependency pins enter synthesis. Phase progression needs separate current correctness and independent-rerun receipts, not a reuse of the same receipt kind.
- **Progress and readiness.** Apply the predeclared stall threshold to the supplied observation sequence: a tool failure is not a valid null and is excluded from the stall count. Repeated failed premises can support a pivot proposal at the threshold. The result remains awaiting the owner's actual review, not an owner decision. Report stale, blocked, awaiting-owner, independently eligible and unknown items separately and keep historical receipts visible. Connector configuration and access records say nothing about current reachability. Localized manuscript headings provide candidate stages and line locators only; compare each review with current manuscript bytes and request confirmation even when a review pin matches.

The companion module is an in-memory reference implementation for supplied records. It has no dispatch, file mutation, permission grant, external probes, or way to authenticate reviewers, authorization or scientific evidence. Its acceptance fixture uses fictional records and does not establish that any live work or reviewer action occurred.

From the checkout root: `node --test test/research-workflow-routing/scripts/check-provisional-routing-and-stewardship-handoffs.test.mjs`.

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Provisional routing and stewardship handoffs](#provisional-routing-and-stewardship-handoffs)
- [Local research routing and readiness](#local-routing-and-manuscript-readiness)
- [Review a research workflow without running it](#dependency-ledger-and-review-handoffs)
