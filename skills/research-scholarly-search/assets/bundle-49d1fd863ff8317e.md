# Held discovery and signal replay

Use the [local replay helpers](../scripts/check-bundle-49d1fd863ff8317e.mjs) with recorded, reviewed inputs. The source-checkout bundle tests use fictional holds only. From the checkout root, run `node --test test/bundle-49d1fd863ff8317e.test.mjs`. Nothing in this replay submits a query, verifies entitlement, or estimates a real provider's coverage.

## Replay an approved query grid

1. Record a grid revision (`id`), its concepts, and one reviewed `translations` entry per planned index. Preserve each exact query string. Add `language` and `kind` (`native` or `translated`) for bilingual coverage. Record the language of the query, not an inferred language of its hits. A planned string for an inaccessible index is not a submission.
2. Pass the grid, held attempts, and ordered selected IDs to `discoveryReceipt`. Each attempt declares the index, exact query, status, and rows. Use `held` for a complete recorded import, `partial` for held rows with a known missing portion, `failed` for an unsuccessful attempt, and `unsearched` for a planned index not run. Give a reason for noncomplete attempts. Failed and unsearched branches have no imported rows and unknown counts; they do not prove absence.
3. Retain each row's native ID. Merge only a shared reviewed identity **and** declared version. Keep unknown or different versions separate and report their ambiguity. If an alias has multiple distinct `aliasCandidates`, retain it separately and report the conflict instead of choosing a candidate. A provisional row is not a resolved identity. The raw count counts received rows; the unique count counts retained rows after exact merges. Per-index `newUniqueCount` depends on import order.
4. The retained ID is the JSON string for the first `[index, nativeId]` pair. Rank by distinct contributing indexes, breaking ties in import order; this is not a measure of relevance or evidence quality. Selection accepts exact retained IDs only and preserves their ranks, query bindings, and memberships. It cannot select from a failed export.

The garden fixture imports Square `sq-1`/`sq-2` and Brace `br-1`/`br-2`: four rows, three retained. `sq-1` and `br-1` are exact matches; `br-2` has no declared version and stays separate. Quartz failed independently with an unknown count. The two selected ranks are 1 (`sq-1`) and 3 (`br-2`). For the separate dialect replay, see the [reviewed transit concept grid](cross-index-concept-grid-replay.md), including its retained sentinel and inaccessible archive.

Use `compareSentinel` to compare two held query strings and whether their recorded IDs contain the expected sentinel. The toy PMID case deliberately changes the MeSH/free-text grouping; it is a replay of recorded outcomes, not a syntax evaluator or a live PubMed test.

## Keep dated signals separate

Pass planned channels, at most one dated snapshot per channel, and an optional isolated post and dated event to `signalLedger`. Normalize only within each observed channel (`matches / denominator`); retain both the date and denominator. In the fixture, the noticeboard records 4/20 and the bulletin 5/100. The gazette is unobserved, not zero. The isolated bulletin post is outside both denominators and provides no comparable time series. A nearby event date is preserved as context but does not establish causation.
