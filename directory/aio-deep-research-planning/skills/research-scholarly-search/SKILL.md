---
name: research-scholarly-search
description: Design and record a replayable scholarly search, then reconcile recorded pages, exact result counts and known relevant identifiers without treating failed or skipped queries as zero results.
---

# Design and record a replayable scholarly search

## Required inputs

Approved question, search scope, indexed sources and known relevant papers. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Build controlled terms and synonyms.
2. test against known records.
3. preserve exact executed query, service, date, filters and hit count.
4. document restricted or missing coverage.

## Follow citations from a frozen seed list

Record why each seed was selected and pin its publication version. Decide which indexes, directions, rounds, and limits to use before expanding. Store each edge in the same orientation, `citing → cited`, even when discovered by searching forward. Attach the seed or frontier item, provider, capture date, and saved export locator. A citation edge is a discovery lead, not evidence that one work supports another.

Keep a separate attempt record for each seed, direction, and provider. Distinguish a completed expansion with no edges from access failure, partial pagination, or a branch you did not search. Reconcile repeated leads by exact identity using bibliography management, keeping all edge sources and unresolved version distinctions. Count a new lead once for screening, not once per edge. Record why each branch stopped; a round or budget limit is not exhaustive coverage. See the [synthetic edge handoff](references.md#citation-chain).

Use the [held citation-lead check](references.md#held-citation-leads) to reconcile multiple recorded routes to one held candidate with the exact reviewed bibliography, export, and receipt. A missing key or wrong revision blocks the handoff; a match is not evidence of scientific support.

The [held output-relationship handoff](references.md#held-output-relationship-handoff) retains distinct paper revisions, the published counterpart, and associated data when an authorized recorded fallback supplies metadata. A completed fallback does not close a gap in the primary index.

- [Replay a typed citation network](references-2.md#typed-citation-network-replay): keep citation direction, coupling, co-citation, and similarity distinct, and do not imply an unqueried frontier is empty.
- [Trace a two-round query expansion](references-2.md#two-round-query-lineage-replay): retain parent query and expansion reason, and keep unrun branches separate from observed zeroes.
- [Replay held harvest batches](references.md#held-harvest-tombstone-replay): preserve an expired cursor and prevent an overlapping batch from resurrecting a deleted record.
- [Replay a cross-index concept grid](references.md#cross-index-concept-grid-replay): bind two reviewed query translations to their held exports, reconcile duplicates, and distinguish an unavailable index from zero results.
- [Check held search scope and expansion](references.md#held-search-scope-expansion): preserve both origins for an exact duplicate and keep uncovered scenarios explicit until expansion is approved.
- [Replay a saved discovery cursor](references-2.md#resumable-discovery-replay): apply a held continuation only to the pinned incomplete feed, keep prior digest entries out of the new results, and reject relevance from another run.
- [Compare dated discovery captures](references.md#dated-discovery-delta): separate new and revised works, retain observed revision history, and expose incomplete feeds and denied enrichment.
- [Hand off a reviewed discovery note](references.md#discovery-enrichment-handoff): attach an exact-version excerpt and a supplied reviewed line only for the held work; keep a denied metadata-only hit visible without inferring a summary.
- [Reconcile fielded search intake](references.md#fielded-search-intake): keep exact query and version provenance, report duplicates and exclusions, and name a shortfall instead of adding filler.

- [Check a date-window export against a held paper](references.md#date-window-held-paper-replay): a successful direct lookup does not clear partial paging, and a saved PDF belongs only to its declared revision.
- [Reconcile a PMID search replay](references-2.md#pmid-branch-completeness): check abstract links and which branch found the unindexed sentinel; distinguish terminal zero from provider failure.

## Handoff

Search log and source worklist. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

The search can be replayed and omissions are distinguishable from no matches. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Check a recorded export

Run `node scripts/check-search-export.mjs assets/search-export.json`. The worklist has `schemaVersion: 1`, `kind: "search-export"`, `protocolRevision`, and `queries`. Each query includes distinct `id`, `provider`, exact `query`, `filters` (empty for none), `executedOn` (YYYY-MM-DD, or `null` if skipped), `status` (`complete`, `partial`, `failed`, or `skipped`), and a nonblank `reason` unless complete. Record `totalKind` (`exact`, `estimate`, or `unknown`), `reportedTotal` (`null` for unknown), `expectedIds`, and `pages`. Each page has `number`, `recordIds`, and boolean `hasMore`. For a failed or skipped attempt use no pages and an unknown total; record explicitly retained partial pages as partial.

When a provider expands or translates your query, keep the submitted `query` unchanged. Optionally add `providerTranslation` with `status: "captured"` and the exact provider-returned `query`, or with a `null` query and status `not-reported` (response had no translation), `unavailable` (could not check), or `not-applicable` (no provider translation to record). Omission remains `not-recorded`. Never reconstruct a translation and call it provider output. The receipt reports this status without exposing the query. Translation status does not change the separate page-coverage result.

A claimed complete export needs sequential page numbers, a verified terminal page, a matching exact total, no duplicate IDs, and all predeclared sentinel IDs. A true empty result still needs one terminal page with no records and an exact total of zero. A partial attempt, failed provider, omitted source, or approximate count is not a confirmed empty result. The helper prints counts and coded issues without echoing queries or record IDs. It exits nonzero if any search is incomplete. It does not contact providers or certify search quality, exhaustiveness, or record eligibility.

## Additional local fixture replays

See the [synthetic fixture index](references-2.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

## Additional held-record replays

- [held citation projection](references.md#held-citation-projection)

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
