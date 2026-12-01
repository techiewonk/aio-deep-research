# Local novelty evidence records

Run the shared fictional paper-tab fixture from the source checkout root:

```sh
node --test test/research-novelty-challenge/local-novelty-evidence-records.test.mjs
```

The companion module `scripts/check-local-novelty-evidence-records.mjs` takes supplied records only. It does not retrieve documents, infer judgments from prose, or establish completeness. A passage pin is SHA-256 of the exact UTF-8 passage, not a digest of the whole document. Keep source access and evidence locators explicit. The checkout fixture supplies examples of each input shape.

## Contributions and revisions

- `reviewContributions({ asOf, claims, citations, comparisons })` extends the claim ledger with canonical work IDs, declared earlier/concurrent timing, separate overlap and delta, and a distinct identification concern. Only full-text comparisons with a pinned passage are classified by the existing ledger; abstract-only and unavailable comparisons retain unknown overlap. A located earlier duplicate can support a proposed narrowing of the affected revision, not an applied change. The TSV escapes backslashes, tabs and newlines. Three citations to two works leave a one-work shortfall; an absent second judgment is unperformed, not agreement. A current synthetic receipt is not proof that an actual reviewer was independent.
- `compareCandidateReceipts(candidates)` checks the candidate ID, ordered scope tuple (`question`, `population`, `mechanism`, `evaluation`), closest-work ID, passage pin and locator. A material pivot requires a fresh comparison. If the closest work is inaccessible, the comparison stays unverified. A receipt from the original author is not independent; different labels do not prove independence. None of the receipt states confers a novelty verdict.

## Local disclosure and patent evidence

- `mapDisclosure(input)` extends the local inventory with explicit embodiment-to-feature and figure-label links. List needed features in `core`, optional features with their `requires` in `variants`, then give each embodiment `featureIds` and `labelIds`. Drawing elements record `featureId`, optional `dependencyIds`, a locator and a source ID. Missing dependencies and unsourced labels are distinct findings. `fixtureClearedIds` tests an ID-only filter for resolved items and cleared dependencies, not permission; without it there are no candidates. The complete record stays local and external disclosure remains unauthorized.
- `registerWithUnresolvedPriority(input, unresolved)` runs the existing patent register on resolved publications and preserves ambiguous typed IDs with the reason and pinned export passage outside the resolved counts. Title is not a grouping key. The existing numbered-claim map is exercised unchanged: record matches against an exact typed publication and claim number, and leave unmatched rows unresolved. Classification gaps and directed patent-to-paper references remain visible. No legal applicability or clearance is assessed.

## Gap and positioning review

- `assessGapOptions(options)` records a scope, target measure, search trace or index limitation, the evidence that could narrow the gap, and observations grouped by role. An eligible, located exact counterexample closes an absence claim, not a replication requirement; incompatible measures route to reconciliation. Keep an incomplete coverage cell separate from positive evidence of a measurement need. Abstract-only observations have lower confidence and cannot close a gap. `rankGapEntries(options)` counts distinct supplied validation datasets alongside publication volume and ranks remaining entries by that dataset count. Distinct IDs do not by themselves establish independent validation.
- `reviewPositioning(input)` compares supplied rendered citation keys with the bibliography and keeps a missing comparator separate from a bad key. Record both exact locators, each comparator's contribution and the include/exclude rationale. A narrowing proposal must name the new scope and how it would reconcile the introduction; the review requires at least two located, included counterexamples for that proposal. It does not edit the draft or establish a new gap.
