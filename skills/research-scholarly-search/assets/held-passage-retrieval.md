# Replay scoped held passages

Use fictional, locally supplied passage records. This replay does not extract native PDF text, interpret images or grant access.

## Scoped literal passage replay

Give the [fixture checker](../scripts/check-notebook-retrieval-translation-and-screening-exports.mjs) pre-extracted passage rows with stable notebook IDs, sections, versions and exact locators. A missing PDF has `passages: null`. The snapshot hashes the corpus ID, version and ordered passage rows; retrieval applies the scope before matching passage text. The query is a case-sensitive literal. Rank by non-overlapping occurrence count and break ties by passage ID. Expected hit coverage is measured against declared passage IDs, not all relevant literature.

The north `results` scope at `v2` contains two parsed-PDF rows and one missing PDF. The exact phrase returns only `pdf-a` (`p-a`, page 2); the appendix has the same phrase, but its hit is excluded. The separate north `notes` scope yields the note and figure-caption derivative, excludes `p-old` at `v1`, and recovers both declared expected hits. The identically titled south notebook has its own source rows.

A nonblank search for `cardboard boats` returns `checked-zero` in the available south scope but `index-unavailable` if there is no index. The same query in the north results scope gives `partial-zero` because a PDF is missing. A blank query is invalid, not a zero-result search.

## Verbatim clause receipts

Answer checks attach exact source locators to verbatim fixture statements; a missing clause blocks the combined answer even when another clause is present. Rank does not establish support.

A literal fixture match does not establish entailment. For native extraction, use the separate [criterion-ordered PDF checks](native-search-page-evidence.md#check-the-handoff-in-criterion-order).
