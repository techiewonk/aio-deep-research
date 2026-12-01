---
name: research-venue-selection
description: Compare publication venues and reporting requirements. Return a traceable artifact, not a completion claim without evidence.
---

# Compare publication venues and reporting requirements

## Required inputs

Manuscript scope, audience, constraints and current venue policies. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Compare fit, article type, reporting, access, cost and disclosure rules.
2. date policy checks.
3. flag unknowns.
4. separate fit from permission to submit.

## Handoff

Produce a versioned venue comparison and requirements brief. Record the audience and article type, why the selected venue fits, the policy snapshot's revision, check date and SHA-256 digest, and the applicable reporting and disclosure rules. Identify assumptions and unresolved requirements; do not treat an unknown as a pass.

For the handoff to [submission packaging](../research-submission-packaging/SKILL.md), derive the current checklist from the independently selected venue, article type and policy snapshot, not from a retained checklist or receipt. Record the selected venue, article type, exact policy and brief digests, and each applicable rule's ID, wording and expected evidence. Freeze those checklist bytes and use their digest, the exact candidate manifest digest, and the required check IDs from the current checklist in the submission review worklist. Use the checker with the manifest and checklist paths to compare the supplied files against those expected digests. Do not compute the expected checklist digest from a retained file just to make it match.

A venue or policy revision change invalidates the old checklist and any receipts bound to its digest, even when rule IDs did not change. Reevaluate affected venue-specific rules. Unchanged observations can be reused only after confirming they still apply to the exact candidate and current rule; do not relabel stale receipts as current. A current receipt is a declaration, not verification of evidence or permission to submit. Keep release settings unchanged and route any submission decision separately to the owner.

From the repository root, run `node --test test/research-submission-packaging/scripts/check-submission-receipts.test.mjs` for an offline example. It uses two fictional policy snapshots, a changed disclosure rule, a venue switch, and a text-only candidate. From the repository root, run `node --test test/research-submission-packaging/scripts/check-submission-receipts.test.mjs` for an offline example. It uses two fictional policy snapshots, a changed disclosure rule, a venue switch, and a text-only candidate. The submission receipt checker verifies byte bindings and declared review outcomes, not policy currency, evidence validity, or owner approval.

## Acceptance check

The selected venue has a concrete rationale. The supplied checklist and declared reviews must match the current venue, policy, brief and candidate through the bindings above; missing, failed or stale reviews keep the handoff open. Return to the stage that owns the stale or unsupported record. A matching handoff does not authorize release or submission.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
