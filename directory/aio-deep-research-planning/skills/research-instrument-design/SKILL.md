---
name: research-instrument-design
description: Design and check a versioned research instrument. Return a traceable artifact, not a completion claim without evidence.
---

# Design and check a versioned research instrument

## Required inputs

Constructs, intended users, data requirements and scoring purpose. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Map items to constructs.
2. Define units, prompts and scoring, including how to distinguish skipped items from missing answers to applicable items.
3. Audit ambiguity, skip logic or benchmark invariants. Test distinct paths against the planned score before proposing a pilot.
4. Pilot only with authorized cases.

Use the [held factor mismatch proof](references.md#held-factor-mismatch-proof) to verify reverse scoring and distinguish internal consistency from held-out dimensionality. A high reliability estimate does not clear a failed single-score interpretation.

## Local synthetic measurement check

From this skill directory, run the bundled check in a shell that supports input redirection (for example, Bash or cmd.exe):

```sh
node scripts/check-measurement.mjs < fixtures/synthetic-two-path.json
```

The version 1 fixture uses fictional shape cards, with no participant data. It includes a versioned instrument with an item-to-construct map, a planned score, and one case on each path. Items marked `all` apply on both paths; `extended` items apply only on that path. Answers must cover exactly the applicable items. Under `correct-over-applicable`, count correct answers in the numerator and all applicable items in the denominator. Compare the two counts separately: a wrong answer still belongs in the denominator; a skipped item does not. The fixture computes `1/2` for `base` and `2/3` for `extended`.

For the negative check, change only the base `recordedScore.denominator` from `2` to `3`. The checker exits `1`, reports the recorded and computed counts, and withholds the handoff. Restore the denominator to `2` and retest. Retain any failed receipt separately from the correction. Invalid input, including duplicate JSON decision keys, exits `1` without a receipt. The checker accepts at most 64 KiB and 32 items; it is not a general survey or routing engine.

A passing receipt records the exact fixture byte digest, the instrument ID and revision, and the planned score ID and rule for R21 review. Give the reviewer both the receipt and the matching fixture. R21 must still define pilot criteria and review applicable approvals; the check is only about synthetic routing and score arithmetic, not psychometric validity or pilot readiness.

## Handoff

Versioned instrument, scoring specification and fixture. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Each scored item has a purpose and can be tested; changes name affected analyses. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
