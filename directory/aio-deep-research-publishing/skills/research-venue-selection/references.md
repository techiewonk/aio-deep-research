# research-venue-selection references

Worked examples and method guides for the research-venue-selection skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="evidence-backed-venue-shortlist"></a>

## Evidence-backed venue shortlist

Use this worksheet before freezing the submission checklist. Start with the shared fit method, then apply either the baseline eligibility rules or the pinned-worklist gates. Keep fit, eligibility, and permission to act separate.

### Collect and rank fit evidence

1. Set the review date and the start of the recent-publication window before reviewing the archive. Use the same audience, article type, contribution labels, and date window for all candidates. For a pinned worklist, also freeze the design elements already in the manuscript and the hard constraints: access model, budget and currency, and any mandatory independent legitimacy, index, or article-type design evidence.
2. Capture dated snapshots of the applicable article policy and of legitimacy and indexing separately. Keep the review date separate from the source revision and lookup date. A missing or unlocated index record is **unknown**; reserve **not listed** for a recorded check of the index itself. Neither confirms indexing. Use the selected policy revision, not a prior package, to plan changes.
3. Cite each matched publication with its ID, title, date, exact archive locator, and revision. Count distinct matches for the same article type and contribution, and count recent matches separately. For a pinned worklist, deduplicate located records by canonical publication ID, not hit or query ID. Set aside IDs with conflicting venue, date, type, or contribution; report distinct counts by venue separately from fit matches. Unlocated or mismatched papers do not strengthen fit. In the baseline, fit remains conditional with only older comparators or none.
4. Apply the route's gates before ranking by recent matches, then by all matched papers. Let no count override a failed gate. Preserve ties after the applicable comparisons. Give a concrete fallback package change when first and second places are unambiguous (for example, move the sensitivity analysis to Supplement S1). If the fallback is selected, recheck its policy and derive a fresh checklist before preparing the package.

#### Baseline eligibility

The baseline requires confirmed legitimacy and indexing, a policy matching the intended audience and article type, a concrete package change, and one sourced adverse fact per finalist. It has no rework tie-breaker.

#### Shortlist from a pinned worklist

- For each candidate, identify the nearest located match and state what the manuscript adds. Report any sourced design rule for the article type and any design element the manuscript lacks separately. A hunch about editorial preferences is neither a design rule nor a known editorial chance. If `requireDesignRule` is set, a missing rule blocks action.
- Check official scope and access model, fee, and submission intake using separately pinned records. An absent fee is unknown, not zero; apply a cost cap only with a fee in comparable currency, never a guessed conversion. If independent legitimacy is required, use a dated source from an issuer distinct from the official scope and fee sources.
- For each required index, retain the exact edition, lookup date, and locator. Conflicting edition results remain unresolved and do not pass the gate. Explain fit from located papers, not index membership, and do not convert a directory listing into index evidence.
- After the two fit counts, break ties by lower estimated package rework, retaining equal ranks when all three criteria tie. Confirmed closed intake blocks the candidate. Unverified intake is not a pass, but can leave an otherwise viable candidate eligible as a conditional fallback. Only confirmed accepting intake with no blocking or unresolved requirements makes a candidate actionable. Here **actionable** means eligible to prepare against the supplied snapshot, not authorized to submit.

### Keep metrics out of the fit ranking

Retain the original metric label, value, provider, field, reporting period and citation window with the source locator, revision and check date. A shared label such as `impact` does not make values interchangeable. Present different windows separately and do not compare their values directly. This worksheet also blocks direct comparisons across differing providers, fields, reporting periods or labels; even matching dimensions are not proof that a provider's method was unchanged. Report metric context separately from the recommendation. Metrics do not affect fit or eligibility in either route.

### Offline helper

The companion [shortlist and metric helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-venue-selection/scripts/check-evidence-backed-venue-shortlist.mjs) takes in-memory local records. It has no provider, search, file or submission integration. Use these inputs:

- `buildShortlist({ asOf, recentFrom, audience, articleType, contribution, venues, articles })`: use `YYYY-MM-DD` dates and unique record IDs within each list. Each venue has `id`, `legitimacy` and `indexing` evidence with a `state` (`confirmed`, or `not-listed` for indexing), `policy` with `audience`, `articleType` and `packageChange`, and `adverse` with `fact`. Pass absent evidence as `null`. Each article has `id`, `venueId`, `title`, `publishedOn`, `articleType` and `contribution`. Dated evidence records and article rows also carry `source` (a locator), `revision` and `checkedOn`. The result separates ranked and excluded venues and includes the recommendation and fallback change, if any.
- `compareMetrics(metrics, asOf)`: each row has a unique `id`, `label`, numeric `value`, `provider`, `field`, `period`, `window`, `source`, `revision` and `checkedOn`. The result retains the inputs and lists the differing dimensions for each pair. Missing metric provenance blocks the comparison.

The baseline helper checks evidence metadata and applies the baseline rules; it does not open the cited records, authenticate their contents, establish current venue policies, or grant permission. The baseline acceptance cases use fictional library-venue records.

#### Pinned-worklist helper

The separate [worklist and preflight helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-venue-selection/scripts/check-venue-fit-policy-and-access-evidence.mjs) exports `assessVenues`, `countSimilar`, and `indexEvidence`. It reuses the baseline match counts and metric comparisons, not the baseline eligibility or ranking. The caller supplies the comparator list, selects the nearest match, and describes the contribution delta and package rework. The helper checks that the match and descriptions are supplied and that the match belongs to the candidate's matching records; it does not judge scientific merit.

Pins for the extension carry `source`, `revision`, and `checkedOn` (`YYYY-MM-DD`). Official and independent evidence rows also identify their record `kind` and `subject`. The extension's records are not the baseline helper's input schema.

From the checkout root, run `node --test test/research-venue-selection/scripts/check-venue-fit-policy-and-access-evidence.test.mjs` to replay fictional economics notes on library lending and in-memory policy records. All fixture locators are local record identifiers. Neither helper fetches evidence, checks live venue status, authenticates licenses, deploys checklists, posts deposits, or submits manuscripts.

#### Preprint deposit preflight

Use `comparePreprints` on a pinned planned-journal record and two pinned server policies. Keep a separate preflight receipt for each server. Compare the server's stated license, moderation, version/update behavior, and anonymity with the journal's explicit allowed values for the planned article track. Record all four dimensions even if one already blocks the option. An explicit conflict blocks the option; absent pins or policy silence leave compatibility unverified unless a conflict already blocks it. The helper returns `upload: false` even if all supplied rules are compatible.

#### Directory and article records

Use `accessEvidence` to join a pinned directory record by ISSN and venue ID and pinned article metadata by article ID, ISSN, and venue ID. Report directory inclusion, the article's own access label, actual access, and the official charge separately. Actual access remains unverified in this metadata-only helper. A missing fee remains null/unknown; a dated official zero is different. Do not infer successful retrieval or issue a venue-quality verdict. This is a local export route, not a live directory API.

#### Versioned requirements profile

Use `reviseRequirements` on two supplied revisions for the same venue and article type. Identify the current revision explicitly by passing it as `newProfile`. Keep both profiles and their rule locators, mark the old checklist stale, and derive fresh abstract and declaration checks from the current revision. Record the actual draft's abstract word count. A declaration check needs a located passage in the manuscript, not a cover-page field or submission form entry. The helper checks for a passage, not its sufficiency. This profile comparison does not replace the existing checklist/receipt digest handoff or make any deployment or submission changes.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Evidence-backed venue shortlist](#collect-and-rank-fit-evidence): baseline fit, eligibility, and metric provenance.
- [Pinned worklist and preflight](#pinned-worklist-helper): worklist gates, preprint compatibility, directory and article records, and versioned requirements.
