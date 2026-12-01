---
name: research-topic-feasibility
description: Compare feasibility and choose a fallback. Return a traceable artifact, not a completion claim without evidence.
---

# Compare feasibility and choose a fallback

## Required inputs

Topic shortlist, available time, budget, skills, approved access and criteria. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Set decision criteria, time and budget caps, and available skills before comparing options.
2. Have the decision owner supply a strict ranking and rationale. List each mandatory access requirement separately for the exact option revision.
3. Treat `denied` and `unknown` access as hard blockers, even at rank 1. A proposed fallback must itself meet every declared requirement.
4. Carry each blocked option's reasons forward and specify the R04 question, scope, or answerability check for the first eligible option. If none are eligible, keep R04 on hold and return to R03.

## Run the local handoff

Use [the synthetic declaration](assets/synthetic-shortlist.json) as a schema example. This helper accepts 1–5 options with unique IDs and consecutive ranks starting at 1 (input order is not rank order), up to eight access requirements per option, and up to eight available or required skill IDs per list. Days and project-defined budget units are nonnegative whole numbers. An empty requirements list means the decision owner explicitly declared no access dependencies; do not use it for unresolved access.

For each requirement record its declared access and the exact reason. `declaredEvidence` is a source label and revision, or `null` if no reference is available. `granted` requires a reference, but a reference by itself does not grant permission or override `denied` or `unknown`. The helper never opens source references. The decision owner must confirm access for the intended use and resource estimates before acting.

Keep the expected SHA-256 from the separately recorded, frozen revision. Send the exact UTF-8 bytes (no BOM; limit 32 KiB) to `scripts/check-handoff.mjs`. From this bundle, run the synthetic example in a POSIX shell (or use `cmd /c` with the same arguments and byte redirection on Windows):

```sh
node scripts/check-handoff.mjs 132652a33159cc7f9d69434769559c1a8f2eddd97fb8cbaa84b85b61f352b3a1 < assets/synthetic-shortlist.json
```

The staged receipt proposes `sample-catalog` at rank 2, retains both exact access blockers at rank 1, and reports the sample-specific next R04 review. A valid declaration returns exit 0 and one JSON receipt even if all options are blocked (`no-eligible-option`, no selection, R04 held). Malformed input, duplicate JSON keys (including escaped aliases), or a digest mismatch returns exit 1 with no receipt. The digest identifies the exact input bytes; it does not authenticate the owner, evidence, authorization, or time of review. The helper checks only the supplied declarations and does not rescore scientific relevance, read live feeds, approve access, or execute the next phase.

## Handoff

Ranked feasibility brief with a chosen topic and rejected alternatives. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A blocked dependency cannot receive credit as if access were confirmed. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

## Additional held-record replays

- [held alternative frontier](references.md#held-alternative-frontier)

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
