# Rehearse a venue retarget and review build receipts

Use this companion to `research-submission-packaging` for small, fictional records. The exercise stages a minimal retarget in memory and reconciles declared format and build receipts. It does not build or inspect documents or perform submission, delivery, or approval actions.

From the source checkout, run the shared acceptance test:

```sh
node --test test/research-submission-packaging/scripts/check-retarget-format-receipts-and-build-scope.test.mjs
```

## Freeze the old package, then stage a separate draft

Follow the [frozen candidate review](frozen-candidate-review.md#review-the-candidate-and-its-inputs) before calling `reviewRetarget` from `scripts/check-retarget-format-receipts-and-build-scope.mjs`. Pass retained and proposed manuscript `Buffer`s, the independently retained SHA-256 for the prior bytes, and a retarget plan. Use version 1 UTF-8 JSON (two-space indentation and final LF). The manuscript record contains `title`, `results`, `bibliography`, `acknowledgment`, and `sections`. Each section has a stable `id`, a stable cross-reference `label`, `body`, and a `numberedRefs` inventory of hard-coded `{target, number}` references. Numbered references not inventoried are not checked.

The plan contains the new `title`, a complete `sectionOrder` by ID, a `maxPages` rule, `blind`, the known synthetic `identifyingMarker`, and `priorConcerns`. The companion produces new bytes with only the requested title and section order changed. It compares the proposal with those bytes' parsed record, flags results and bibliography changes separately, and reports hard-coded references whose targets now have different ordinals. The checker leaves the retained bytes, stable labels and inventoried references untouched. A known identifying acknowledgment in the source blocks a blind candidate. This does not inspect the candidate PDF; visible and hidden output surfaces still need an exact-candidate anonymity review. For the page limit, use the [exact-output scope check](offline-build-render-evidence.md#reject-stale-evidence-and-count-the-right-pages); the retarget plan alone does not measure pages.

For a separate held letter, the plan supplies `editorRole`, `venue`, a one-line `contribution`, `fit`, `pendingDeclaration`, and `approvalOwner`. Use a fictional editorial role, not personal contact information. Trace contribution and fit to reviewed inputs before drafting; this helper only repeats the supplied wording and returns digest bindings to the staged manuscript and plan. It marks the coauthor declaration and owner decision pending; it does not turn prior concerns into resolved items, accept a declaration, or send the letter. On revision, retain the prior draft and reconsider contribution, fit, declarations, and approval for the new bytes.

## Keep each output and each check independent

- **Format matrix**: Apply the [independent format review](frozen-candidate-review.md#keep-independent-observations-in-the-handoff). `reviewFormatMatrix` takes the frozen `sourceBytes` and `sourceSha256`, distinct `requiredFormats` drawn from `html`, `pdf`, and `docx`, and one attempt at most per format. An attempt supplies `outputBytes`, a `renderer` name/version label, and a `receipt` with `sourceSha256`, `outputSha256`, and `findings` (`kind`, `locator`). The replay distinguishes `not-run`, `stale`, and a DOCX-only `recorded-failure`. `no-recorded-findings` is not a pass from this checker. It hashes the bytes, does not recognize formats, and sets `observed: false`.
- **Logged build**: continue to use `node skills/research-submission-packaging/scripts/check-manuscript-build.mjs INPUT_DIR MANIFEST REQUIREMENTS LOG OUTPUT REVIEW RETAINED_REVIEW_SHA256` for the existing input/log/output binding and distinct citation, reference, and warning diagnostics. Follow the [pinned build and reinspection checks](offline-build-render-evidence.md#compile-and-inspect-only-when-the-local-tools-are-authorized-and-available).
- **Declared page and include scope**: The [stale-input and page-scope checks](offline-build-render-evidence.md#reject-stale-evidence-and-count-the-right-pages) describe what actual build evidence must show. To replay declarations only, call `reviewBuildScope` with `maxPages`, `totalPages`, exhaustive contiguous `segments` (`first`, `last`, `kind` of `main`, `appendix`, or `bibliography`), and the explicitly `exempt` non-main kinds. Supply `currentIncludeBytes` and `builds` with an ID, `includeSha256`, and `outputSha256` for each distinct recorded build. The result compares current include bytes to each declaration and counts eligible declared pages independently. It does not measure a PDF, validate the declared page boundaries, or infer what a native build actually consumed.
- **Declared thesis profile**: The same scope check can compare an explicitly selected `profile` and a `thesis` inventory. Both name `classId`, `frontMatterNumbering`, `chapterNumbering`, and `bibliographyMode`. The profile lists `requiredFrontMatter`; the inventory lists `frontMatter`, `labels`, and `references`, the last two with `id` and `locator` pairs. It can flag a numbering leak, bibliography-mode mismatch, missing front matter, duplicate label, and unresolved reference independently. It does not select a class, parse TeX, verify visually printed numbers, or determine compliance with a standard. For actual profile, blind-mode, log, and glyph evidence, use the [local build checks](offline-build-render-evidence.md#compile-and-inspect-only-when-the-local-tools-are-authorized-and-available).

For existing first-party fixture coverage, use the owner's checkout commands below. Any native case requires its existing explicit local opt-in and dependencies. Do not install tools in this rehearsal or use user-supplied TeX. A skipped native case supplies no observation for this packet.

```sh
node --test test/research-submission-packaging/assets/held-cover-letter-evidence.test.mjs test/research-submission-packaging/venue-submission-evidence-gates.test.mjs
node --test test/research-submission-packaging/scripts/check-manuscript-build.test.mjs test/research-submission-packaging/scripts/check-stale-manuscript-build-chain.test.mjs
node --test test/research-submission-packaging/anonymous-scoped-build.test.mjs test/research-submission-packaging/scripts/check-two-round-render-review.test.mjs
node --test test/research-submission-packaging/multilingual-build-glyph-and-citation.test.mjs test/research-submission-packaging/bilingual-document-render-fidelity.test.mjs
```

## Evidence still needed

The shared test deliberately uses opaque placeholder bytes and declared diagnostics rather than native output. The clean three-format render matrix remains open, as do exact PDF acknowledgment and page count observation, stale-versus-rebuilt visual comparisons, pinned bilingual build variations, actual paper/slide and bibliography builds, and output-side mixed-script/table/citation/equation checks. Source and inventory checks do not substitute for any of these. Where native output is available later, record separate source/output digests, renderer and fonts, precise locations and method, and untested scope. Text extraction, structural inspection, and visual inspection are different methods; none implies accessibility, human review, scientific support, or authorization.
