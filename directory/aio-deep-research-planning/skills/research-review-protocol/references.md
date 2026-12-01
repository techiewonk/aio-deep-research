# research-review-protocol references

Worked examples and method guides for the research-review-protocol skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="protocol-readiness-and-registry-crosswalk"></a>

## Local review protocol exercises

From the checkout root, run the shared fixture with Node.js (no added dependencies):

```sh
node --test test/research-review-protocol/protocol-readiness-and-registry-crosswalk.test.mjs
```

The [local helpers](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-review-protocol/scripts/check-protocol-readiness-and-registry-crosswalk.mjs) return previews from supplied inputs. They do not search, submit, save changes, judge scientific validity, or grant approval. All fixture records and decisions are fictional. Review each output with its input revisions; do not mark the review complete on the strength of these checks.

### Draft a registry crosswalk

Pass `draftRegistryCrosswalk` the frozen UTF-8 JSON protocol and field-list bytes. The protocol carries `picos` and optional `contact`; the field list has `datedOn`, a `declaredOwner`, and ordered `fields` drawn from population, intervention, comparator, outcome, design, contact, plannedStart and plannedEnd. This is an owner-supplied list, not an authoritative or current registry schema. Retain both byte digests.

Supply any date declarations separately, keyed by `plannedStart` or `plannedEnd`. Each has a calendar `value`, `sourceRef`, and `disposition` (`proposed` or `owner-confirmed`). The confirmed state also requires matching `declaredOwner` metadata; it records the declaration, not verified identity. Missing contact and absent dates are flagged, unmapped PICOS values remain unknown, and a proposal remains unresolved even when the other date has a separate confirmation. Any open field leaves the draft incomplete. There is no submission path.

### Sketch the scope and outline before evidence work

`titleScopeSketch(title)` handles the literal fixture form “Intervention for condition in population.” It anchors only those three substrings with zero-based, end-exclusive character positions (JavaScript UTF-16 code units). It is not a general title parser. Other forms can be documented manually using literal title spans. Leave comparator, measured outcome and design unknown; the condition is not an outcome measure. The sketch cannot unlock screening.

`provisionalOutline(topic, studies)` returns setting, findings and limitations slots, with explicit holes in empty slots. Pass no study records for a topic-only scaffold, or supply distinct `{id, title, supports}` rows, where `supports` lists the slots covered by the supplied evidence. Only these supplied references may appear. Coverage labels are declarations, not validated findings; the outline remains provisional in both cases.

### Check synthesis feasibility without equating coverage and evidence

Call `synthesisFeasibility` with separate trial and review logs (`kind: 'trial'` and `'review'`) and the target comparison key. Each log carries its `searches`: dated index and query records with a status of `searched` or `inaccessible`. A searched entry lists supplied primary report links (`reportId`, `studyId`, `comparisonKey`); the review route can point back to the same primary reports. A review is not itself a comparable primary study. Use a key representing the intended population, contrast, outcome, time point and design, or `null` for unknown comparability.

Retain all index attempts, including inaccessible ones. Reconcile exact repeated reports by report ID; stop for conflicting links rather than choosing a winner. Count distinct studies after reconciling reports, and count a study as comparable only when all of its supplied report keys match the target. One comparable study leaves pooling unsupported, not evidence absent. Two or more still require methods review; the helper never performs pooling.

### Pilot a revision-bound protocol and preview registry edits

`inspectProtocolReadiness(protocolBytes, signoff)` checks the fixture's structured clauses (unique `id`, `type`, `value`) for competing clauses, duplicate clauses and contradictory age bounds. The supported types are `min-age`, `max-age` and `comparator`. Supply an actual extraction instruction with the required field ID and flag, and a bias appraisal rule with its domain ID; headings or IDs alone are not enough. Keep the supplied sign-off digest and current byte digest distinct. A digest mismatch makes the declaration stale; even an exact match does not authorize screening.

Resolve issues in a new frozen revision with a dated adjudication note identifying the prior digest, retained or retired clause IDs, and reason. Run `pilotEligibility` against declared toy cases, not against the screening queue. It uses inclusive age limits and a literal comparator; unknown inputs are not treated as matches. The existing protocol handoff is still responsible for requiring fresh screening judgments after amendments.

For extraction-field edits, use the existing `previewRegistryAmendment` from the [amendment helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-review-protocol/scripts/check-scoping-chart-and-registry-amendment.mjs). Bind the declaration to the exact registry and proposal digests and pass only the selected operation IDs. In the shared exercise the localized label changes, an extra detail edit is not selected, the field ID stays unchanged, and the returned preview carries before and after byte digests. A change to the frozen registry bytes requires renewed review. No persisted field update or human approval is established by this preview.

### Imaging closeout remains open

This exercise does not complete an imaging review handoff. A route-specific closeout still needs an identified search export bound to the protocol and reconciled report/study counts, observed independent screening and resolution of disagreement, traceable human extraction and appraisal decisions, and passage locators for modality, reference standard and outcome unit. Keep incomparable outcomes unpooled. Withhold closeout until the applicable reporting checklist and AI-use disposition are explicit. Synthetic declarations cannot establish the human decisions.

<a id="scoping-chart-and-registry-amendment"></a>

## Scoping-review handoffs and extraction amendments

Use this offline exercise to check the structure of a scoping-review chart and preview extraction registry changes without saving them. The [bundle helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-review-protocol/scripts/check-scoping-chart-and-registry-amendment.mjs) exports two pure functions. Run the examples from the repository root in a source checkout (Node.js, no additional dependencies):

```sh
node --test test/research-review-protocol/scripts/check-scoping-chart-and-registry-amendment.test.mjs
```

The existing protocol-to-screening handoff is separate: its checker can keep prior judgments pending when the protocol revision changes. It does not build scoping maps or edit extraction fields. The existing excerpt checker binds a source, locator, digest and span; it does not act as a field registry.

### Chart reports and reconcile reporting handoffs

1. Supply a Population–Concept–Context question as `pcc: { population, concept, context }`. Declare the `concepts` and `contexts` axes and supply the frozen `includedIds` separately from the `reports` rows. Each report has one `id`, `concept` and `context`; use explicit `null` for an unreported setting. This exercise counts reports, not unique studies, and does not support multi-axis assignment within one report.
2. Supply `checklist: { datedOn, items }` with an ISO calendar date and one declared disposition for every PRISMA-ScR item number (1–22). A `receipt` item names a `handoff` in the input `handoffs` inventory and gives the SHA-256 of its exact UTF-8 text. A `blocked` or `not-applicable` item gives a `reason` instead. The project reviewer determines applicability, records any omissions, and checks whether the cited artifact addresses the reporting item. A matching digest does not certify the content.
3. Run `chartScopingReview(input)`. It rejects missing, duplicate or extra report IDs and accepts exactly one chart row per inclusion. Empty declared cells are `corpus-gap` within the supplied corpus, not proof that evidence does not exist. Reports with unknown settings remain in a separate list and never fill a cell. Keep the checklist date, referenced revisions and explicit blockers with the chart.

The six-report fixture fills three cells across two contexts and leaves mobile-library checkout empty. The separate five-report fixture still leaves that cell empty: the checkout report with no setting goes in `unknown`. Both retain exact handoff receipts and declared reporting blockers; neither claims that screening, extraction or reporting appraisal was performed.

### Preview a revision-bound registry amendment

1. Freeze the UTF-8 JSON registry bytes (`schemaVersion: 1`, `categories`). A category has an `id`, named downstream `handoffs` and `fields`; each field has a stable `id` within its category, `labels` keyed by locale, and `detail`.
2. Freeze the UTF-8 JSON proposal bytes (`schemaVersion: 1`, `locale`, `operations`). Operations have unique `id`, a `category` and `fieldId`, and one of these forms: `kind: 'add'` with `labels` and `detail`; `kind: 'set-label'` with label `locale` and `value`; or `kind: 'set-detail'` with `value`. Propose additional edits as separate operations so they can be selected independently.
3. Pass both byte sequences to `previewRegistryAmendment(registryBytes, proposalBytes, review)` with a selection declaration containing `registrySha256`, `proposalSha256` and the `selectedIds`. If the registry bytes changed, obtain renewed review against that revision regardless of locale. A changed proposal invalidates its prior selection, too. Do not rewrite the declaration to make a stale selection appear current.
4. Inspect `delta`, `conflicts` and the declared downstream `handoffsToRevisit`. A collision with an existing field does not replace it; the preview can still include distinct selected additions. Existing IDs and unselected definitions are preserved. `beforeSha256` hashes the input bytes and `afterSha256` hashes the returned candidate bytes. Previews with accepted operations use two-space JSON plus a final newline; previews with no accepted operations preserve the original bytes.

A disclosure or approval for a real project is not part of this exercise. The selection is fixture data, not authentication or authorization. The helper does not load or update `fields.yaml`, persist a localized label or apply amendments to downstream artifacts. A real write-back remains outside this preview and requires separate authorized review and observation.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Scoping-review handoffs and extraction amendments](#scoping-chart-and-registry-amendment)
- [Local review protocol exercises](#protocol-readiness-and-registry-crosswalk)
