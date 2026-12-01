# Local review protocol exercises

From the checkout root, run the shared fixture with Node.js (no added dependencies):

```sh
node --test test/research-review-protocol/protocol-readiness-and-registry-crosswalk.test.mjs
```

The [local helpers](../scripts/check-protocol-readiness-and-registry-crosswalk.mjs) return previews from supplied inputs. They do not search, submit, save changes, judge scientific validity, or grant approval. All fixture records and decisions are fictional. Review each output with its input revisions; do not mark the review complete on the strength of these checks.

## Draft a registry crosswalk

Pass `draftRegistryCrosswalk` the frozen UTF-8 JSON protocol and field-list bytes. The protocol carries `picos` and optional `contact`; the field list has `datedOn`, a `declaredOwner`, and ordered `fields` drawn from population, intervention, comparator, outcome, design, contact, plannedStart and plannedEnd. This is an owner-supplied list, not an authoritative or current registry schema. Retain both byte digests.

Supply any date declarations separately, keyed by `plannedStart` or `plannedEnd`. Each has a calendar `value`, `sourceRef`, and `disposition` (`proposed` or `owner-confirmed`). The confirmed state also requires matching `declaredOwner` metadata; it records the declaration, not verified identity. Missing contact and absent dates are flagged, unmapped PICOS values remain unknown, and a proposal remains unresolved even when the other date has a separate confirmation. Any open field leaves the draft incomplete. There is no submission path.

## Sketch the scope and outline before evidence work

`titleScopeSketch(title)` handles the literal fixture form “Intervention for condition in population.” It anchors only those three substrings with zero-based, end-exclusive character positions (JavaScript UTF-16 code units). It is not a general title parser. Other forms can be documented manually using literal title spans. Leave comparator, measured outcome and design unknown; the condition is not an outcome measure. The sketch cannot unlock screening.

`provisionalOutline(topic, studies)` returns setting, findings and limitations slots, with explicit holes in empty slots. Pass no study records for a topic-only scaffold, or supply distinct `{id, title, supports}` rows, where `supports` lists the slots covered by the supplied evidence. Only these supplied references may appear. Coverage labels are declarations, not validated findings; the outline remains provisional in both cases.

## Check synthesis feasibility without equating coverage and evidence

Call `synthesisFeasibility` with separate trial and review logs (`kind: 'trial'` and `'review'`) and the target comparison key. Each log carries its `searches`: dated index and query records with a status of `searched` or `inaccessible`. A searched entry lists supplied primary report links (`reportId`, `studyId`, `comparisonKey`); the review route can point back to the same primary reports. A review is not itself a comparable primary study. Use a key representing the intended population, contrast, outcome, time point and design, or `null` for unknown comparability.

Retain all index attempts, including inaccessible ones. Reconcile exact repeated reports by report ID; stop for conflicting links rather than choosing a winner. Count distinct studies after reconciling reports, and count a study as comparable only when all of its supplied report keys match the target. One comparable study leaves pooling unsupported, not evidence absent. Two or more still require methods review; the helper never performs pooling.

## Pilot a revision-bound protocol and preview registry edits

`inspectProtocolReadiness(protocolBytes, signoff)` checks the fixture's structured clauses (unique `id`, `type`, `value`) for competing clauses, duplicate clauses and contradictory age bounds. The supported types are `min-age`, `max-age` and `comparator`. Supply an actual extraction instruction with the required field ID and flag, and a bias appraisal rule with its domain ID; headings or IDs alone are not enough. Keep the supplied sign-off digest and current byte digest distinct. A digest mismatch makes the declaration stale; even an exact match does not authorize screening.

Resolve issues in a new frozen revision with a dated adjudication note identifying the prior digest, retained or retired clause IDs, and reason. Run `pilotEligibility` against declared toy cases, not against the screening queue. It uses inclusive age limits and a literal comparator; unknown inputs are not treated as matches. The existing protocol handoff is still responsible for requiring fresh screening judgments after amendments.

For extraction-field edits, use the existing `previewRegistryAmendment` from the [amendment helper](../scripts/check-scoping-chart-and-registry-amendment.mjs). Bind the declaration to the exact registry and proposal digests and pass only the selected operation IDs. In the shared exercise the localized label changes, an extra detail edit is not selected, the field ID stays unchanged, and the returned preview carries before and after byte digests. A change to the frozen registry bytes requires renewed review. No persisted field update or human approval is established by this preview.

## Imaging closeout remains open

This exercise does not complete an imaging review handoff. A route-specific closeout still needs an identified search export bound to the protocol and reconciled report/study counts, observed independent screening and resolution of disagreement, traceable human extraction and appraisal decisions, and passage locators for modality, reference standard and outcome unit. Keep incomparable outcomes unpooled. Withhold closeout until the applicable reporting checklist and AI-use disposition are explicit. Synthetic declarations cannot establish the human decisions.
