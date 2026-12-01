---
name: research-proposal-and-funding
description: Prepare a research proposal and funding rationale. Return a traceable artifact, not a completion claim without evidence.
---

# Prepare a research proposal and funding rationale

## Required inputs

Call or program requirements, study design, resources and milestones. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Pin the call revision and cite the clause and wording of each mandatory requirement. Map aims to eligibility and deliverables.
2. Tie each required milestone to the proposal section, deliverable, due date and budget line. Reconcile amounts against the proposal budget, not just the crosswalk.
3. Record assumptions, contingencies and blockers. For each blocker, identify the exact call requirement and proposal revision, what was observed and what must change. Keep it open until the revised proposal and crosswalk agree with the current call.
4. Label the proposal as a draft. Do not contact funders, handle money or submit anything in this handoff.

Use the [amended application preflight](references.md#amended-application-preflight) to identify changed page caps and declarations without carrying forward an outdated review or submitting the draft.

## Fictional handoff exercise

The paper wayfinding call requires a draft map and a readability review. [Proposal v1](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-proposal-and-funding/assets/missing-budget.jsonl) includes both milestones but has no budget line for the review. The checker reports `missing-budget-line` for `r-review` (clause `2.2`) against proposal `paper-map-proposal` v1. [Proposal and crosswalk v2](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-proposal-and-funding/assets/reconciled-budget.jsonl) clear it by allocating six fictional exercise units to the review and linking that exact milestone, line and amount. Updating the crosswalk alone is not enough.

With Node.js 22+, run the [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-proposal-and-funding/scripts/check-proposal-handoff.mjs) from this skill directory in a POSIX shell (or use `cmd /c` with the same command and redirection on Windows):

```sh
node scripts/check-proposal-handoff.mjs < assets/missing-budget.jsonl
node scripts/check-proposal-handoff.mjs < assets/reconciled-budget.jsonl
```

The worklist is three single-line UTF-8 JSON objects, in order: call, proposal, crosswalk (32 KiB total; no BOM). The version-1 fixtures show all fields. The crosswalk pins SHA-256 of the exact call and proposal lines, excluding line endings. Every listed requirement is mandatory and requires one distinct milestone and one budget line with positive whole exercise units; a missing budget link uses `null` for the line ID and units. Duplicate keys or row identities are invalid.

Exit `0` reports `consistent`; exit `1` reports `blocked` with findings; exit `2` rejects invalid input without a review. Keep the original finding alongside the new review. The checker only reconciles the supplied fictional snapshots: it does not authenticate them, judge cost estimates or call eligibility, approve a budget, or authorize submission.

## Handoff

Versioned proposal with budget and requirement crosswalk. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Each requirement maps to a specific artifact or open gap; sources, claims and costs agree. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
