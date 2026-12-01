---
name: research-topic-exploration
description: Explore candidate research topics and prepare a source-linked shortlist for feasibility review. Use when comparing possible directions or recording apparent gaps without a current evidence check.
---

# Explore candidate research topics

## Required inputs

Discipline, problem context, permitted sources and practical limits. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Sketch distinct candidate questions. Explain how the scope, unit, or evidence differs and describe a plausible contribution for each, without claiming it has been made.
2. Link each question to the closest permitted local sources by stable ID, exact revision and locator. Note access and evidence still needed. A source can inform a question without supporting a gap claim.
3. Keep any gap assertion provisional at this stage, even if it arrived as a settled claim. State the specific missing check (for example, a current search and inspection of the closest matches or counterexamples). Do not infer novelty from the absence of a result in the supplied sources.

## Check a local shortlist

Use [the synthetic two-option draft](assets/synthetic-shortlist.json) as a format example. It embeds permitted local text snapshots (`sourceId`, SHA-256 of the exact decoded UTF-8 text, and `text`). Each `sourceLinks` entry names the snapshot ID, exact digest and a `line:N` locator (one-based; CRLF, LF and CR are line breaks). Keep independently recorded source pins and preserve text as supplied; hashing cannot establish how a snapshot was obtained. Use `gap: null` if there is no assertion.

From this bundle with Node.js 22 or newer (use `cmd /c` for the redirection on Windows):

```sh
node scripts/check-shortlist.mjs < assets/synthetic-shortlist.json
```

The checker reads one UTF-8 JSON draft (no BOM; at most 32 KiB), with 2–5 options, up to 16 snapshots and 1–8 links per option. It rejects malformed records, duplicate keys (including escaped aliases), repeated option IDs or questions, mismatched source digests, and unresolved links. A valid draft produces a JSON shortlist with the original options and links, and any asserted gap marked `provisional` with its missing check. Invalid input exits with status 1 and no shortlist. The checker confirms only structural distinctions and local references. It does not verify permission, source relevance, currency, repository provenance, literature coverage, novelty or findings.

Use the [frozen ideation pool replay](references.md#frozen-ideation-pool-and-dissent) to retain candidate lineage, distinguish renamed duplicates from untestable ideas, and preserve dissent. A discussion hold is not a pilot selection or authorization.

The [selected pilot direction replay](references.md#selected-pilot-direction-trace) checks a separately declared toy choice against the exact surviving variant. It retains dissent and does not schedule or authorize a pilot.

## Handoff to R03

Retain the shortlist alongside its frozen local draft (`shortlistRevision` is the SHA-256 of the draft's exact bytes). Give R03 the shortlist revision and every option ID and revision. Keep the source links and provisional gaps attached to their originating options. The R03 decision owner supplies ranking, time, budget, skills and access declarations separately; a source link or an R02 access note does not grant access or settle feasibility. Do not force a recommendation or mark any missing check as performed.

## Acceptance check

Each option offers a distinct direction, links to exact source revisions, and says what evidence or access is still needed. No unsupported gap is presented as a finding or a settled contribution. If a link or check fails, return to the stage that owns it and keep the question open.

## Additional local fixture replays

Use the [bounded exploration dossier](references.md#bounded-exploration-dossier) when a shortlist needs a record of which fields were compared, where evidence is missing, or which questions are confirmed. Its replay section documents the inputs to the local checker.

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
