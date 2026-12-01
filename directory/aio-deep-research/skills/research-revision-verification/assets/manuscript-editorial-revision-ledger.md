# Review stable manuscript IDs

Use one stable-ID dialect for the merge, cadence, and cleanup checks. These fictional checks do not authorize a patch, submission, or release.

## Stable ID editorial ledger

The fixture uses LF-delimited `### section-id` headings and single-line `[paragraph-id] text` paragraphs. IDs are stable and unique. `{cite:source-id}` marks a citation, and `Negative case: ` marks a paragraph that must be kept. This is not a general Markdown parser.

1. Retain `manuscriptLedger` from the reviewed source. Compare the exact merge candidate with `checkEditorialMerge`. A new H3 is an unreviewed section; a changed paragraph digest points to the reviewed section and paragraph and reports both digests. This is an editorial gate only.
2. Run `queueCadence` on the generated source with declared assembly origins keyed by paragraph ID. Its report pins the section tree and source digest, and identifies the fixture-specific `[[GENERATED HANDOFF]]` defect and its insertion origin. `input/output` is ordinary technical prose. Do not edit the input while scanning or reuse prior style evidence after the source changes; `styleEvidenceStatus` distinguishes stale, current-with-findings and current-pass.
3. Compare a proposed cleanup with `checkCleanup`. Keep citations at their original section, paragraph and within-paragraph position. Preserve the sole negative case. The fixture removes two repeated caveats and separately verifies retention of the unique boundary condition. A citation relocation and deletion of the negative case each reject the cleanup on their own.
