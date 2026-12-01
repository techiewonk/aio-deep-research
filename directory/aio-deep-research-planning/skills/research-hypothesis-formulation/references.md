# research-hypothesis-formulation references

Worked examples and method guides for the research-hypothesis-formulation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="hypothesis-evidence-falsification-and-test-priority"></a>

## Hypothesis design handoff

All records and locators below are fictional. This worked example supplements the owner’s prediction-to-measure handoff with a bounded evidence review, a scope-preserving falsification gate, and an explicit rival comparison. From the checkout root, run:

```sh
node skills/research-hypothesis-formulation/scripts/check-hypothesis-evidence-falsification-and-test-priority.mjs
```

An optional local Markdown path replaces this fixture. The checker validates record consistency only; it does not retrieve sources, verify actual feasibility or the chronology of independent artifacts, run tests, or establish conclusions. `@rN#anchor` pins the asserted record location; the sequence numbers describe the declared order, not independently verified timestamps.

- **Literature handoff.** The review reached its source cap with two sources pending. The first hypothesis keeps its metadata-only support and does not enter the test handoff. The second links to a specific planned test; checking source content is not itself a finding that the hypothesis is true.
- **Falsifier.** If all calibrated instruments in Batch A stay within two units, the countercase is **at least one** calibrated instrument in Batch A showing absolute deviation **greater than** two units. A reading exactly two units away is not a countercase. The selected positive examples do not cover the population; without the proposed same-batch test, the gate remains open. The output’s `test-ready` means a plan exists, not that a counterexample was observed.
- **Frozen rivals.** The fixture’s observation supports the first prediction and misses the second. The second rival’s later threshold change fits that same observation but stays exploratory; it does not replace its failed original prediction. The third rival has no frozen prediction and is retained as currently untestable rather than credited with a result.
- **Current test priority.** Score each declared criterion from 0 (no support for a favorable rating) to 4 (strong support for a favorable rating) and retain the reason and exact locator. First sort by test readiness, then by the declared weighted sum within each tier, then by stable ID. The highest raw score can belong to an untestable rival without making it the recommended follow-up.

```json hypothesis-design-v1
{
  "version": "hypothesis-design-v1",
  "review": {
    "id": "review-desk",
    "locator": "desk-review@r1#source-budget",
    "sourceCap": 2,
    "remaining": 2,
    "stopReason": "The two-source review window closed; two queued sources remain and the transition note has not been read.",
    "sources": [
      { "id": "transition-note", "locator": "training-index@r1#transition-note", "verification": "metadata-only" },
      { "id": "rubric-note", "locator": "rubric-exercise@r2#matched-examples", "verification": "content-checked" }
    ]
  },
  "hypotheses": [
    { "id": "h-transition", "claim": "A transition reminder reduces skipped fields in classroom intake examples.", "support": ["transition-note"], "testId": null },
    { "id": "h-rubric", "claim": "A worked rubric increases exact agreement when classroom examples are scored.", "support": ["rubric-note"], "testId": "test-rubric" }
  ],
  "tests": [
    { "id": "test-rubric", "hypothesisId": "h-rubric", "locator": "desk-test@r1#matched-rescoring", "measure": "Difference in the exact-agreement count on matched practice examples" }
  ],
  "universal": {
    "id": "batch-bound",
    "quantifier": "all",
    "scope": { "batch": "batch-a", "population": "calibrated classroom instruments" },
    "measure": { "name": "absolute reference deviation", "unit": "units" },
    "upperBound": 2,
    "positiveExamples": ["Selected demonstration card A-01: 1 unit", "Selected demonstration card A-02: 2 units"]
  },
  "adverseTest": {
    "id": "batch-check",
    "claimId": "batch-bound",
    "batch": "batch-a",
    "population": "calibrated classroom instruments",
    "observable": "absolute reference deviation",
    "unit": "units",
    "operator": ">",
    "threshold": 2,
    "samplingFrame": "Fictional class inventory of all calibrated Batch A instrument cards, including cards not used in the demonstration",
    "method": "Read the reference and shown value on eligible practice cards and compare the absolute difference against the bound.",
    "availability": "available",
    "feasibilityLocator": "class-inventory@r1#reference-and-shown-values"
  },
  "criteria": [
    { "id": "mechanism", "weight": 3, "definition": "Specificity and plausibility of the account" },
    { "id": "feasibility", "weight": 1, "definition": "Practicality of a distinguishing follow-up with current materials" },
    { "id": "impact", "weight": 3, "definition": "Expected value of resolving the account for the training exercise" }
  ],
  "rivals": [
    {
      "id": "rubric",
      "explanation": "Worked examples give scorers a shared interpretation of the rubric.",
      "readiness": "test-ready",
      "readinessReason": "The practice archive includes matched forms for a rubric-only comparison.",
      "readinessLocator": "followup-inventory@r1#matched-forms",
      "judgments": [
        { "id": "mechanism", "score": 3, "locator": "rival-notes@r1#rubric-mechanism", "rationale": "The account specifies a shared scoring cue." },
        { "id": "feasibility", "score": 4, "locator": "rival-notes@r1#rubric-feasibility", "rationale": "Both form variants are listed." },
        { "id": "impact", "score": 2, "locator": "rival-notes@r1#rubric-impact", "rationale": "The result would inform one scoring template." }
      ]
    },
    {
      "id": "repetition",
      "explanation": "Ordinary practice, not the worked rubric, explains most of the agreement.",
      "readiness": "test-ready",
      "readinessReason": "Practice order is recorded for a balance check.",
      "readinessLocator": "followup-inventory@r1#round-order",
      "judgments": [
        { "id": "mechanism", "score": 2, "locator": "rival-notes@r1#repetition-mechanism", "rationale": "The account predicts improvement but not which fields improve." },
        { "id": "feasibility", "score": 3, "locator": "rival-notes@r1#repetition-feasibility", "rationale": "The round list permits a re-ordering plan." },
        { "id": "impact", "score": 2, "locator": "rival-notes@r1#repetition-impact", "rationale": "The result would inform how many practice rounds to schedule." }
      ]
    },
    {
      "id": "facilitator",
      "explanation": "Unrecorded facilitator cues aligned everyone's interpretations.",
      "readiness": "untestable",
      "readinessReason": "The facilitator prompts were not retained and no separate cue variation is recorded.",
      "readinessLocator": "followup-inventory@r1#missing-prompts",
      "judgments": [
        { "id": "mechanism", "score": 4, "locator": "rival-notes@r1#facilitator-mechanism", "rationale": "A specific cue could align interpretations even without worked examples." },
        { "id": "feasibility", "score": 0, "locator": "rival-notes@r1#facilitator-feasibility", "rationale": "The existing archive cannot separate cues from format." },
        { "id": "impact", "score": 4, "locator": "rival-notes@r1#facilitator-impact", "rationale": "Resolving cues would inform facilitator training across exercises." }
      ]
    }
  ],
  "freeze": {
    "id": "scoring-predictions",
    "locator": "scoring-plan@r1#frozen-contrasts",
    "sequence": 1,
    "measure": "worked-minus-plain-exact-agreement",
    "unit": "matched forms",
    "predictions": [
      { "id": "predict-rubric", "rivalId": "rubric", "operator": ">=", "bound": 3 },
      { "id": "predict-repetition", "rivalId": "repetition", "operator": "<=", "bound": 1 }
    ]
  },
  "observation": {
    "id": "scoring-readout",
    "locator": "scoring-results@r1#original-contrast",
    "sequence": 2,
    "measure": "worked-minus-plain-exact-agreement",
    "unit": "matched forms",
    "value": 4
  },
  "amendments": [
    { "id": "amended-repetition", "predictionId": "predict-repetition", "locator": "scoring-review@r2#practice-amendment", "sequence": 3, "operator": "<=", "bound": 4, "reason": "After seeing the contrast, the account allowed for uneven transfer of practice between form variants." }
  ]
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Hypothesis design handoff](#hypothesis-evidence-falsification-and-test-priority)
