---
name: research-manuscript-drafting
description: Draft a manuscript from a verified evidence set. Return a traceable artifact, not a completion claim without evidence.
---

# Draft a manuscript from a verified evidence set

## Required inputs

Approved outline, results ledger, claim records, figures and venue requirements. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Build section structure from evidence.
2. preserve effect sizes, units and uncertainty.
3. link material claims to sources.
4. flag gaps rather than inventing citations.
5. record draft revision.

## Check an evidence-linked plan before drafting

Use this planning-only route when the outline is not yet ready. Order the sections, allocate words under the declared cap, link proposed claims and displays to exact local artifacts, and record unresolved claims with their owners. Ask a human reviewer to review the exact plan revision; do not create an approval from a checker result or reuse one after any plan change.

Run `node skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs PLAN CLAIMS SOURCE [REVIEW]` from the repository root. Pass four local files at most (regular files, no final-component links, up to 256 KiB each, UTF-8). `CLAIMS` holds planned claim wording, and `SOURCE` holds a single evidence snapshot. The checker never follows paths in the records. Use lowercase SHA-256 over exact bytes, including newlines. Anchors are `{ "start": ..., "end": ..., "sha256": "..." }` using zero-based, end-exclusive UTF-8 byte offsets and the SHA-256 of the span.

- `PLAN` is JSON with `kind: "manuscript-plan"`, `schemaVersion: 1`, `wordBudget`, `claimFileSha256`, `sourceFileSha256`, `sections`, and `displays`. Each section has `id`, `title`, positive integer `words`, and `claims`. Sections stay in array order. Allocations may leave words unassigned but must not exceed the cap.
- Each claim has `id`, an `anchor` in `CLAIMS`, `evidence` (an array of anchors in `SOURCE`), and `open` (either `null` or `{ "owner": "...", "reason": "..." }`). Use an empty evidence array for a missing source and keep the owner and reason explicit. Retain disputes in `open` even if a source is present. Don't invent evidence to clear a blocker.
- Each display has `id`, `sectionId`, `source` (an anchor in `SOURCE`), and `owner`. Use `null` for an unplaced section or unavailable source. A proposed or unplaced display remains visible and blocks readiness.
- `REVIEW` is separate JSON with `kind: "manuscript-plan-review"`, `schemaVersion: 1`, and `decisions`. Each row has `planSha256` (exact `PLAN` bytes), `reviewerId`, and `decision` (`approved`, `pending`, or `declined`). Only one decision per revision is allowed. Obtain a fresh human declaration for the revised plan; changing the hash on an old declaration is not a review.

The JSON handoff includes ordered sections, placements, digests, the matching declaration if one exists, and findings and open items. Exit 0 (`recorded-review-ready`) means the supplied pins and allocations passed, no recorded blocker remains, and an approval declaration matches the plan bytes. Exit 1 (`not-ready`) means the plan still has blockers; exit 2 means the inputs could not be checked. This does not authenticate a reviewer, discover omitted claims or gaps, determine whether a source supports a claim, verify science, draft prose, or submit anything. Run `node --test test/research-manuscript-drafting/manuscript-plan-handoff.test.mjs` for a synthetic example with two placed displays and a disputed claim that stays open even under a current approval declaration.

Use the [module-evidence replay](references-2.md#manuscript-module-evidence) to keep unimplemented work visible even when section and display placements have been approved. The replay does not execute the notebook.

For revision and approval examples, see the [Spanish plan with a stale source component](references-3.md#spanish-plan-revision) and the [Chinese plan with a proposed display](references.md#chinese-proposed-display). Current placement approval does not replace missing evidence.

- [Check review-to-narrative evidence coverage](references-2.md#review-narrative-evidence-coverage): keep abstract-only and inaccessible works in the coverage record without treating them as evidence for a narrative claim.
- [Merge subsections without reusing approval](references-3.md#section-merge-and-frozen-approval): preserve each evidence requirement and its old-to-new ID mapping, leaving the approved artifact unchanged.
- [Check frozen section citation coverage](references.md#frozen-section-citation-coverage): keep direct, indirect, and absent support separate, and reopen review when a subsection hook or its allowed citations change.
- [Derive section questions from a checked taxonomy](references-3.md#taxonomy-section-questions): retain reviewed sections as scope changes, but require fresh approval for the revised plan.
- [Check a review outline](references-2.md#review-outline-evidence): distinguish a review from a proposal, reserve a limitations slot, and flag missing appraisal or primary evidence.
- [Trace planned displays and promises](references-2.md#outline-display-and-promise-trace): reject obsolete output bytes, check that each planned promise has an owner and evidence, and report literal notation drift.
- [Check section evidence and readiness](references-3.md#section-evidence-readiness): link claims to results and displays, and keep disputed wording out of the approved draft plan even when the budget fits.

For a page-limited manuscript, use the [planned-page allocation check](references-2.md#manuscript-page-plan). A matching approval does not clear missing evidence. Planned pages are not a measured render.

## Preview edits against a frozen base

Use the [local edit preview](references.md#frozen-edit-preview) to combine explicitly selected, nonoverlapping edits from two pinned revisions. Inspect unmatched anchors and overlapping proposals before selecting a draft. Neither an unresolved conflict nor a preview authorizes changing the originals.

- [Compare a stale local base with a peer snapshot](references-3.md#stale-base-peer-preview): separate comment-only drift from competing section and formula edits without reusing an old build receipt.
- [Check competing section renames](references-3.md#section-rename-conflict): keep title ownership unresolved rather than inheriting either collaborator’s build receipt.
- [Keep competing formula edits open](references-2.md#owned-formula-conflicts): assign a review owner and check build receipts against the new candidate, not the prior revisions.
- [Preview a TeX prose edit in Quarto](references-3.md#tex-quarto-edit-preview): use explicit anchors to preserve a live chunk without parsing or running it.

## Translate an authorized draft without changing its claims

Pin the source draft, target language and audience, and an author-reviewed glossary. Preserve exact citation keys, math tokens, quantities, units, comparison groups, direction, uncertainty, and limitations. Track section or paragraph locators across languages. Keep unresolved terms and alternate translations in a review log rather than silently choosing one.

Check source to translation for omissions, then translation to source for additions or strengthened claims. Recheck any changed source or glossary version before accepting the affected segments. A literal back-translation is a diagnostic, not proof of scientific or linguistic equivalence. See the [synthetic fidelity case](references-3.md#translation-fidelity).

## Verify a scoped copyedit

- [Check a result across two audiences](references-3.md#two-audience-result-handoff): preserve the same sample limits and uncertainty, and keep a proposed angle out of release until reviewed.
- [Check editorial-profile scope](references.md#editorial-profile-uncertainty-gate): allow a register change without weakening uncertainty, scope, or disclosure.
- [Review protected passages and alternate edits](references-2.md#protected-copyedit-and-review-choices): keep source quotations, citekeys, and equations anchored, and verify that rejected edits leave the rest of the draft untouched.
- [Replay revision-locked copyedits](references-3.md#revision-locked-copyedit-replay): preserve local citation anchors, defined symbols, protected terminology, and reviewer scope. Keep unresolved substantive changes open.
- [Locate copyedit diagnostics](references.md#copyedit-localized-diagnostics): keep terminology, spelling, and acronym issues separate from unverified render warnings.
- [Replay Results-only copyedit cases](references-2.md#results-scope-copyedit-cases): allow the reviewed wording while preserving locked equations, out-of-scope Methods text, and open substantive issues.
- [Check copyedit budgets and rule findings](references.md#copyedit-budget-and-rule-review): keep failed robustness results and boundary conditions intact; distinguish a real grammar error from a technical-term false positive.
- [Preview audience and register changes](references.md#audience-and-register-copyedit): identify terms readers need defined without changing the stated comparison, uncertainty, or quoted wording.
- [Keep style samples separate from evidence](references-3.md#source-bounded-style-review): use an authorized sample for rhythm only. Do not import its facts or turn a planned action into a completed one.
- [Preserve meaning in multilingual edits](references-2.md#multilingual-copyedit-preservation): check proposed changes to transition, spacing, or register against exact citation, quotation, and uncertainty boundaries.
- [Review bilingual claim fidelity](references.md#bilingual-claim-fidelity): keep hedges, intervals, units, citations, and disclosures intact. Separate a wording fix from a change in scientific meaning.
- [Review located copyedit proposals](references-2.md#located-copyedit-review): retain the exact proposed spans, disposition, and priority, and preserve exceptions when tightening a passage.

Review proposed edits against the exact source and candidate. Give each proposal a distinct ID and an exact UTF-8 byte span, not just a sentence to find and replace. Keep declined or undecided proposals out of the candidate. Preserve limitations and claim meaning in a separate human read-through.

Run `node scripts/verify-copyedit.mjs SOURCE CANDIDATE WORKLIST`. Supply `kind: "scoped-copyedit-worklist"`, `schemaVersion: 1`, `sourceSha256`, `candidateSha256`, and `edits` in ascending nonoverlapping byte order. Each edit has `id`, `start`, `end` (zero-based, end exclusive), `before`, `after`, and `decision` (`approved`, `declined`, or `pending`). Both files and the worklist must be UTF-8. Whole file bytes must match the composition of exactly the approved changes; an open decision keeps the result not ready.

To protect one author-declared limitation or uncertainty span, add `"protectedSpan": { "start": 0, "end": 10, "before": "Uncertain." }` (example for a source beginning with those ten bytes). Use zero-based UTF-8 byte offsets with an exclusive end. The checker verifies the exact source bytes and rejects any byte-changing approved replacement overlapping that range, even if it retains identical text elsewhere or keeps all numeric tokens. Split broader proposals into edits outside the protected range, then review those edits. Edits before the range may shift its candidate offset without changing its bytes. Omit `protectedSpan` to use the original checks alone. Duplicate keys are rejected throughout the worklist.

The read-only checker also compares the order and spelling of supported literal tokens: numbers, simple `@key` citations, basic `\cite{...}` forms, and single-line `$...$` inline math. This is not a full manuscript parser or semantic edit approval; separately check units, undeclared qualifications, and whether surrounding edits change the force or scope of unchanged wording. Do not use the result as an authorship or detector judgment.

### Check Results-only edits and reopen evidence review for meaning changes

Run `node scripts/check-copyedit-claim-scope.mjs SOURCE CANDIDATE COPYEDIT-WORKLIST SCOPE [CLAIM-WORKLIST]`. This read-only check runs the existing copyedit and claim-coverage tools. Start with an independently authorized Results prose range in the source; name a locked equation or protected table input as the copyedit worklist's `protectedSpan`. Inspect suspected unsupported assertions before deciding which edits to retain. The check does not propose or apply edits.

Supply a UTF-8 scope JSON record with `kind: "copyedit-claim-scope"`, `schemaVersion: 1`, `sourceSha256`, `worklistSha256` (the exact copyedit worklist bytes), `resultsSpan: { "start": ..., "end": ... }` and `meaningDecisions`. Results offsets refer to source bytes, zero-based and end-exclusive. For every approved byte-changing edit, record one decision with `editId`, `reviewerId`, and `meaning` (`wording-only` or `substantive`). A human reviewer must assess changes to force, scope and qualifications even when the literal tokens match. Split proposals that touch several independently reviewable claims; this check links one distinct claim per substantive edit.

For a substantive edit, also record `claimId` and `claimStart`, the candidate byte offset of the exact claim text within that edit's replacement. Use a claim worklist for those linked claims only, with `manuscriptRevision` set to the exact candidate SHA-256. A reviewer must examine the claim and available evidence and record their judgment on the new claim and evidence digests; copying a prior review or changing its digests without reviewing is not a new review. This gate requires current `recorded-support` and does not create, authenticate or infer a judgment. Duplicate JSON keys, duplicate meaning decisions, and repeated claim/evidence/reviewer decision keys are rejected.

Treat `edit-outside-results-scope` and the copyedit verifier's fidelity findings as scope or byte issues, even if evidence exists. Treat `current-claim-support-needed` as an evidence issue, even if the edits are exactly as declared. Keep both issues open when both occur. A pass applies only to the supplied ranges and human decisions, not to every claim in the manuscript. Run `node --test test/research-manuscript-drafting/copyedit-claim-scope.test.mjs` from the repository root for the synthetic wording, unsupported assertion, Methods-label and locked-equation examples.

## Hand off a draft subsection for evidence review

Pin the draft revision and record each in-scope claim's exact wording and locator. Link each review to the source revision, source locator and SHA-256 of the held evidence bytes. Keep the draft's qualifications alongside the descriptive result. Reopen the review when the draft or evidence changes; do not carry a decision forward to new wording or a new source by default.

The [synthetic subsection](references-3.md#synthetic-subsection) and its [claim worklist](assets/synthetic-subsection-worklist.json) illustrate two dispositions. At line 5, retain the descriptive sentence: the [paired fixture](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-experiment-execution/assets/paired-fixture.json) at `/pairs` reproduces the recorded count, direction and mean. At line 7, the deliberately seeded population claim stays open. The fixture only describes three synthetic pairs; it does not support a population effect. Return that sentence to the drafting owner for removal or narrowing, or to the evidence owner if a population claim is needed. Do not treat the draft as ready while the finding is open.

From the repository root, run `node --test test/research-manuscript-drafting/manuscript-evidence-handoff.test.mjs` to check the exact draft lines and digests, reproduce the paired description, and run the existing claim-coverage checker. The expected checker outcome is `not-ready`, with `recorded-support` for line 5 and `review-finding-open` for line 7. The worklist's judgments are synthetic; this is a consistency check on two declared lines, not claim extraction, independent entailment review, or submission approval.

## Handoff

Versioned manuscript draft and evidence crosswalk. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A reviewer can retrace each material claim and unresolved placeholders remain visible. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references-3.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

## Additional held-record replays

- [held audience explanations](references.md#held-audience-explanations)

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
