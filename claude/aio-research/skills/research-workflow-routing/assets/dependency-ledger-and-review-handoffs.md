# Review a research workflow without running it

Use this route to inspect a dependency plan, replay supplied stage records, or prepare a research review handoff. All examples use fictional records. The checks neither dispatch work nor establish who performed a review, whether a conclusion is correct, or whether access is authorized.

From the checkout root, the shared acceptance fixture is:

```sh
node --test test/research-workflow-routing/dependency-ledger-and-review-handoffs.test.mjs
```

The imports are in [the local routing helper](../scripts/check-dependency-ledger-and-review-handoffs.mjs). No provider, external source, or subprocess is needed by the fixture.

## Plan the hard dependencies

Pass `reviewDependencyPlan(units)` records with an `id`, typed `outputType`, `inputs` (`from`, `type`, `kind`), estimated `durationMinutes`, and numeric `risk`. An optional `retry` policy must have a positive `maxAttempts`. Supply unit IDs and matching handoff types even for advisory edges. The existing typed dependency check rejects incompatible handoffs and uncapped retries. The delivery-graph analyzer computes the duration and path using only hard prerequisites; a hard cycle is reported separately and invalidates the plan. A compatible advisory edge is recorded but cannot block a unit, extend the hard critical path, or create a hard cycle.

The proposal contains at most two hard-ready units, highest risk first, with ties broken by ID. This is a static planning snapshot for pending units, not a scheduler. It excludes downstream units rather than assuming they can start alongside their prerequisites.

## Replay the dependency ledger

`replayRun(units, events)` takes the same typed topology with an initial `revision`, declared `author`, and `retry.maxAttempts` per stage. Each ordered event has a unique `id`, stage `unit`, `revision`, and `kind`:

- `checkpoint` and `provisional` stay in the history without granting clearance. A `pass` or `fail` counts as a final attempt; both must pin every direct hard prerequisite to its current receipt ID in `prerequisites`. A `pass` additionally needs a declared reviewer distinct from the stage author. This is a record-level check, not identity verification.
- `revise` starts a new, unused revision for its stage and resets that stage's attempt count. Stages without a new revision do not get more attempts merely because one of their prerequisites changed. Superseded events remain visible.
- A stale receipt and a blocked stage are different facts: a join can have a stale receipt and still be blocked by its upstream branch. `rows` retain current and recorded revision IDs, receipt IDs, prerequisite pins, and blockers. An affected stale stage with capacity can appear in `refresh`, but it is not eligible to record another final attempt until its blockers clear. The unaffected branch keeps its receipt. New upstream clearance does not make old downstream pins current again.

## Choose a review handoff

- `routeDesign({ dyads, waves })` routes a repeated dyad member to dependence-aware design. Distinct supplied employment definitions route to harmonization review. Neither signal permits naive pooling; no detected signal means pooling was not assessed, not cleared.
- `recommendRoute({ goal, intents, notes })` takes explicit intent labels, not a natural-language classifier. Use `eligibility-screening` for applying eligibility criteria and `literature-synthesis` for combining evidence. Mixed intent returns one question without choosing a route. Unless `notes.permission` is declared `allowed`, the notes are not forwarded to the existing exact-revision handoff check. This declaration does not grant or verify access.
- `reviewSynthesis({ screening, records, synthesisReceipt })` starts with the existing criterion-linked screening replay. Supply two distinct judgments per report pinned to its source and protocol revisions. For a disagreement, supply a third declared reviewer and an adjudication pinned to the exact pair. Included records need a cohort label and an appraisal pinned to the exact source revision and decision hash. Reports sharing a cohort label are withheld from pooling together; different labels alone do not establish independence. Keep both judgments and the resolution in the handoff. A changed adjudication changes the decision pin and reopens prior synthesis even after appraisal is updated. No quantitative pooling is performed.
