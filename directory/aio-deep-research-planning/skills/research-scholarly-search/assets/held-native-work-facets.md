# Replay held native work facets

Use these local receipts for synthetic metadata. They do not query an index or fetch content.

## Pinned topic facet pages

Call `replayHeldTopicFacets({ bytes, sha256 })` with the independently recorded SHA-256 of the exact compact UTF-8 JSON bytes, including the final LF. The input is `{ branches: [{ id, pages }] }`, with up to four branches, two pages per branch, 100 rows per page, and 64 KiB total. A page has `{ number, cursor, nextCursor, rows }`. Start at page `1` with `cursor: null`, and bind a continuation to the previous page's `nextCursor` in the same branch. A last page with a non-null `nextCursor` is partial; its counts describe only received rows.

A row has `{ id, title, authors, doi, topics }` and optional boolean `open_access`. Each author has `{ id, display_name }`. Author identity uses the native ID, not the name. Keep the [access outcomes](held-typed-work-metadata.md#publication-indexing-and-attributed-access) distinct when mapping optional `open_access`. Repeated native work IDs must agree on mapped metadata; additional topics can appear on later pages. Count distinct native work IDs for the denominator and distinct `(work ID, topic)` pairs for memberships. One work in two named topics counts as one unique work and two memberships. Neither the counts nor the IDs are merged across branches.

The paper branch has two complete pages; the pigments branch has one observed membership and an outstanding cursor, not an exact final total.

See [the held page inputs](held-scholarly-coverage.md#access-fields-and-pagination).

## Author-year counts

`authorYearReceipt(branches)`: Give each branch an `id`, `authorId`, `authorName`, and one or two ordered `pages` (`number`, `cursor`, `nextCursor`, `rows`). Start at page 1 with `cursor: null`; the last page is terminal only if `nextCursor: null`. Rows carry work `id`, `title`, `publication_year`, `authors` (`id`, `display_name`), `doi` (nullable), and optional boolean `open_access`. A row must match its branch's author ID and name. Use the [held facet contract](#pinned-topic-facet-pages) for continuity and metadata, including unknown access. Year counts deduplicate by work ID within a branch; a partial branch exports observed counts and a pending cursor, but its exact counts stay `null`.

See [what the emitted fingerprints cover](held-publication-trends.md#comparable-indexed-year-pairs).
