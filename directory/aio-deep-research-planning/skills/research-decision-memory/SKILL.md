---
name: research-decision-memory
description: Preserve a scoped research decision or review a proposed workflow change against recorded evaluation evidence. Return a traceable handoff, not an approval or a global memory update.
---

# Remember a scoped research decision

## Required inputs

Explicitly recorded decision, evidence, actor, scope and date. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Distinguish a verified decision from an observation or recommendation.
2. Record the exact revision and ownership.
3. Supersede rather than erase earlier decisions; a recommendation does not supersede a decision.
4. Keep confidential records in the approved project workspace, not global memory.

## Review a recorded workflow change (R44)

Use the review route for the exact baseline/candidate pair. In addition to the prior decision, require a frozen rubric and fixture revision, the planned case/seed pairs, separately designated required held-out attempts and their pass criterion, and recorded paired scores. If a required input or attempt is missing, keep the prior decision and mark the review blocked; do not infer a pass or a regression from missing evidence.

1. Run the repository's `node scripts/compare-evaluations.mjs SCORED-TRIALS` on the local recorded trials. Preserve stdout as the comparison receipt and pin its SHA-256 alongside the scored trials and required plan. Check that the evaluation revisions match and that all declared attempts are covered. A zero exit or matching plan alone does not clear the required gate.
2. Match each required held-out case and seed to its score row in both arms. Record the exact failing pairs and both outcomes. A baseline-pass/candidate-fail required attempt blocks this candidate even when aggregate delivery improves, cost falls, or another seed of the same case passes.
3. Recommend **no promotion** for that candidate and cite the comparison receipt and original decision. Leave the prior decision intact and the finding open. Send any revision back to planning and testing as a new candidate; recheck all required attempts before reconsidering.

The [synthetic handoff](fixtures/r44/improvement-handoff.json) shows this outcome for `ledger-draft-v2-short-recap`. The [task receipt](fixtures/r44/task.json) pins the inputs and outputs and leaves the failing attempt open. From the repository root, `node --test test/research-decision-memory/improvement-handoff-replay.test.mjs` replays the local comparator and checks the task receipt. It does not run a model, authenticate evidence, grant approval, promote a change, or write to memory.

## Handoff

Versioned decision and supersession trail. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A later task can tell whether the decision still applies and who can change it. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
