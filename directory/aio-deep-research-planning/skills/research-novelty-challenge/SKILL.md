---
name: research-novelty-challenge
description: Challenge a draft novelty or research-gap claim by comparing it against the closest admissible work. Keep unresolved claims open and record any decision to narrow or rescope.
---

# Challenge a claim of novelty

## Required inputs

The exact draft claim and revision, the closest admissible work available locally, and the passages that support the comparison. If evidence is missing, record which comparison is blocked and keep the claim provisional. This skill does not retrieve provider data.

## Method

1. Write down what would defeat the claim. Compare the strongest local candidate against the claim on objective, method, and evaluation. Record the basis for each judgment; note differences in data, population, or setting and why they matter. Similar wording alone is not a match.
2. If a comparison matches all three axes of the broad claim, preserve it as a counterexample. Keep the original claim open at its exact revision. Do not treat a proposed change as an applied revision or a completed novelty check.
3. Record a `narrow` or `rescope` disposition only when there is a decision. Name the counterexample and its revision, identify the original claim revision, and state the proposed scope and rationale. Send the proposal back to the stage that owns the draft; review any revised claim separately.

## Local example and acceptance check

[The synthetic label study](assets/synthetic-labels.json) records one comparison and a decision to rescope. To exercise the handoff locally from the skill directory, run:

```sh
node scripts/check-novelty-handoff.mjs < assets/synthetic-labels.json
```

The stdin checker accepts a single version-1 worklist (up to 32 KiB) with one claim excerpt, one identified counterexample excerpt, three declared matches with their bases, and either an explicit `null` disposition or a recorded decision. The revision digests bind the exact decoded excerpt strings encoded as UTF-8; they are not full-document digests. For other comparisons, retain evidence locators and unresolved checks in the review record rather than forcing a match into this format.

A valid receipt preserves the comparison, reports the broad claim as `open`, and echoes any recorded disposition without endorsing it. Exit 0 means the handoff is consistent, not that the challenge is resolved. The checker does not assess overlap, determine novelty, or verify whether the new scope is defensible.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
