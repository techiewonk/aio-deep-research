---
name: research-study-appraisal
description: Appraise the methods and limitations of a study. Return a traceable artifact, not a completion claim without evidence.
---

# Appraise the methods and limitations of a study

## Required inputs

Study design, full text or permitted extracts, and appropriate appraisal rubric. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Select design-specific criteria.
2. cite evidence for each judgment.
3. distinguish unclear reporting from observed bias.
4. keep independent judgments and disagreement visible.

## Handoff

Appraisal record with locators, outcomes and limitations. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Check the local excerpt handoff (R09 → R10)

For one permitted local UTF-8 text revision, generate the available excerpts with `research-evidence-extraction`'s `excerpt.mjs`. Keep its JSON output unchanged. A reviewer checks each proposed locator against the source and records a judgment separately; an extraction label alone does not verify a Methods or Results location. If the relevant source text is unavailable, record the gap instead of substituting a different passage.

Run `node scripts/check-appraisal-handoff.mjs SOURCE REVIEW [EXCERPT ...]`. `SOURCE` is the exact text file used for extraction. `REVIEW` is a UTF-8 JSON object with these fields:

- `kind: "study-appraisal-review"`, `schemaVersion: 1`, `sourceId`, and `sourceSha256` (lowercase SHA-256 of the exact text bytes, not the original PDF digest).
- `reviewer` and `rubric` (nonempty reviewer ID and rubric revision label).
- `judgments`: 1–128 rows, each with a unique `id`, a `kind` (`methods` or `result`), a `locator`, an `excerptSha256` (lowercase SHA-256 of the exact extraction JSON bytes, or `null` if unavailable), a `locatorReview` (`verified` or `unresolved`), a `judgment`, and a short `note` explaining the decision or gap. Methods judgments are `adequate`, `concern`, or `uncertain`; result judgments are `supported`, `unsupported`, or `uncertain`. Use `verified` only after checking that the passage is at the stated locator. A result judgment concerns the reviewer’s extraction, not whether a broader claim is valid.

The checker rechecks each supplied extraction against the same source ID, digest and Unicode code point span. It rejects malformed inputs (including duplicate JSON keys) and extracts that do not match the source; it does not infer locations from prose. A missing exact excerpt, mismatched locator, unverified locator or uncertain judgment leaves that row `unresolved`, with its requested judgment and reason retained. An unresolved Methods row does not block a separately verified, reviewer-supported Results row.

The `study-appraisal-handoff` output records the exact `reviewSha256`, source digest, per-row outcomes and `resultEvidence` for R10. Only rows with verified locators, exact excerpts and an explicit `supported` reviewer judgment enter `resultEvidence`; carry the unresolved judgments alongside them. This checks local record integrity and reviewer decisions, not reviewer identity, original document pagination, rubric quality, study validity, or eligibility for pooling. No network retrieval is performed. Files must be regular files: up to 2 MiB for source text, 128 KiB for review JSON, and 64 KiB each for up to 32 excerpts.

## Acceptance check

Each material judgment has evidence or stays unresolved; quality is not reduced to an unexplained score. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
