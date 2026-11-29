# Evidence-backed venue shortlist

Use this worksheet before freezing the submission checklist. Keep evidence that a venue is legitimate separate from evidence that it appears in the required index. A missing or unlocated index record is **unknown**; reserve **not listed** for a recorded check of the index itself. Neither state qualifies as confirmed indexing.

## Collect and rank fit evidence

1. Record the review date, manuscript audience, article type and contribution. Set the start of the recent-publication window before reviewing the archive. Use the same labels and date window for all candidates.
2. For each venue, capture dated source snapshots for legitimacy, indexing and the applicable article policy. Record one sourced adverse fact per finalist and the concrete package change required by that venue. Use the selected policy revision rather than changes copied from a prior package.
3. Cite each matched publication with its ID, title, date and exact archive locator and revision. Count unique matches for the same article type and contribution, and separately count recent matches. Keep fit conditional when only older comparators (or no comparators) are located. A mismatched or unlocated article does not increase confidence.
4. In this worksheet, eligibility requires confirmed legitimacy and indexing, a policy matching the intended audience and article type, a package change, and a sourced adverse fact. Rank eligible venues by recent matches, then by all matches. Leave ties unresolved. Record the fallback's package change when first and second places are unambiguous. A fallback is not a submission authorization; recheck its policy and derive a fresh checklist if selected.

## Keep metrics out of the fit ranking

Retain the original metric label, value, provider, field, reporting period and citation window with the source locator, revision and check date. A shared label such as `impact` does not make values interchangeable. Present different windows separately and do not compare their values directly. This worksheet also blocks direct comparisons across differing providers, fields, reporting periods or labels; even matching dimensions are not proof that a provider's method was unchanged. Report metric context separately from the recommendation.

## Offline helper

The companion [shortlist and metric helper](../scripts/check-fragment-0de385d156c4b03a.mjs) takes in-memory local records. It has no provider, search, file or submission integration. Use these inputs:

- `buildShortlist({ asOf, recentFrom, audience, articleType, contribution, venues, articles })`: use `YYYY-MM-DD` dates and unique record IDs within each list. Each venue has `id`, `legitimacy` and `indexing` evidence with a `state` (`confirmed`, or `not-listed` for indexing), `policy` with `audience`, `articleType` and `packageChange`, and `adverse` with `fact`. Pass absent evidence as `null`. Each article has `id`, `venueId`, `title`, `publishedOn`, `articleType` and `contribution`. Dated evidence records and article rows also carry `source` (a locator), `revision` and `checkedOn`. The result separates ranked and excluded venues and includes the recommendation and fallback change, if any.
- `compareMetrics(metrics, asOf)`: each row has a unique `id`, `label`, numeric `value`, `provider`, `field`, `period`, `window`, `source`, `revision` and `checkedOn`. The result retains the inputs and lists the differing dimensions for each pair. Missing metric provenance blocks the comparison.

The helper checks evidence metadata and applies the worksheet rules; it does not open the cited records, authenticate their contents, establish current venue policies or grant permission. The offline acceptance cases use only fictional library-venue records.
