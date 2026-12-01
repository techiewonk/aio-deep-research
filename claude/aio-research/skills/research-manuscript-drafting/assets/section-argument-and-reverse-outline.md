# Plan a section argument and reverse-outline the draft

Use this pre-draft and pre-merge check with a pinned draft, the stated research question, the held evidence, and the subsection's approved citation keys. This is a review pass, not permission to rewrite the draft or change its citations.

1. **Before drafting, give each paragraph a job.** Record its intended point, exact evidence locator, task, endpoint or metric, and test constraint. State which rows directly test the question and which only motivate it. If two studies use different conditions, give each a distinct role and add a synthesis paragraph that explains the difference. Keep an untested comparison open; two indirect rows do not become direct evidence when cited together.
2. **Read the opening independently of the claim register.** Enumerate the Abstract and Introduction assertions from the text, not from the declared list. For each, check whether it was listed and whether a recorded experiment measures the asserted endpoint under the claimed conditions. A listed claim can still be unsupported. Record the precise sentence, what the evidence measured instead, and what remains open.
3. **Reverse-outline before merging.** In each subsection, capture its opening thesis (or flag its absence), then record each paragraph's topic sentence and what it contributes to the stated question. A reported observation is not necessarily a thesis. Mark irrelevant topics and any conclusion that does not follow from the preceding evidence at their own locators. Name the missing premise; transition words alone neither supply it nor measure coherence.
4. **Compare, then check coverage.** In comparison prose, bind each study's task, metric and constraint to the appropriate approved key. State what cannot be inferred, not which method wins unconditionally. Recheck the draft against the plan: did both roles and the synthesis appear, were indirect rows kept indirect, and are omitted evidence or unresolved gaps still visible? Return located findings with the exact draft revision and leave the approved citation occurrences unchanged in the reviewed draft.

## Offline replay: two fictional tile-sorting studies

The held study cards below are the entire evidence set. They are fictional and do not represent papers or completed experiments outside this fixture. The `locators` are JSON pointers within the cards block.

```json
{
  "question": { "metric": "moves", "matchedConditions": true, "routines": ["Lark", "Reed"] },
  "approvedKeys": ["squareLog", "stripLog"],
  "listedOpeningClaims": ["Lark recorded 8 moves.", "Lark sorts tiles faster than Reed."],
  "studies": [
    { "key": "squareLog", "locators": "/studies/0", "routine": "Lark", "task": "sort square tiles", "metric": "moves", "value": 8, "constraint": "one-tray limit" },
    { "key": "stripLog", "locators": "/studies/1", "routine": "Reed", "task": "sort strip tiles", "metric": "seconds", "value": 11, "constraint": "two-tray limit" }
  ]
}
```

```text
# Abstract
Lark recorded 8 moves. Lark uses less energy than Reed.

# Introduction
Lark sorts tiles faster than Reed.

## Results
### Test conditions
Under a one-tray limit, Lark sorted square tiles in 8 moves [@squareLog].

Under a two-tray limit, Reed sorted strip tiles in 11 seconds [@stripLog].

However, Lark always beats Reed.

### Bench paint
Therefore, the bench was painted blue.
```

The first study supplies a move-count baseline; the second shows why an elapsed-time result from another task and tray limit is not a comparison against it. The synthesis must say a shared-condition move-count comparison is still missing. The Abstract adds an unlisted energy claim; the Introduction claims a speed comparison even though only Reed was timed. Neither opening comparison is supported. The first paragraph of **Test conditions** reports a result but does not introduce the subsection's argument. Its last paragraph makes a leap to universal superiority, and **Bench paint** does not answer the stated question. Keep both valid study citations where they are; for a *separate proposed comparison*, reuse those same keys with their actual conditions.

From the checkout root, opt in with `node --test test/research-manuscript-drafting/assets/section-argument-and-reverse-outline.test.mjs`. The replay reads just this asset, extracts locators from its controlled English fixture, evaluates the explicit study dimensions, and constructs a separate comparison. It does not extract claims or judge entailment in arbitrary prose, verify real studies, authorize citation edits, or approve a draft.

## Bounded contribution review

Pin the draft and its Abstract inventory together with the located comparisons, Results, objective and citation-to-assertion mappings. Test a universal gap against held near-neighbors; then test the narrowed gap and objective against that narrower scope. Keep the same bounded contribution at the end of Related Work and in the Introduction, and check its Abstract counterpart. For each contribution locate the mapped experiment, distinguish planned, missing and completed work, and give the locator of contradictory or omitted null evidence. For every prior-work citation identify method category, assertion role, exact passage and reason. A candidate rewrite is not approved wording; a bounded absence is not independently verified novelty.

- In the [tray replay](frozen-manuscript-handoffs.md#introduction-keep-novelty-and-contribution-claims-separate), a held wide-tray comparison defeats the universal gap. Ask the narrower question only if the held comparisons leave it open. A planned experiment cannot support a proven contribution.
- In the [Spanish draft](manuscript-revision-evidence.md#align-the-introduction-abstract-and-related-work), a stale Abstract, a missing mapped experiment and two unsupported sentences are separate findings. Give each sentence its own proposed, unrun search instead of adding citations. Return a scope disagreement or unresolved term to the author.
- In the [shelf fixture](contribution-methods-and-outline-review.md#contribution-and-related-work), limit the replacement to two shelves, one room and seven days. A located preprint passage can contradict the gap even while the bibliography key remains unresolved. Keep the omitted null comparison visible without calling it equivalence; check citation resolution and anonymization separately. The tagged records remain at the original path.

## Reverse outline handoffs

Read the frozen draft in order. Record paragraph ID, locator, role and citation keys; map each introduction promise from its exact text to a located answer. Topic overlap or a partial answer leaves the promise open. Report unused keys separately. Match declared claim scope to the results playing each role; route orphan results to the owner, keep a material null ablation as a limit, and check headline and conclusion wording for the observed population. See the [sequence](manuscript-evidence-handoffs.md#venue-style-evidence-readiness-and-substantive-review) and [orphan-result](manuscript-revision-evidence.md#separate-archive-closure-build-records-and-argument-review) cases. This compares annotations, not prose entailment. Keep any build record separately pinned to the draft and route label collisions to [static preflight](native-draft-pdf-evidence.md#static-preflight-only).

## Study transition and Discussion

Map each opening question or follow-up motivation to the exact prior result and each discussion assertion to its numbered result, scope, units and role. Name rivals the follow-up actually tested; a locator mismatch leaves the rationale open, and an untested rival cannot be ruled out. When comparing prior work, retain its stance (including contradiction) and what the design difference prevents you from inferring. Keep unmeasured mechanisms as hypotheses and untested predictions as follow-up.

The [two-study record](study-narrative-and-abstract.md#introduction-and-discussion) keeps the omitted prespecified null result alongside a positive primary result. The [bilingual discussion handoff](manuscript-evidence-handoffs.md#discussion-and-conclusion) instead has a null primary and positive secondary result: keep both without reversing their roles or widening the population. Explain the inference each limitation weakens (no follow-up limits persistence claims, not evidence of no persistence). A proposed replication remains future work, not a completed mitigation. Confirm wording and translated meaning with a reviewer against the same evidence; reconciliation of declared fields is not that review.
