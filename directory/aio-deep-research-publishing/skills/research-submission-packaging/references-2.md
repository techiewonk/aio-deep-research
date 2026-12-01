# research-submission-packaging references

Worked examples and method guides for the research-submission-packaging skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="restyle-citation-and-head-conflict"></a>

## Replay a restyle with competing draft heads

A formatting change can drop a citation or break a reference even when compilation exits successfully. Stop the candidate handoff while the selected draft has a competing head. A reviewed resolution permits a fresh check; it does not inherit the old result or authorize submission.

### Freeze, resolve, and replay

1. **Freeze the checkpoint.** Record the common base and both head digests, the approved restyle scope, and the last reviewed stage inputs and results. Retain the originals separately. If a head changes or the conflict has no reviewed resolution, withhold the candidate and record why. Do not run candidate checks on an arbitrary choice of head.
2. **Pin the resolution separately.** Bind the review to the observed head set, both exact competing revisions, and the resolved manuscript digest. Confirm what survived the merge. In the fixture, `Drop` disappears from usage, the competing draft contributes `Add`, and the section reference must be repaired. Confirm an intentional citation removal against the scope; if it was accidental or changes support for a claim, send it back for review. Do not edit the older drafts or refresh an old pin to clear a mismatch.
3. **Re-run mechanics on the resolved bytes.** Use a clean build directory, retain inputs and build evidence separately from the checkpoint, and check the final-pass diagnostics against the current manifest, requirements, and PDF. The recorded-build checker checks bindings and diagnostics; a zero compiler exit does not clear an unresolved reference. If the resolution still has a broken reference, record it and withhold. Repair in a new candidate and obtain a new resolution review before replaying.
4. **Verify the final usage only.** After mechanics pass, derive a citation usage manifest from the current candidate's final-pass AUX or a reviewed usage extraction. Pin the extraction and the bibliography receipt. Confirm all actually used keys match exactly; earlier usage and bibliography-only entries are not the final verification set. The fixture verifies `Keep` and `Add`; `Drop` is reported as unused, not verified. Record what was checked and return the fixed candidate for owner review, not release.

### Run the local synthetic tests

From a source checkout, set `AIO_TEST_PDFLATEX` to a trusted installed MiKTeX `pdflatex` executable's absolute local path and `AIO_TEST_PDFTOPPM` to a trusted installed Poppler `pdftoppm` executable's absolute local path. Optionally set `AIO_TEST_RENDER_SCRATCH` to an existing absolute local scratch directory. Run:

```text
node --test test/research-submission-packaging/restyle-citation-and-head-conflict.test.mjs test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
```

- **Restyle and conflict:** the first test file exercises an in-memory head gate and builds only its fixed synthetic TeX, with MiKTeX's installer and shell escape disabled. It archives the base, both heads, the resolved-but-broken draft, and the repaired candidate separately. It records the mechanical failure after the first resolution, then uses new final-pass evidence and the bibliography key preflight on the repaired draft. Without `AIO_TEST_PDFLATEX`, only the head-gate test runs.
- **Independent scope and render check:** the existing [two-round render review](#two-round-render-review) verifies distinct log and PDF digests, blocks a proposed scientific edit during a formatting-only review, and attaches the measured table clipping only to the affected build ID and PDF digest. Its render proof needs both executables. It does not rely on the restyle test's results.

This proof does not merge real histories, run arbitrary TeX, verify source metadata or claim support, or check browser behavior, general PDF layout, accessibility, or venue compliance. For an actual manuscript, review those requirements and the authorization for the exact handoff separately.

<a id="retarget-format-receipts-and-build-scope"></a>

## Rehearse a venue retarget and review build receipts

Use this companion to `research-submission-packaging` for small, fictional records. The exercise stages a minimal retarget in memory and reconciles declared format and build receipts. It does not build or inspect documents or perform submission, delivery, or approval actions.

From the source checkout, run the shared acceptance test:

```sh
node --test test/research-submission-packaging/scripts/check-retarget-format-receipts-and-build-scope.test.mjs
```

### Freeze the old package, then stage a separate draft

Follow the [frozen candidate review](references.md#review-the-candidate-and-its-inputs) before calling `reviewRetarget` from `scripts/check-retarget-format-receipts-and-build-scope.mjs`. Pass retained and proposed manuscript `Buffer`s, the independently retained SHA-256 for the prior bytes, and a retarget plan. Use version 1 UTF-8 JSON (two-space indentation and final LF). The manuscript record contains `title`, `results`, `bibliography`, `acknowledgment`, and `sections`. Each section has a stable `id`, a stable cross-reference `label`, `body`, and a `numberedRefs` inventory of hard-coded `{target, number}` references. Numbered references not inventoried are not checked.

The plan contains the new `title`, a complete `sectionOrder` by ID, a `maxPages` rule, `blind`, the known synthetic `identifyingMarker`, and `priorConcerns`. The companion produces new bytes with only the requested title and section order changed. It compares the proposal with those bytes' parsed record, flags results and bibliography changes separately, and reports hard-coded references whose targets now have different ordinals. The checker leaves the retained bytes, stable labels and inventoried references untouched. A known identifying acknowledgment in the source blocks a blind candidate. This does not inspect the candidate PDF; visible and hidden output surfaces still need an exact-candidate anonymity review. For the page limit, use the [exact-output scope check](references.md#reject-stale-evidence-and-count-the-right-pages); the retarget plan alone does not measure pages.

For a separate held letter, the plan supplies `editorRole`, `venue`, a one-line `contribution`, `fit`, `pendingDeclaration`, and `approvalOwner`. Use a fictional editorial role, not personal contact information. Trace contribution and fit to reviewed inputs before drafting; this helper only repeats the supplied wording and returns digest bindings to the staged manuscript and plan. It marks the coauthor declaration and owner decision pending; it does not turn prior concerns into resolved items, accept a declaration, or send the letter. On revision, retain the prior draft and reconsider contribution, fit, declarations, and approval for the new bytes.

### Keep each output and each check independent

- **Format matrix**: Apply the [independent format review](references.md#keep-independent-observations-in-the-handoff). `reviewFormatMatrix` takes the frozen `sourceBytes` and `sourceSha256`, distinct `requiredFormats` drawn from `html`, `pdf`, and `docx`, and one attempt at most per format. An attempt supplies `outputBytes`, a `renderer` name/version label, and a `receipt` with `sourceSha256`, `outputSha256`, and `findings` (`kind`, `locator`). The replay distinguishes `not-run`, `stale`, and a DOCX-only `recorded-failure`. `no-recorded-findings` is not a pass from this checker. It hashes the bytes, does not recognize formats, and sets `observed: false`.
- **Logged build**: continue to use `node skills/research-submission-packaging/scripts/check-manuscript-build.mjs INPUT_DIR MANIFEST REQUIREMENTS LOG OUTPUT REVIEW RETAINED_REVIEW_SHA256` for the existing input/log/output binding and distinct citation, reference, and warning diagnostics. Follow the [pinned build and reinspection checks](references.md#compile-and-inspect-only-when-the-local-tools-are-authorized-and-available).
- **Declared page and include scope**: The [stale-input and page-scope checks](references.md#reject-stale-evidence-and-count-the-right-pages) describe what actual build evidence must show. To replay declarations only, call `reviewBuildScope` with `maxPages`, `totalPages`, exhaustive contiguous `segments` (`first`, `last`, `kind` of `main`, `appendix`, or `bibliography`), and the explicitly `exempt` non-main kinds. Supply `currentIncludeBytes` and `builds` with an ID, `includeSha256`, and `outputSha256` for each distinct recorded build. The result compares current include bytes to each declaration and counts eligible declared pages independently. It does not measure a PDF, validate the declared page boundaries, or infer what a native build actually consumed.
- **Declared thesis profile**: The same scope check can compare an explicitly selected `profile` and a `thesis` inventory. Both name `classId`, `frontMatterNumbering`, `chapterNumbering`, and `bibliographyMode`. The profile lists `requiredFrontMatter`; the inventory lists `frontMatter`, `labels`, and `references`, the last two with `id` and `locator` pairs. It can flag a numbering leak, bibliography-mode mismatch, missing front matter, duplicate label, and unresolved reference independently. It does not select a class, parse TeX, verify visually printed numbers, or determine compliance with a standard. For actual profile, blind-mode, log, and glyph evidence, use the [local build checks](references.md#compile-and-inspect-only-when-the-local-tools-are-authorized-and-available).

For existing first-party fixture coverage, use the owner's checkout commands below. Any native case requires its existing explicit local opt-in and dependencies. Do not install tools in this rehearsal or use user-supplied TeX. A skipped native case supplies no observation for this packet.

```sh
node --test test/research-submission-packaging/assets/held-cover-letter-evidence.test.mjs test/research-submission-packaging/venue-submission-evidence-gates.test.mjs
node --test test/research-submission-packaging/scripts/check-manuscript-build.test.mjs test/research-submission-packaging/scripts/check-stale-manuscript-build-chain.test.mjs
node --test test/research-submission-packaging/anonymous-scoped-build.test.mjs test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
node --test test/research-submission-packaging/multilingual-build-glyph-and-citation.test.mjs test/research-submission-packaging/bilingual-document-render-fidelity.test.mjs
```

### Evidence still needed

The shared test deliberately uses opaque placeholder bytes and declared diagnostics rather than native output. The clean three-format render matrix remains open, as do exact PDF acknowledgment and page count observation, stale-versus-rebuilt visual comparisons, pinned bilingual build variations, actual paper/slide and bibliography builds, and output-side mixed-script/table/citation/equation checks. Source and inventory checks do not substitute for any of these. Where native output is available later, record separate source/output digests, renderer and fonts, precise locations and method, and untested scope. Text extraction, structural inspection, and visual inspection are different methods; none implies accessibility, human review, scientific support, or authorization.

<a id="scientific-edit-build-boundary"></a>

## Keep build success separate from scientific review

A PDF can compile with a changed assumption, inequality, or theorem quantifier. Keep the prior reviewed source, log, and PDF; put the replacement in a separate directory. Verify wording scope and statement fidelity even when both build records reconcile. Use **research-submission-packaging** to check build and render evidence and **research-manuscript-drafting** to reopen a claim or outline affected by the change. A build receipt does not approve the new wording.

### Check the two rounds

From the skill folder, run `node scripts/check-scientific-edit-build-boundary.mjs EVIDENCE_DIR RETAINED_BOUNDARY_SHA256`. Use a trusted, quiescent local directory without symlink components. This read-only exercise uses a narrow layout and one independently retained control record:

- In `baseline/` and `candidate/`, keep separate `inputs/`, `manifest.json`, `requirements.json`, `recorded.log`, `manuscript.pdf`, and `build-review.json`. Use the skill's recorded manuscript build formats. Both manifests must list `section.tex` and `appendix.tex` as `section` inputs. Include the template, bibliography, and assets actually used; unlisted files are not checked. Preserve raw compiler evidence as well if you ran a compiler.
- At the evidence root, set `boundary.json` to version 1 `scientific-edit-build-boundary`, with `baselineReviewSha256`, `candidateReviewSha256`, `approvedTextPatch` (`start`, `before`, `after`), and `theoremStart`. `start` is the zero-based UTF-8 byte offset of the one reviewed, single-line wording substitution in the original `section.tex`. `theoremStart` is the baseline byte offset of a later line that starts the protected theorem suffix. All of `appendix.tex` is the protected restatement. This checks that each statement retains its own original bytes; it does not establish that the original theorem and restatement agree in meaning. The control and source files inspected by this helper are limited to 64 KiB each; build files use the build checker's limits. Serialize JSON records with `JSON.stringify(record, null, 2)` plus LF in UTF-8 without a BOM. Retain the boundary digest separately. Do not replace the approved patch or reuse an old build review to clear a failed check.
- If reviewed, add `renderReviews.baseline` and/or `renderReviews.candidate` with `outputSha256`, `tool` (name and version), `locator`, `result` (`no-clipping-observed` or `clipped-table`), and `note` (what was seen). Record a clipping finding only after inspecting the actual PDF, and only against those exact bytes. Omit an unperformed check; it reports `not-run` and remains open. A finding supplied against different or stale output bytes is not attached to the round. A targeted clipping check is not full visual, accessibility, or venue review.

The report separates the build, wording scope, statement preservation, and table observation. Changed inputs other than the one declared wording patch fail scope; changes to the protected theorem or appendix also fail the restatement check. A stale PDF or stale prior build review can fail while statement drift remains open independently. `recorded-checks-current` (exit 0) means the scoped declarations and byte checks agree; `blocked` (exit 1) keeps failed, missing, or unperformed checks open; exit 2 means invalid or unpinned evidence. None is an approval, proof of semantic equivalence, or release decision. Return scientific drift to the draft owner, restore or obtain approval for the exact changed statement, and recheck the newly built candidate.

### Synthetic exercise

In a source checkout, run `node --test test/research-submission-packaging/scientific-edit-build-boundary.test.mjs`. The default run uses fixture PDF bytes and recorded success, not a compiler or visual inspection. The optional test requires both `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFTOPPM`, set to trusted local executables by absolute path. It runs the first-party synthetic TeX inputs without shell escape or package installation, then checks a targeted raster sample from each one-page PDF. If either executable is not selected, the real builds and targeted raster checks are **not run**. Neither mode performs a manual whole-page inspection, accessibility testing, or an actual submission.

The common fixture compares a reviewed wording-only control with five independent variants: an unrelated figure edit, a dropped appendix upper bound, an appendix non-strict inequality made strict, a theorem quantifier changed from every to some, and a widened appendix premise. The separate output-substitution and stale-receipt checks leave the original round unchanged. In the optional test, only the figure-edited candidate should lose the right cell mark and outer rule of Table 1 on page 1; the left cell mark stays visible. The test samples the raster before recording that observation and prints the build-log and PDF digests for that pair.

<a id="scoped-accessibility-retest-cases"></a>

## Scoped accessibility retest cases

Compare the same checks at the same locations on two pinned builds. Keep source inspection, observed interaction, and untested scope separate. A newer build does not close a finding unless the relevant check passes again on that build.

### Fictional rain-gauge supplement

The source-only rehearsal compares three versions of a small, local HTML document. Each version has different bytes and its own SHA-256. All three use the same review plan. The check reads fixed source fragments; it does not render the document, run an accessibility scanner, or perform keyboard or assistive-technology tasks.

| WCAG 2.2 check and locator | Build A | Build B | Build C |
| --- | --- | --- | --- |
| 1.3.1 · `#title`, the visually styled main heading | Fail: marked as a paragraph | Pass: now an `h1`; resolved | Pass |
| 1.3.1 · `#daily`, declared direct subsection of `#readings` | Fail: marked `h4` under `h2` | Fail: remains open | Fail: remains open |
| 3.3.3 · `#range-error`, fixed invalid-input state with a known valid range | Pass: names the allowed range | Fail: says only “Invalid input”; introduced | Pass: restores the range; resolved for the copy check only |
| 2.1.1 · `#plot-data`, Tab to summary and Enter to reveal values | Not tested | Not tested | Not tested |
| 2.1.1 · `#apply`, Tab to Apply and Enter to submit | Not tested | Not tested | Not tested |
| 3.3.3 · `#range`, enter 8, find the correction, then retry with 7 | Not tested | Not tested | Not tested |
| 1.3.2 · `#annex`, read the note before the units | Not tested | Not tested | Not tested |
| 4.1.2 · `#plot-data`, separate fixture probe | Not run | Scanner error (injected for this exercise) | Not run |

These mappings are limited to the declared cases. A skipped heading level is not by itself a universal failure: here the plan identifies a specific parent and direct subsection that the markup should express. For the recovery copy, the valid input is known and the example inspects only the wording in the fixed error state. It does not verify that anyone can find the message or successfully retry.

A separate record-only example feeds the reconciler a modeled plot pass and a modeled Apply failure. These show how to keep keyboard receipts at distinct locators. Neither is an observed task result. In an actual review, record focus, activation, and the visible result for each task; if it was not performed, use `not-run`. Do not convert a scanner error into a clean result or treat a previously untested check as a proven regression.

### Record and retest

1. Freeze the baseline and candidate bytes and the `document-accessibility-plan`. Give each check a stable ID, method, criterion and exact locator. Bind each `document-accessibility-receipts` record to its build hash and the plan hash. Retain the baseline receipt digest independently.
2. From the skill bundle, run `node scripts/check-document-accessibility-retest.mjs CANDIDATE BASELINE PLAN BASELINE_RECEIPTS CURRENT_RECEIPTS RETAINED_PLAN_SHA256 RETAINED_BASELINE_RECEIPTS_SHA256`. `introduced` requires a prior pass on the declared check; `resolved` requires current passes at the same criterion and location on changed bytes. `carried` keeps the previous finding open. A same-size byte change still invalidates the old receipt. Collect fresh evidence instead of refreshing pins to reuse it.
3. For the scoped draft, use `node scripts/draft-accessibility-statement.mjs ARTIFACT PLAN RECEIPTS BRIEF RETAINED_BRIEF_SHA256`. Pin the artifact, plan and receipts in the brief and list the annex check explicitly as untested. For Build B, the draft names WCAG 2.2, the two source-level barriers at `#daily` and `#range-error`, and the untested annex at `#annex`. Keep the scanner error and other unperformed tasks visible as gaps. A changed build cannot reuse this statement's evidence.

This is a local disposition for named checks on named bytes. It makes no determination of legal applicability, overall conformance, or release readiness.

<a id="stale-manuscript-build-chain"></a>

## Check a staged manuscript build

Run this read-only check before deciding whether to promote a staged manifest. It joins a literature branch and a figures branch to one exact candidate, then checks both the audit receipts and the recorded build. Passing claim and citation receipts cannot make an earlier PDF current.

```text
node scripts/check-stale-manuscript-build-chain.mjs CANDIDATE_DIR RETAINED_CHAIN_SHA256
```

Run from the skill directory with a trusted, quiescent local stage. Retain the SHA-256 of the exact `chain.json` bytes separately. Do not recompute that expected pin from files you are trying to verify.

### Stage layout and pins

Use schema version `1` and generated UTF-8 JSON (`JSON.stringify(record, null, 2)` followed by LF). The checker reads the following fixed local paths; record content cannot select other paths or executables.

| File | Kind and bindings |
| --- | --- |
| `chain.json` | `stale-manuscript-build-chain`: `candidateSha256`, `checklistSha256`, `worklistSha256`, `logSha256`, `reviewSha256`. |
| `candidate.json` | `manuscript-chain-candidate`: `manifestSha256`, `requirementsSha256`, `literatureSha256`, `figuresSha256`. |
| `literature.json`, `figures.json` | `manuscript-chain-branch`: `id` is `literature` or `figures`, `name` is `references.tex` or `figure.tex`, respectively, and `sourceSha256` matches the exact `bibliography` or `asset` row in the build manifest. |
| `worklist.json` | `submission-review-worklist`: binds `candidateSha256` and `checklistSha256`; requires exactly `outline`, `packaging`, `claim`, and `citation`. Each recorded pass needs a candidate pin, checklist pin, result and evidence digest. |
| `checklist.json` | Exact checklist bytes bound by the chain and worklist. |
| `manifest.json`, `requirements.json`, `recorded.log`, `build-review.json`, `manuscript.pdf`, `inputs/` | The input manifest, requirements, normalized build log, retained build review, output and files for [manuscript build preflight](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-manuscript-build.mjs). Declare every expected TeX asset even when missing; otherwise the manifest does not represent the intended build. |

The [chain checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-stale-manuscript-build-chain.mjs) runs the existing [receipt checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-submission-receipts.mjs) and build preflight. If figure bytes drift under an unchanged candidate, the checker reopens outline and packaging. For a newly pinned candidate, all retained receipts for an earlier candidate are stale until reviewed again. Keep the failed build record, including its observed exit and diagnostics; do not reuse a previous PDF as the output of that attempt.

- Exit `0`, `recorded-chain-checks-current`: the build evidence and required receipts agree. This is not approval or promotion.
- Exit `1`, `blocked`: inspect `reviewChecks` for checks to reopen and `build.blockers` for missing inputs, failed builds, or stale outputs. Keep the last verified manifest outside the attempt directory and leave it untouched.
- Exit `2`: a pin, layout or record was invalid. Restore the exact evidence or stage a new, independently reviewed candidate.

The checker does not execute TeX, interpret checklist applicability, verify the substantive audit behind an evidence digest, or authorize submission. Its build check verifies the recorded relationship between inputs, log, review and PDF bytes. It does not prove that an untrusted producer actually ran the compiler.

<a id="synthetic-document-accessibility-observations"></a>

## Synthetic HTML accessibility observations

This exercise checks five exact revisions of a fictional research supplement. It reads static HTML source and calculates contrast from declared colors. It does not render the page, inspect a browser accessibility tree, or test keyboard or screen-reader use. It is not a WCAG conformance or release determination.

### Run locally

From the skill directory, use a trusted, preinstalled Node.js runtime. No dependencies, browser, or network are needed. The [observer](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-synthetic-document-accessibility-observations.mjs) accepts only the five built-in revision names and verifies their SHA-256 pins before scanning. It neither opens supplied files nor executes the HTML or embedded images.

```sh
node scripts/check-synthetic-document-accessibility-observations.mjs baseline
node scripts/check-synthetic-document-accessibility-observations.mjs revision
node scripts/check-synthetic-document-accessibility-observations.mjs structure
node scripts/check-synthetic-document-accessibility-observations.mjs corrected
node scripts/check-synthetic-document-accessibility-observations.mjs unsupported
```

The JSON reports the artifact digest, locators, observations, and coverage. Exit `1` means scoped findings, `2` means a scanner or invocation error, and `0` means no findings in the checks performed. Even with exit `0`, the two manual checks are `not-run` and excluded from tested coverage.

### What the source shows

| Check | Observation |
| --- | --- |
| Native button name (`4.1.2`, high) | The revision introduces one unnamed button at `#switch-view`: the baseline's text label is gone and there is no other source for a name in this fixture. |
| Native heading structure (`1.3.1` heuristic, medium) | The baseline jumps from `h1` to `h3` at `#results`; the revision changes it to `h2`. A skipped level is a structure-review signal, not by itself a conformance verdict. |
| Image alternatives (`1.1.1`, medium for the substantive omission) | Empty `alt` is appropriate for `#ornament`, which is decorative. For `#counts-plot`, “Plot” and its generic caption omit the figure's result: counts rise from 2 at dawn to 8 at dusk. The corrected fixture states that result in `alt`. This is a fixture-specific check, not a general test of alt-text quality. |
| Normal-text contrast (`1.4.3`, medium) | Baseline and revision measure **2.32:1** for `#aaaaaa` on `#ffffff` at `#sampling-note`, below the 4.5:1 threshold. The corrected pair (`#595959` on `#ffffff`) measures **7.00:1**. These ratios use the declared opaque sRGB colors, not rendered pixels or browser-computed styles. |

The `structure` fixture isolates the skipped heading and missing plot alternative. Those are its only findings; the decorative image produces none.

### Compare revisions without erasing gaps

Replaying the observations in the [retest checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-submission-packaging/scripts/check-document-accessibility-retest.mjs) with receipts bound to the exact HTML and plan yields one introduction (the button name) and one resolution (the heading); the plot alternative and contrast findings carry forward. The retest checker reconciles the receipts; it does not make those observations itself.

In the separate `unsupported` fixture, `currentColor` is outside the observer's limited color grammar. The contrast check records `scan-failed` and no measurement. That receipt blocks the retest and cannot resolve the earlier contrast finding. Keyboard and screen-reader use remain `not-run`, not passed, in every fixture. For a real submission, record those manual results separately on the exact export in the required environment.

<a id="two-round-render-review"></a>

## Two-round render review

A successful compile is not a layout pass. This local exercise measures two synthetic clipping markers on the exact PDF from each build, and rejects a later review that accidentally opens the earlier PDF. Keep the original and both build outputs in separate archive slots. Nothing here promotes a render or authorizes submission.

### Run the synthetic proof

From a source checkout with Node.js and explicitly installed MiKTeX `pdflatex` and Poppler `pdftoppm`, set `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFTOPPM` to their absolute executable paths, then run:

```text
node --test test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
```

Without either variable the command checks only CLI argument rejection; the compiler/rasterizer proof is reported **not run**. The proof compiles a fixed first-party source (same bytes for all three builds), once per isolated directory, with the package installer and TeX shell escape disabled. It captures the original, a wide first round, and a narrower second round. To retain the complete synthetic artifacts, set `AIO_TEST_RENDER_SCRATCH` to an absolute local scratch directory and `AIO_TEST_RETAIN_RENDER_EVIDENCE=1`. The test reports the new evidence directory. Otherwise it removes the temporary evidence after the run.

### Replay the evidence

From the skill bundle, use the checker against the **trusted, quiescent synthetic archive**, never arbitrary PDFs:

```text
node scripts/check-two-round-render-review.mjs EVIDENCE_DIR RETAINED_MANIFEST_SHA256 ABSOLUTE-PDFTOPPM
```

Retain the manifest SHA-256 outside the archive at freeze time. Do not refresh it in response to a mismatch. The evidence directory holds `review.json` (UTF-8 `JSON.stringify(record, null, 2)` plus LF, no BOM). Use `schemaVersion: 1`, `kind: "synthetic-two-round-render-review"`, `sourceSha256` for `paper.tex`, `claimSha256` for `claim.txt`, and `proposedClaimSha256` for `proposed-claim.txt` or `null` if no proposal. The `builds` array lists `original`, `round-1`, and `round-2` in that order. Each entry has `id`, `configurationSha256`, `logSha256`, and `pdfSha256` for the separate `<id>.tex`, `<id>.log`, and `<id>.pdf` files. Set `round-2-reviewed.pdf` to the exact bytes presented for the second review. Files must be regular files, nonempty, and at most 64 KiB.

The checker measures visible widths of the fixed red table and blue figure markers on page 1 at 72 dpi. The wide first round retains widths of 70 and 60 pixels; the narrower second round shows 45 and 40 pixels, respectively. Findings carry only the affected build ID and PDF digest. If the reviewed bytes are the first PDF, the checker reports the review digest mismatch and does not treat those bytes as the second render. The measurements on the archived second PDF remain separate evidence. In the scope variant, a proposed change from association to causation blocks the formatting-only review; the proposal is retained separately and is not compiled. Restore the original or first PDF by copying its archived bytes to a clean destination and checking its SHA-256 against the frozen manifest.

Exit 1 (`blocked`) reports clipping, a stale review PDF, or the rejected edit. Exit 2 (`invalid-evidence`) reports malformed, unreadable, or unpinned evidence, including a failed rasterizer. Exit 0 (`narrow-checks-current`) means no blocker was found within the synthetic check, not that a final PDF was verified. The checker is read-only and always withholds promotion.

Report general PDF layout inspection, manual visual review, accessibility, and venue compliance separately as not run unless you actually perform them. This proof does not authenticate compilation or reviewer authority, test arbitrary PDF geometry, or replace a fresh review for an actual manuscript.

<a id="venue-submission-evidence-gates"></a>

## Rehearse venue submission evidence gates

Use this offline exercise to decide whether a *specific* blinded package is ready for owner review. The venue, candidate, bibliography key map, and portal record are fictional. The portal record is a local JSON file, not a screenshot, a live field read, or a submission receipt.

1. **Freeze the inputs.** Record the venue edition and its required checks before review. Retain independent SHA-256 pins for the exact profile, manuscript, supplement, bibliography receipt, and mock portal record. In the exercise the profile is *Fictional Lantern Index*, edition `2031.1`. Treat any change to the pinned bytes as a new review input, even if only whitespace changed. Do not replace a pin to clear a mismatch. Keep the original and revised inputs distinct.
2. **Check the current bytes independently.** A clean byline does not clear a supplement. Compare the supplement's archive host with the identifying host in the profile, without visiting it. Extract citation occurrences from the current manuscript, retain their source-line mapping, and run the existing citation-key preflight against the pinned key-map receipt. Compare the manuscript title with the local mock portal title as a separate check; record both field locations and values on conflict. A failure in one check does not excuse skipping the others.
3. **Record failures separately from checks not run.** Bind each observed receipt to the candidate manifest and venue-profile digests and retain its evidence. The existing submission-receipts checker reports the absent PDF review as `missing`; the handoff reports it as **required, not checked**, not a failed inspection. Both observed failures and missing required evidence block readiness. Keep the check locations and the reason for any unrun check in the handoff.

| Check | Result on the planted candidate | Locators |
| --- | --- | --- |
| Blinding | Failed: the archive host identifies the fictional Copper Quill Group despite the anonymous byline. | `supplement.txt:2`, `venue.json#/identifyingArchive` |
| Citation keys | Failed: used key `FieldNotes` does not match retained key `FieldNote`. | `manuscript.txt:3`, `bibliography-receipt.json#/keyMap` |
| Portal title | Failed: local record says “Sorting Glass Lanterns”; manuscript says “Sorting Paper Lanterns.” | `mock-portal.json#/title`, `manuscript.txt:1` |
| Rendered PDF review | Required, not checked: no PDF was rendered or examined. | `venue.json#/required/3` (zero-based JSON array index) |

**Decision: not ready.** The separately pinned revision clears the three observed failures but still lacks the required rendered review. For a real handoff, perform the missing review against the exact corrected package and obtain the owner's decision separately. Neither an exercise pass nor a current receipt authorizes portal access or submission.

From the source checkout, run:

```text
node --test test/research-submission-packaging/venue-submission-evidence-gates.test.mjs
```

The replay uses only Node, the existing local checkers, and bounded text fixtures. Its host and citation extraction recognize only the fixture syntax. It does not check general anonymization, verify bibliographic metadata or claim support, inspect PDFs, validate real venue rules or portal state, or contact or submit to anything.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Check offline manuscript build and render evidence](references.md#offline-build-render-evidence)
- [Replay a compiled-manuscript preflight](references.md#compiled-manuscript-preflight)
- [Rehearse a dated PDF preflight](references.md#dated-pdf-preflight)
- [Held desk-card submission review](references.md#held-desk-card-review)
- [Local submission review replay](references.md#disclosure-conflict-and-bibliography-review)
- [Review a frozen submission candidate](references.md#frozen-candidate-review)
- [Rehearse a venue retarget and review build receipts](#retarget-format-receipts-and-build-scope)
- [Local manuscript packaging replay](references.md#offline-build-and-reader)
- [Rehearse held submission checks](references.md#fixture-output-and-submission-evidence)
- [native gy docx reference](references.md#native-gy-docx-reference)
- [Article reference replay](references.md#native-article-reference-diagnostics)
- [Rehearse a bilingual TeX build](references.md#native-bilingual-tex-preflight)
- [Check the page budget on the exact built PDF](references.md#native-pdf-page-budget)
- [Reinspect the exact manuscript candidate](references.md#native-observed-candidate-reinspection)
