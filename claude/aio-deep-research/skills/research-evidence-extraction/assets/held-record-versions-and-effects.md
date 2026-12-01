# Reconcile held extraction records

Use this after the evidence-extraction skill has pinned permitted local captures and reviewed their exact text or table cells. These rules compare *structured transcriptions*, not source bytes; keep the existing evidence packet and its locators as the audit trail. Scope the comparison to the captured releases or pages. A structured receipt neither verifies a source statement nor establishes scientific support.

## Quantitative extraction ledger

Record reported and calculated values on separate rows even if they concern the same comparison. Retain the revision, outcome, group direction, measure and scale, and the exact locator for the reported value. For a calculation record all four counts and cell locators, the formula and the denominator definition. For a ratio of success proportions with cells `a,b` (group A success, other) and `c,d` (group B success, other), the raw A:B ratio is `(a/(a+b))/(c/(c+d))`. Zero or invalid denominators give no derived ratio; do not invent a continuity correction. On a denominator dispute, keep the calculation marked provisional, log the reason, and exclude the affected estimate from pooling until resolved. Eligibility for further review is not permission to pool: reconcile dependent estimates, scales, designs, and uncertainty first.

## Notice revisions and issue contents

For notices, capture the exact revision and field locator. A field can be stated, explicitly absent (requires an actual statement), or not reported in the checked section (use the section locator rather than inventing a sentence). Track supersession separately from the original field state: only an explicit replacement for the same field changes which entry is current. Preserve both revisions and their locators. A newer warning alone does not fill an older omission.

For issue contents, keep the snapshot revision, issue ID (or online-first collection), item locator, and stable article ID. Move an online-first item into a numbered issue only where the stable ID or a declared cross-reference matches; keep both sightings instead of deduplicating by title. Keep original-language text and translated notes in separate, labeled fields. A missing or unusable abstract is unavailable, not an empty abstract; use its source locator when one exists or the inspected item locator otherwise, and do not supply a translation or infer findings.

## Release-qualified catalog crosswalk

Within each held release, match exact accessions, declared aliases and any supplied namespace qualifier. Return the release and source locator for each candidate. Keep distinct IDs distinct even if names match or records are related. A secondary alias may map to a current accession where explicitly declared; a deprecated accession keeps its own status and may have a declared successor. A split or collision stays ambiguous with all alternatives, even if one looks more plausible; do not redirect an unknown accession by text similarity. Keep an explicit zero count separate from unavailable metadata. Report metadata only; this is not a payload lookup or domain-specific identity adjudication. The fictional catalog checks generic related IDs, not medicine salt/parent identity or indication fields; those checks remain open.

## Paged snapshot reconciliation

Compare like queries and pin each snapshot ID, query, expected pages and held page IDs. Missing pages make coverage partial; an unknown page inventory does not justify declaring coverage complete. Attach status changes to the same stable ID with before/after locators and preserve declared linked IDs. If a record is no longer seen, say whether it was not seen in partial or complete coverage; neither implies withdrawal. Keep each version of a recall notice and select the latest only from the captured revisions. Keep draft and final guidance as separate artifacts; a draft does not fill an unavailable final. Flag possible duplicate reports by the supplied matching clue without merging their IDs or counting confirmed cases. Reports alone do not establish causation or incidence.

From the checkout root, replay the fictional administrative and educational examples with `node --test test/research-evidence-extraction/scripts/check-held-record-versions-and-effects.test.mjs`. The replay exercises the structured comparison rules only. It does not use live records, establish authorization, or verify any real-world action or claim.
