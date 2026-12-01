---
name: research-submission-packaging
description: Prepare a submission candidate for owner approval. Return a traceable artifact, not a completion claim without evidence.
---

# Prepare a submission candidate for owner approval

## Required inputs

Approved draft, roles, target requirements, figures and supplements. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Reconcile cross-references, author data, declarations, format and release scope.
2. record exact files and digests.
3. identify open permissions.
4. stop before submission unless authorized.

## Check the final candidate’s review receipts

Freeze the candidate manifest (including the manuscript, figures, and supplements) and the applicable checklist. Name each required audit before collecting its receipt. Bind each receipt to both digests. A changed candidate or checklist makes old receipts stale; a missing, failed, incomplete, or unsupported pass does not become an approval.

Pipe a local UTF-8 JSON worklist into `node scripts/check-submission-receipts.mjs` from this bundle. Use `schemaVersion: 1`, `kind: "submission-review-worklist"`, `candidateSha256`, `checklistSha256`, and a nonempty `required` array of distinct check IDs. Supply `receipts` rows with matching `id`, declared `candidateSha256`, `checklistSha256`, `result` (`passed`, `failed`, or `incomplete`), and `evidenceSha256` (a digest or `null`). Omit absent receipts instead of substituting passing placeholders.

`required-receipts-current` only means the supplied review declarations agree with the worklist. Verify the actual evidence, reviewer authority, and applicability separately. Compare the exact candidate manifest against the current venue checklist and enumerate every delivered figure. For each figure, match the released bytes to its rights and rendered-QA findings and check required credits. An omitted figure, changed render, unresolved component, or superseded checklist keeps the candidate open. Retain that review record, then obtain the owner's release decision for this exact candidate. This helper cannot submit anything.

For exact figure coverage, pipe the same worklist into `node scripts/check-submission-receipts.mjs CANDIDATE-MANIFEST CHECKLIST`. Use a version 1 `submission-figure-manifest` containing `figures` with `id`, `name`, `sha256`, `origin` (`original`, `adapted`, or `reused`), and a `creditLine` for non-original material. The render must be a regular figure file next to the manifest. The worklist adds `figureReviews` with `id`, `figureSha256`, `candidateSha256`, `checklistSha256`, `result`, `rightsEvidenceSha256`, and `renderQaEvidenceSha256` per figure. The optional mode compares manifest, checklist, and rendered bytes and requires all listed figure reviews. It does not prove the manifest lists every delivered figure, inspect the reviewed evidence, or certify rights and accessibility. A run without the optional inputs leaves `figureCoverage` null.

## Rehearse a local staged handoff (R37)

Use `node scripts/check-staged-submission.mjs STAGE MANIFEST CHECKLIST WORKLIST RECEIPT RETAINED_RECEIPT_SHA256` for the fictional, text-only exercise. Keep the four control records outside the dedicated stage. Freeze them and retain the receipt digest independently of the staged directory; selecting a new digest is not an authorization. Run against a quiescent local directory, not while another process is changing it.

- Stage exactly one manuscript, one supplement, and one declaration as UTF-8 `.txt` files. Freeze a version 1 `submission-figure-manifest` with `figures: []` and `files` rows of `role` (`manuscript`, `supplement`, or `declaration`), `name` (a distinct lowercase ASCII basename), and `sha256` (of the actual file bytes).
- Use a version 1 `venue-submission-checklist` with `venueId: "fictional-index-notes"` and three `rules` rows (`id` equal to the file role, matching `name`, and an exact `requiredLine`). Serialize both manifest and checklist as UTF-8 `JSON.stringify(record, null, 2)` plus one LF, without a BOM; altered encodings and duplicate keys are rejected. Each staged file and each review record is limited to 64 KiB; the manifest and checklist are each limited to 16 KiB.
- Review the staged files against that checklist. Retain the exact `submission-review-worklist` and stdout from `check-submission-receipts.mjs` (run in stdin-only mode, with no `figureReviews`). The staged check replays that exact worklist, compares the pinned receipt bytes, checks that the result binds the frozen manifest and checklist and covers all three rules, then reads the stage to check file coverage, SHA-256, and the checklist lines. Do not refresh a receipt during verification to make a changed package pass.

A declaration edit after review blocks even if the filename, size, and required line are unchanged. Correct the source, freeze the corrected stage, and obtain a new review for the current bytes. `checked-pending-owner-authorization` is a local check, not a release decision. The checker cannot establish evidence validity, reviewer identity, real venue requirements, or owner authorization and has no submission action. From the source checkout, run `node --test test/research-submission-packaging/staged-submission-handoff.test.mjs` to exercise the original, changed, and corrected stages.

## Check a recorded local manuscript build

When the venue requires a build check, use `node scripts/check-manuscript-build.mjs INPUT_DIR MANIFEST REQUIREMENTS LOG OUTPUT REVIEW RETAINED_REVIEW_SHA256` from this bundle. Run it on a quiescent local copy. This is a separate, read-only preflight; it neither runs a compiler nor replaces the staged handoff or the owner's decision. Keep prior verified records unchanged when a new attempt fails.

- Freeze a `manuscript-build-inputs` JSON record with `files` rows of `role`, `name` (unique lowercase ASCII basename with extension), and `sha256` of the file bytes. List every intended input, with at least one each of `template`, `section`, `bibliography`, and `asset`. The checker verifies only listed files; it cannot discover implicit dependencies.
- Freeze a `manuscript-build-requirements` record with `venueId`, exact `engine` and `bibliography` identifiers (include their versions in the tokens), and a positive integer `maxPages`. This limited schema does not support venue-specific exclusions or other requirements.
- Supply the actual bytes of the **recorded log**, in the UTF-8/LF format below. This is a normalized final-attempt transcript, not a raw TeX log parser. Retain the underlying compiler evidence separately if there is a real build. Record every unresolved citation and reference, error, and warning for the attempt; do not omit a final-pass finding to make the check pass. Use `exit unavailable` for a recorded unavailable toolchain, `exit N` for an observed exit code (0–255), and `output none` if this attempt did not produce output. Never put a pre-existing output in the log's output slot. Supply the output file separately; a missing file is a blocker. If present, it is treated as opaque bytes.

```text
recorded-manuscript-log v1
manifest-sha256 <manifest SHA-256>
engine <engine-version-token>
bibliography <bibliography-version-token>
warning: <diagnostic text>
exit 0
output <output SHA-256> <recorded page count>
```

  Diagnostic rows are optional and may repeat, one per line, using `citation:`, `reference:`, `error:`, or `warning:`. Terminate the last line with LF. The page-limit check compares the recorded count, not pages measured from a PDF.

- Retain a `manuscript-build-review` record with `manifestSha256`, `requirementsSha256`, `logSha256`, `outputSha256` (or `null` for no recorded output), and `warningDecisions`. A decision row names the one-based `line` of a warning, `decision` (`accepted` or `rejected`), and a nonempty `reason`. Duplicate decision lines are invalid. Unknown decisions, decisions for non-warning rows, and unreviewed or rejected warnings cannot pass. Retain the review file's SHA-256 independently; don't regenerate the pin to pass changed bytes. All three JSON records use `schemaVersion: 1`, the stated `kind`, and UTF-8 `JSON.stringify(record, null, 2)` plus one LF, without a BOM.

A `recorded-build-checks-current` result (exit 0) means the supplied bytes and declarations reconcile. A failed or unavailable build, unresolved diagnostics, stale or missing evidence, an over-limit recorded count, or an unreviewed warning blocks the handoff (exit 1 for well-formed blocked evidence; exit 2 for invalid evidence). This cannot establish the authenticity or completeness of a supplied transcript, PDF format or contents, actual venue compliance, or release authorization. Run `node --test test/research-submission-packaging/scripts/check-manuscript-build.test.mjs` from the checkout for the compiler-free synthetic exercise.

Use the [stale-build replay](references-2.md#stale-manuscript-build-chain) to check that a changed figure reopens outline and packaging reviews, a missing asset cannot replace the last verified manifest, and a current claim receipt cannot clear a stale PDF.

- [Check scientific edit scope separately from build status](references-2.md#scientific-edit-build-boundary): a successful compile does not clear an unauthorized premise or formula change.
- [Reconcile two render rounds](references-2.md#two-round-render-review): retain both logs and PDFs, tie clipping findings to the affected bytes, and reject a substituted prior render.

- [Check a scoped edit and author metadata separately](references.md#anonymous-scoped-build): a successful compile does not clear a changed coefficient or an identifying PDF metadata field.

- [Recheck a restyle after competing heads](references-2.md#restyle-citation-and-head-conflict): keep the handoff blocked until the owner chooses a revision, then verify the citation keys and build for that exact candidate.
- [Check a local Beamer proof](references.md#beamer-clipped-equation-proof): convergence and compiler exit are separate from visible clipping, and a prior clean PDF cannot clear the current slide.

- [Replay a multilingual build](references.md#multilingual-build-glyph-and-citation): locate a missing glyph and unresolved citation independently, and reject a PDF from a different build even when that PDF is clean.
- [Review held cover-letter evidence](references.md#held-cover-letter-evidence): link result and fit statements to exact records, and keep missing declarations and author approval pending.
- [Check contribution and declaration records](references.md#contribution-declaration-bounds): preserve disputes, reject stale signatures, and never attest on someone else’s behalf.
- [Replay venue-specific evidence gates](references-2.md#venue-submission-evidence-gates): check for indirect identifying details, exact citation keys, and conflicting portal metadata. A required render check that did not run still blocks readiness.
- [Verify bilingual document render fidelity](references.md#bilingual-document-render-fidelity): compare a pinned editable report and local DOCX/PDF outputs. Keep missing asset and visible output defects distinct from a successful build.

## Review the delivered PDF when required

Audit the exact released candidate, not only the manuscript source. Check whether the PDF contains the expected semantic tags; inspect reading order, headings, table-header associations and figure descriptions. Test representative tasks such as finding a section and reading a table with its units. Record the tool, artifact digest, location, observed result, and whether the check was automated, manual, or not run.

A structural pass does not establish usable reading order. Keep material findings open until a revised PDF is retested, and tie the accessibility receipt to the final candidate. See the [synthetic PDF check](references.md#pdf-accessibility-review). This is review guidance, not a compliance certification.

## Reconcile final-document findings and retests (R37)

Run `node scripts/check-document-accessibility-retest.mjs CANDIDATE BASELINE PLAN BASELINE_RECEIPTS CURRENT_RECEIPTS RETAINED_PLAN_SHA256 RETAINED_BASELINE_RECEIPTS_SHA256` from this bundle. Use a trusted, quiescent local directory. The checker reads the exact baseline and candidate bytes (up to 8 MiB each) and three JSON records (up to 64 KiB each), not viewer state or filenames as version identifiers. Use nonempty regular files without symlink components. It emits JSON to stdout and changes no inputs.

- Freeze a `document-accessibility-plan` with `standard` (name and version), `scope` (artifact and reviewed content), and `required` (2–64 check rows, at least one `manual` and one `automated`). Each row has `id` (a distinct ASCII token), `method`, `criterion` (the rule or criterion ID), and `locator` (e.g. `Page 4, Table 2, row 3 column 2`, `Markdown line 17`, or `HTML #study-filter`). Declare the actual task and exact location for keyboard and assistive-technology checks; don't use an automated structural pass as a substitute. Select checks for the delivered format and send unsupported content to manual review outside this checker. The checker does not determine applicability.
- Record each review as `document-accessibility-receipts` with `artifactSha256`, `planSha256`, and `receipts`. Each receipt has `id`, the plan's exact `locator`, `result` (`pass`, `fail`, `not-run`, or automated-only `scan-failed`), `environment` (tool/viewer and version, or `null` for `not-run`), `note` (observed effect or why the test did not run or the scanner failed), `severity` (`low`, `medium`, `high`, or `critical` for `fail`, otherwise `null`), and `remediation` (the proposed source fix for `fail`, otherwise `null`). Omitted receipts count as missing and not run; a scanner error is not a clean scan. Do not fill in fabricated passes. All three records use `schemaVersion: 1`, the stated `kind`, and UTF-8 `JSON.stringify(record, null, 2)` plus one LF, without a BOM. Duplicate JSON keys, check IDs, method/criterion/locator tuples, and receipt IDs are rejected.
- Retain the plan and baseline receipt digests independently; don't refresh these pins to make changed evidence pass. For an initial record, the same artifact and receipts can serve as both inputs. For a retest, retain the failed artifact and review, correct the source, export again, and supply freshly recorded candidate receipts. Compare only under the same frozen plan; if criteria or locators move, reconcile the old findings separately rather than dropping them. Preserve earlier unresolved findings when selecting another baseline: this helper compares only the two supplied reviews, not a historical archive.

The report keeps both builds' receipt details and counts passed/failed checks separately from not-run checks and scanner errors. It groups manual and automated findings only at the same criterion and locator, retaining both check IDs and their notes. An open finding closes only when all declared checks at that location and criterion pass on different, current bytes. A stale binding, failure, required check not run, or open finding blocks (`blocked`, exit 1); malformed, unpinned or unreadable evidence is `invalid-evidence` (exit 2). `recorded-retest-reconciled` (exit 0) only means the scoped declarations and byte bindings reconcile. It does not inspect the document structure, run a scanner or viewer, validate evidence or reviewer identity, make legal/conformance claims, or authorize submission. Report any known barrier and untested scope explicitly in the handoff. Run `node --test test/research-submission-packaging/scripts/check-document-accessibility-retest.test.mjs` from the checkout for the synthetic exercise.

- [Replay source-level accessibility observations](references-2.md#synthetic-document-accessibility-observations): check simple heading, label, alternative-text, and contrast cases in a fixed HTML fixture, without claiming an accessibility-tree or screen-reader result.
- [Compare scoped accessibility retests](references-2.md#scoped-accessibility-retest-cases): keep fixed, still-failing, and untested items distinct, and do not treat modeled interaction as observed.

- [Observe keyboard and recovery tasks](references.md#observed-keyboard-and-recovery-retest): replay exact synthetic builds in an opt-in local browser and keep observed outcomes separate from untested assistive-technology tasks.
- [Choose checks and count scoped findings](references.md#accessibility-artifact-scope-and-counts): route each artifact format explicitly and keep distinct blockers and untested checks visible.
- [Trace remediation evidence](references.md#accessibility-provenance-and-remediation): match findings by revision and locator, and do not carry results to a changed, unscanned candidate.

## Draft a local accessibility statement from pinned review evidence (R37)

Run `node scripts/draft-accessibility-statement.mjs ARTIFACT PLAN RECEIPTS BRIEF RETAINED_BRIEF_SHA256` in a trusted, quiescent local directory. Reuse the retest plan and current receipt formats above. This draft supports exact standard labels `WCAG 2.0`, `WCAG 2.1`, or `WCAG 2.2`. It requires a receipt for every declared check: record known barriers as `fail` and untested annex checks as explicit `not-run`, with a note giving the observed effect or reason. Do not substitute a pass for missing evidence.

Freeze an `accessibility-statement-brief` (`schemaVersion: 1`) with `artifactSha256`, `planSha256`, and `receiptsSha256` from the exact reviewed bytes, `annexCheckIds` naming the untested annex checks in the plan, and `feedback` with exactly one `owner` or `route` string (e.g., `{"owner": "Fictional atlas accessibility desk"}`). Retain the brief digest independently. All three JSON records use `JSON.stringify(record, null, 2)` plus one LF in UTF-8 without a BOM. The artifact is limited to 8 MiB, each record to 64 KiB, and all inputs must be nonempty local regular files without symlink components.

The JSON draft names the review scope, standard version, known barriers, untested locations, and declared feedback owner or route. An individual passed check is not a conformance claim. Treat notes and feedback as recorded declarations, not independently verified facts. Stale, missing, or invalid evidence produces an error without a statement (exit 2); an explicit `not-run` remains a limitation in a valid local draft. The helper does not redo the review, determine complete scope or legal applicability, verify or contact the feedback destination, or publish. Run `node --test test/research-submission-packaging/scripts/draft-accessibility-statement.test.mjs` for the synthetic exercise.

## Check a LaTeX source build

When the venue rebuilds LaTeX sources, build the exact upload package from a clean copy with the venue's engine and class file, and check the log, fonts, and anonymity. See the [LaTeX build check](references.md#latex-build-check).

## Handoff

Versioned submission candidate and checklist. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Package references resolve and no pending decision is mistaken for actual submission. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references-2.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
