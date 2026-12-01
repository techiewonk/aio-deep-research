---
name: research-preregistration
description: Freeze confirmatory choices and document amendments. Return a traceable artifact, not a completion claim without evidence.
---

# Freeze confirmatory choices and document amendments

## Required inputs

Protocol, hypotheses, analysis decisions, registry requirements and approval state. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Pin outcomes, comparisons, exclusions and planned analyses before access to outcomes where possible.
2. record what was already observed.
3. timestamp and justify amendments without overwriting the prior plan.

## Link rival hypotheses to planned tests

Before interpreting outcomes, pair each hypothesis, including material rivals, with a measurable outcome, comparison, controls, and an observation that would count against it. Keep indistinguishable predictions and unavailable controls open for scientific review rather than inflating confidence.

Pipe an authorized local UTF-8 JSON record into `node scripts/check-design-matrix.mjs` from this bundle. Use `kind: "preregistration-design-matrix"`, `schemaVersion: 1`, and `protocolSha256`. Supply nonempty `hypotheses` (`id`, `statement`), `outcomes` (`id`, `measure`), `controls` (`id`, `purpose`), and `contrasts` (`id`, `hypothesisId`, `outcomeId`, `controlIds`, `comparison`, `countsAgainst`). A passed check confirms the supplied cross-references only; independently check the plan's revision, timing, and test adequacy before approval. Keep amendments as new records; this helper does not compare versions or register anything.

## Check a two-revision chronology locally

Keep the original protocol and its digest frozen. Record the amendment as a new revision with its own digest, recording time, and reason. Record when anyone involved in the decisions first accessed relevant outcomes (including partial access), or explicitly use `"unknown"` if that time is not known. Do not substitute the file modification time, current time, or a date with no time of day.

Pipe an authorized local UTF-8 JSON decision record into `node scripts/check-chronology.mjs` from this bundle:

- Use `kind: "preregistration-chronology"`, `schemaVersion: 1`, and `frozenOriginalSha256` (the SHA-256 already pinned for the original).
- Supply `original` and `amendment`, each with `protocolSha256`, `recordedAt`, and a complete, nonempty `outcomes` list (`id`, `measure`). Also supply `amendment.reason`. Use lowercase hex digests; the original must match the frozen digest, and the amendment must have a distinct digest and a strictly later recording time.
- Supply `outcomeAccessAt` as a UTC timestamp or the literal string `"unknown"`. All timestamps accept `YYYY-MM-DDTHH:mm:ssZ` or `YYYY-MM-DDTHH:mm:ss.sssZ` only. Duplicate JSON keys and duplicate outcome IDs within a revision are rejected.

The receipt preserves the frozen digest and classifies added or modified outcomes by the amendment time and unchanged outcomes by the original time. A strictly pre-access outcome is only a confirmatory **candidate**. Added or modified outcomes at or after access are exploratory only; unknown chronology withholds confirmatory status, and removed outcomes are not candidates in the amended plan. Exit zero means the record was readable and classified, not that any outcome passed scientific review.

Retain the snapshots, amendment reason, and any independently reviewable access evidence beside the receipt. The input SHA-256 covers the submitted JSON bytes only. The checker does not verify the protocol bytes behind the declared digests, the completeness of the outcome lists, the provenance or truth of timestamps, or changes beyond declared outcome measures. It neither approves claims nor registers anything. Use the separate design-matrix check for declared test links.

## Handoff

Preregistration-ready record and amendment ledger. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

The timeline lets a reviewer distinguish prior decisions from later exploration; no registration without authorization. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
