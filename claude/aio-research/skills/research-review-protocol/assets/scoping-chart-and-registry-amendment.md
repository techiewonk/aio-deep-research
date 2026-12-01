# Scoping-review handoffs and extraction amendments

Use this offline exercise to check the structure of a scoping-review chart and preview extraction registry changes without saving them. The [bundle helper](../scripts/check-scoping-chart-and-registry-amendment.mjs) exports two pure functions. Run the examples from the repository root in a source checkout (Node.js, no additional dependencies):

```sh
node --test test/research-review-protocol/scripts/check-scoping-chart-and-registry-amendment.test.mjs
```

The existing protocol-to-screening handoff is separate: its checker can keep prior judgments pending when the protocol revision changes. It does not build scoping maps or edit extraction fields. The existing excerpt checker binds a source, locator, digest and span; it does not act as a field registry.

## Chart reports and reconcile reporting handoffs

1. Supply a Population–Concept–Context question as `pcc: { population, concept, context }`. Declare the `concepts` and `contexts` axes and supply the frozen `includedIds` separately from the `reports` rows. Each report has one `id`, `concept` and `context`; use explicit `null` for an unreported setting. This exercise counts reports, not unique studies, and does not support multi-axis assignment within one report.
2. Supply `checklist: { datedOn, items }` with an ISO calendar date and one declared disposition for every PRISMA-ScR item number (1–22). A `receipt` item names a `handoff` in the input `handoffs` inventory and gives the SHA-256 of its exact UTF-8 text. A `blocked` or `not-applicable` item gives a `reason` instead. The project reviewer determines applicability, records any omissions, and checks whether the cited artifact addresses the reporting item. A matching digest does not certify the content.
3. Run `chartScopingReview(input)`. It rejects missing, duplicate or extra report IDs and accepts exactly one chart row per inclusion. Empty declared cells are `corpus-gap` within the supplied corpus, not proof that evidence does not exist. Reports with unknown settings remain in a separate list and never fill a cell. Keep the checklist date, referenced revisions and explicit blockers with the chart.

The six-report fixture fills three cells across two contexts and leaves mobile-library checkout empty. The separate five-report fixture still leaves that cell empty: the checkout report with no setting goes in `unknown`. Both retain exact handoff receipts and declared reporting blockers; neither claims that screening, extraction or reporting appraisal was performed.

## Preview a revision-bound registry amendment

1. Freeze the UTF-8 JSON registry bytes (`schemaVersion: 1`, `categories`). A category has an `id`, named downstream `handoffs` and `fields`; each field has a stable `id` within its category, `labels` keyed by locale, and `detail`.
2. Freeze the UTF-8 JSON proposal bytes (`schemaVersion: 1`, `locale`, `operations`). Operations have unique `id`, a `category` and `fieldId`, and one of these forms: `kind: 'add'` with `labels` and `detail`; `kind: 'set-label'` with label `locale` and `value`; or `kind: 'set-detail'` with `value`. Propose additional edits as separate operations so they can be selected independently.
3. Pass both byte sequences to `previewRegistryAmendment(registryBytes, proposalBytes, review)` with a selection declaration containing `registrySha256`, `proposalSha256` and the `selectedIds`. If the registry bytes changed, obtain renewed review against that revision regardless of locale. A changed proposal invalidates its prior selection, too. Do not rewrite the declaration to make a stale selection appear current.
4. Inspect `delta`, `conflicts` and the declared downstream `handoffsToRevisit`. A collision with an existing field does not replace it; the preview can still include distinct selected additions. Existing IDs and unselected definitions are preserved. `beforeSha256` hashes the input bytes and `afterSha256` hashes the returned candidate bytes. Previews with accepted operations use two-space JSON plus a final newline; previews with no accepted operations preserve the original bytes.

A disclosure or approval for a real project is not part of this exercise. The selection is fixture data, not authentication or authorization. The helper does not load or update `fields.yaml`, persist a localized label or apply amendments to downstream artifacts. A real write-back remains outside this preview and requires separate authorized review and observation.
