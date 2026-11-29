# Replay revision verification on local fixtures

Use the [bundle checker](../scripts/check-bundle-089c6e7ecda701eb.mjs) with the bounded, original synthetic inputs below. It exports read-only functions; it does not read files, edit a source, invoke providers, or merge anything. Treat its outputs as fixture observations, not submission, peer review, scientific support, or release approval.

## Tutorial rename and corrective action

- Pin the demo filename and its content digest. Rename the fixture entry without changing its payload. Pass the old and current names and a page-text map to `staleDemoReferences`. The fixture references filenames as inline code or exact link targets; `Caption: ` and `Nav: ` identify their respective roles. Record the page, line, role, stale name and expected name. This is flag-only: compare every page digest with its prior pin, including the unrelated page with a similar filename. This check does not render media or rebuild a site.
- Pass process records with `id`, numeric `impact` and `occurrences`, `owner`, `proposed`, `nextBatch` and `checkOn` to `scheduleAudits`, along with the available reviewer IDs. Sort by impact, then recurrence. Record the rejected self-assignment and the substitute, batch and date; no substitute means the check stays pending. `checkNextBatch` expects an observation bound to that reviewer, batch and date with a nonempty list of actual and expected labels. A mismatch reopens a previously fixed finding. An absent, misbound or self-authored observation does not establish effectiveness. Reviewer IDs in this fixture are declarations, not authenticated identities.

## Manuscript checks on exact revisions

The fixture uses LF-delimited `### section-id` headings and single-line `[paragraph-id] text` paragraphs. IDs are stable and unique. `{cite:source-id}` marks a citation, and `Negative case: ` marks a paragraph that must be kept. This is not a general Markdown parser.

1. Retain `manuscriptLedger` from the reviewed source. Compare the exact merge candidate with `checkEditorialMerge`. A new H3 is an unreviewed section; a changed paragraph digest points to the reviewed section and paragraph and reports both digests. This is an editorial gate only.
2. Run `queueCadence` on the generated source with declared assembly origins keyed by paragraph ID. Its report pins the section tree and source digest, and identifies the fixture-specific `[[GENERATED HANDOFF]]` defect and its insertion origin. `input/output` is ordinary technical prose. Do not edit the input while scanning or reuse prior style evidence after the source changes; `styleEvidenceStatus` distinguishes stale, current-with-findings and current-pass.
3. Compare a proposed cleanup with `checkCleanup`. Keep citations at their original section, paragraph and within-paragraph position. Preserve the sole negative case. The fixture removes two repeated caveats and separately verifies retention of the unique boundary condition. A citation relocation and deletion of the negative case each reject the cleanup on their own.

## Requirement-to-evidence crosswalk

Keep a separate list of requirements: requirement ID, stable gap ID, closure-check ID, and explicit key/value assertions. Compare it with the exact protocol JSON text using `crosswalk`. Record matching fields and classify all, some or no matches as evidenced, partial or absent. Preserve the prior rows across a revision. A former gap stays open even if all required fields now exist, unless a passing replay is bound to the exact revision digest and the same gap and check IDs. Run the checks before supplying receipts; the crosswalk matches receipt fields but does not authenticate or execute a receipt.
