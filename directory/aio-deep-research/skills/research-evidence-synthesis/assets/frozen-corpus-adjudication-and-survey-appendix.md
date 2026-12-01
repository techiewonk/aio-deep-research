# Offline synthesis evidence checks

These checks operate on supplied records. The replay uses fictional reading-room observations, service records, and toy reference editions. A matching pin demonstrates consistency within the replay, not the authenticity, relevance, or scientific quality of a source. Nothing here creates a clinical recommendation, verifies an external search, or records a human approval.

## Freeze the corpus and the rendered evidence

Supply a cutoff, a held title catalog, and indexed exports with exact work IDs, publication dates, and revision pins. `corpusCitationAudit` keeps post-cutoff records and cross-index revision disagreements out of the pool. Title queries produce cached suggestions within the import; exact-title and fuzzy suggestions never admit records on their own. Check each draft citation against both the pool pin and the work revision. An in-pool matching revision does not establish that the paper supports the claim.

Use `sealPacket` to bind rendered paragraphs to their source revisions, locators, excerpts, and dispositions. Record a contrary passage as contrary and a retrieval failure as failed, not as a negative finding. `auditPacket` reuses the existing source revision impact check over passage fingerprints, so a changed excerpt or source revision reopens only dependent claims. It blocks the old rendered packet while retaining the current contrary and failed records. An evidence-current result is not permission to publish.

## Preserve missingness and disagreements

- A version-1 `sessionManifest` declares required output IDs and includes the present outputs with SHA-256 over each JSON row array. A present, pinned `[]` is an empty output. A missing required output makes the session incomplete. Keep the imported decision as supplied, including `null`.
- `reconcileReferences` keeps labels with their original release, definition, locator, and pin. An uncovered pair is unknown; different vocabularies are not treated as equivalent. The existing unit conversion gate can withhold incompatible measurements; neither a unit match nor a reported label yields an action recommendation.
- `adjudicate` groups declared source lineage, keeps dated versions and attribution, and withholds claims based on unavailable revisions. It reuses scoped comparison to locate population differences. A shared cohort is not a second vote; opposite findings remain visible with an unresolved verdict.
- `mapNeeds` separates a documented missed referral (subgroup, care transition, and locator) from a passage that reports prevalence only. `scopedBrief` reports dated observations and missing source windows, names the directly opposing evidence in scope, and withholds a population-wide inference.

## Keep the appendix narrower than the working index

Use `surveyComparison` with a versioned paper catalog, subsection briefs, table field schema, and a declared profile. Keep every comparison in the internal index, including rows that cannot be published. Route unknown keys, unit mismatches, and missing mandatory located anchors to the responsible subsection. Leave full-text-only fields empty for abstract-only material. The draft crosswalk binds a supplied sentence to its comparison and paper revision; it does not verify the sentence's meaning. Appendix candidates include only unblocked rows and comparable units within each table. A missing table minimum, row-cap violation, blocked row, or stale sentence link holds the packet; candidate tables are then previews only.

From the repository checkout root, replay the shared fixture with `node --test test/research-evidence-synthesis/scripts/check-revision-bound-evidence-and-citation-admission.test.mjs`.
