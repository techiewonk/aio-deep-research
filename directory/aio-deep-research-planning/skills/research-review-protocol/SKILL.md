---
name: research-review-protocol
description: Specify a review protocol before screening. Return a traceable artifact, not a completion claim without evidence.
---

# Specify a review protocol before screening

## Required inputs

Review question, candidate review types, databases, resources and decision owner. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Choose and justify review type.
2. define eligibility, search, extraction and synthesis before inspecting outcomes.
3. pilot ambiguous criteria.
4. date amendments.

## Handoff

Versioned review protocol and amendment rules. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

### Carry an amendment into screening

Preserve the frozen protocol and its original judgments. Record the date, old and new eligibility wording, reason, decision owner and disposition, and which screening records or other downstream work must be revisited. Bind the new worklist to the SHA-256 of the amended protocol's exact bytes. Keep the source revision and screening stage unchanged when only the protocol changes. Obtain new judgments under the amended protocol; do not relabel old judgments with the new digest. Keep affected records pending until both judgments are current and any disagreement is adjudicated.

From the repository root, run the offline synthetic exercise (Node.js, no other dependencies):

```sh
node --test test/research-study-screening/scripts/review-pairs.test.mjs
```

The fixture includes known inclusion and exclusion cases and a boundary abstract about archived kiosk logs. The existing screening-pair checker routes the original disagreement to adjudication. After the eligibility clarification, the old pair and a pair with only one renewed judgment both yield `pending` (`review-context-stale`). Two fresh judgments yield `include` at title/abstract screening, not final study inclusion.

The fixture's dated amendment and reviewer IDs are declarations. The test verifies revision binding and checker behavior for this case, not approval, identity, reviewer independence, the completeness of the affected-record list, or scientific validity.

## Acceptance check

Two reviewers can apply eligibility to the same cases; disagreement has an adjudication path. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
