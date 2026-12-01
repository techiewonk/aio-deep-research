---
name: research-evidence-synthesis
description: Synthesize eligible studies and conflicting evidence. Return a traceable artifact, not a completion claim without evidence.
---

# Synthesize eligible studies and conflicting evidence

## Required inputs

Reviewed inclusion ledger, extraction paths, effect definitions and appraisal records. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Group comparable evidence.
2. explain whether pooling is defensible.
3. distinguish absent, inconsistent and negative evidence.
4. preserve sensitivity to exclusions and study design.

## Track overlapping evidence

When multiple reports may reuse a study, cohort, dataset, or analytical pipeline, record the known dependencies before counting corroborating reports. Keep aliases linked to stable dependency IDs and record how each match was determined. Keep unresolved dependencies visible rather than assuming the reports are independent.

Pipe a permitted local UTF-8 JSON worklist into `node scripts/group-dependencies.mjs` from this bundle. Use `kind: "evidence-dependency-worklist"`, `schemaVersion: 1`, and a nonempty `paths` list. Each row has a distinct `id`, a `sourceSha256` digest, `dependencyReview` (`reviewed` or `unresolved`), and a `dependencies` list of stable IDs (for example `cohort:C12`). The checker groups shared declared dependencies and identical source digests, including indirect links. It preserves each source path rather than dropping results or averaging effects.

The number of groups is not an estimate of independent evidence, an effective sample size, or a decision to pool. Review shared causes, inconsistent reports, and unresolved lineage before making a synthesis claim.

## Check a non-pooled handoff offline

When reports give conflicting results, retain their results and definitions separately. Check whether they use the same measure, unit, and assessment window before comparing directions or proposing a shared estimate. If the definitions are incompatible, keep separate strata or explicitly record a narrative-only disposition. Opposing reported directions are not by themselves a pooling decision or evidence of a contradiction about the same outcome.

Pipe a permitted local UTF-8 JSON record into `node scripts/check-handoff.mjs` from this bundle. The top-level fields are `kind: "evidence-synthesis-handoff"`, `schemaVersion: 1`, `evidence`, and `proposal`. Use 2–128 reviewed evidence rows. Each has a unique `id`, `sourceId`, lowercase hex `sourceSha256`, exact `locator`, a `definition` object (`measure`, `unit`, `window`), a `reportedDirection` (`increase`, `decrease`, `no-change`, or `unclear`), and `reportedResult` as recorded in the extraction. Carry source anchors from the reviewed extractions; the checker does not read source files. Use reviewed, consistent wording for the definition fields: the check compares them exactly and does not infer equivalences.

Choose one proposal:

- `{"mode":"stratified","strata":[{"id":"unassisted","evidenceIds":["A"]},{"id":"hints-permitted","evidenceIds":["B"]}]}` keeps each stratum internally consistent. It does not authorize pooling within strata.
- `{"mode":"narrative-only","reason":"Measures and windows differ","evidenceIds":["A","B"]}` records why results are retained without pooling.
- `{"mode":"pooled","evidenceIds":["A","B"],"estimate":0.2}` represents a proposed shared estimate. It fails on incompatible definitions and remains outside this checker's scope even when definitions match.

The proposal must account for every evidence row exactly once. Successful output links each retained row through the input SHA-256 and JSON Pointer, and preserves the source revision, locator, definition, and reported result. Unknown fields and duplicate JSON keys fail rather than silently altering a decision. This check cannot verify source bytes, judge the validity of the extractions, establish independence, or estimate an effect or make a causal decision. Resolve material gaps with the appropriate reviewer before advancing a claim.

## Handoff

Synthesis matrix, narrative or separately justified pooled analysis. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A reviewer can retrace key statements to studies and see why pooling was accepted or rejected. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references-2.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
