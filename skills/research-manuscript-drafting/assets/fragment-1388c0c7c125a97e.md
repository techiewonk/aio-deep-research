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

From the checkout root, opt in with `node --test test/fragment-1388c0c7c125a97e.test.mjs`. The replay reads just this asset, extracts locators from its controlled English fixture, evaluates the explicit study dimensions, and constructs a separate comparison. It does not extract claims or judge entailment in arbitrary prose, verify real studies, authorize citation edits, or approve a draft.
