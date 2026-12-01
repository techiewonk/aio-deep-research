---
name: research-evidence-index
description: Index reviewed local evidence links by project and revision. Use for historical claim lookup, reviewed aliases, conflicting evidence, or checking missing and superseded lineage links.
---

# Query a versioned local evidence index

## Required inputs

Use a held snapshot with an independently retained SHA-256, one project, an explicit as-of date, and either an exact subject ID and revision or an explicitly reviewed alias. An update needs its own held bytes and pin. Use the [local replay](references.md#snapshot-replay) to confirm the record contract.

## Method

1. Freeze the project, identity, revision, asserted and effective dates, and exact evidence locators. Keep original source, derivative, run, conjecture, and proof records distinct. Use a reviewed alias only when the exact mapping applies to the query date.
2. Preview a held update without overwriting the earlier snapshot. Keep contradictory links and their sources; do not infer a resolution from the new entry. Preserve immutable history and state supersession explicitly.
3. Query the selected project and cutoff. Review located links, superseded links, and quarantined findings separately. An unknown subject, a cutoff outside coverage, and a valid empty result are different outcomes.

## Handoff

Pass the selected project, exact query, snapshot digest, result digest and retained source locators. Route unsupported, orphaned, or stale links back to the owner who supplied the record. Claim audit owns support judgments, extraction owns the locator, and theory and proof reviews own interpretation and proof.

## Acceptance check

An independent replay returns the same result for the same exact snapshot and query. Conflicting links remain distinct, an orphan cannot enter located results, and a similarly named record in another project is not returned. A matching digest or located relationship does not authenticate a review, prove a claim, grant access, or authorize publication.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
