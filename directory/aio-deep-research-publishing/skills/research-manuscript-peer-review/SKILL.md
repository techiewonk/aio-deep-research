---
name: research-manuscript-peer-review
description: Conduct a structured internal manuscript review. Return a traceable artifact, not a completion claim without evidence.
---

# Conduct a structured internal manuscript review

## Required inputs

Exact draft, target criteria, analysis evidence, and review scope. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Review contribution, methods, reporting and evidence as distinct passes.
2. record dissent.
3. classify material findings.
4. request precise closure conditions.
5. do not rewrite evidence during review.

For a scoped recorded-value review, bind each finding to the affected draft passage, results row, and exact checker receipt. Capture the author's disposition separately from the review. The repository fixture `node --test test/research-revision-verification/manuscript-review-closure.test.mjs` demonstrates a denominator discrepancy and a usable closure criterion. It does not judge the manuscript's scientific contribution or authenticate the participants.

- [Check review applicability and critical findings](references.md#applicability-and-critical-review-gate): exclude genuinely inapplicable criteria without letting a high score override an open critical issue.
- [Replay objections ground by ground](references.md#per-ground-objection-replay): a response to one objection does not answer a different one.
- [Run a multi-role review panel](references.md#multi-role-review-panel): keep editor, methodology, domain, perspective, and adversarial roles independent until synthesis, and keep their disagreements.
- [Write a referee report on someone else's paper](references.md#referee-report): run numerical consistency checks and structure the report for editors and authors.

## Handoff

Prioritized findings and versioned author decisions. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Each material concern cites an affected passage or artifact and an observable closure check. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
