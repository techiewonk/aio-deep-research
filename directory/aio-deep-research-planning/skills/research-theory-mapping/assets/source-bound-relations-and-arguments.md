# Review source-bound relations and arguments

Run this synthetic R12 exercise offline from the repository root:

```sh
node --test test/research-theory-mapping/scripts/check-source-bound-relations-and-arguments.test.mjs
```

The companion `scripts/check-source-bound-relations-and-arguments.mjs` exports `reviewRelations` and `reconstructArgument`. Both consume in-memory annotations made by a reviewer. Neither extracts meaning from prose or retrieves sources. Supply a `sources` array with one `{ sourceId, revision, locator, passage }` row per located passage. Each `refs` array contains `{ sourceId, quote }` entries. The checker looks for the exact quote in that passage and attaches the revision and locator; it cannot verify the annotation's interpretation or the source's authenticity. A missing or mismatched quote blocks a located record rather than inventing evidence.

## Relation evidence map

1. Give each referent its own `{ id, label, kind, refs }`. For example, the same word *bank* can label a row of drawers or a lender. Record an alias proposal as `{ id, subject, object, revisions }` with ordered `{ status, reason, refs }` entries. Keep the proposal and subsequent rejection, or leave the identity unresolved. Neither decision rewrites entity identifiers.
2. Annotate a relation with `{ id, subject, object, type, scope, decision, reason, reports }`. For example, the drawer passage can support `part-of` from the drawers to the cabinet. A joint inventory listing can support a scoped, undirected `association` if it actually reports co-listing. Mere co-mention is unresolved. Record alternative typings and why they were rejected; rejecting a causal typing is not proof that there is no causal effect.
3. For each report, record `{ id, target, stance, cohort, refs }`. Use `target: 'link'` when it addresses the relation, or `target: { endpointId }` for an endpoint-only report. Mark the stance `supports`, `ambiguous`, or `rejects` relative to the proposed type. An endpoint measurement is indirect even if the reviewer marked it supportive. Group link reports with the same known cohort identifier and mark repeats as dependent. Different or missing labels do not establish independence.
4. Read `review` for reviewed, rejected and unresolved candidates and their evidence. `asserted` includes only approved `part-of` or `association` edges with direct supporting evidence and no direct rejecting report. In this exercise, `causes` is review-only, even if someone declares approval. These are reviewer-approved exports, not verified facts.

## Source-bound argument reconstruction

Start with a passage such as “The latch is engaged. So the drawer is secure.” Cite that passage for the **inferred**, not quoted, premise “If a latch is engaged, the drawer is secure.” Supply the premise's `reading` as `{ text, scope, refs }`. Record `objection`, `reply`, and `counterexample` as separate `{ text }` annotations. A broken latch is a hypothetical challenge to the premise, not an observed failure. An alternate meaning of *secure* is an interpretive objection; narrowing the word's meaning is a proposed reply, not proof.

Pass `logic: { antecedent: 'engaged', consequent: 'secure', premise: 'engaged', conclusion: 'secure' }` for the conditional and two atomic statements. The checker enumerates the four valuations and returns entailment under that encoding, or a valuation that satisfies the premises but not the conclusion. It does not check whether the encoding matches the prose. Validity under the encoding does not establish the contested premise or soundness.

Keep `specialistChecks` separate, with `{ date, scope, query, result, refs }` for each dated local check. The fixture's mock glossary distinguishes “held in place” from “protected against access” and settles neither reading. An empty log is allowed; even a populated synthetic log leaves external verification open. No specialist search, observation, or study is executed by the checker.
