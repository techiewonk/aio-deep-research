# Revisioned claim note index

## Revision history projections and opposition leads

Start from `null` on first import, otherwise supply the previous snapshot. An omitted note remains held. Each note has a unique revision ID, stable paper ID, source digest, relative Markdown waypoint, predecessor ID (or `null`) and held edges and claims. Preserve predecessor history for the same paper; reject branches and ambiguous current revisions. An existing revision ID may update its path, not its evidence. Save the returned snapshot as JSON only if permitted; projections are computed in memory, not written to disk.

Keep typed authored-by and discusses-construct edges with target IDs, locators and review status. Claims need a reviewed construct edge, declared proposition and polarity, verbatim excerpt and locator, and population, outcome, comparator and window. On query, filter by topic and optional author with reviewed edges only; show locators, revision and supersession. Return deterministic paper and construct views and changed view names (including for path moves); identical imports produce no changes. Opposite polarities across different papers only pair when proposition and all scope fields match exactly. This is a review lead, not an adjudication or real-world verification; superseded claims are historical, not separate current evidence.

A supplied pending queue replaces the old queue, while omission retains it. Keep queue IDs, topic, note and locator apart from grounded claims. See the [index replay](held-evidence-ledger-and-measurement-brief.md#refresh-and-query-a-revisioned-note-index); it does not scan files, read source bytes or dispatch work.
