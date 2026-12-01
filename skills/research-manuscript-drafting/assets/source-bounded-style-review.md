# Source-bounded style review

Use a writing sample only for the stylistic purpose its owner authorized. In this worked example the permission covers **sentence rhythm only**, on one exact sample revision. The manuscript and its cited evidence, not the sample, determine what the edited passage may claim. Do not use the review to infer or disguise authorship or to optimize for a detector.

1. Pin the original draft, proposed revision, and sample separately by SHA-256. Record the sample's allowed use with its pin. If authorization is absent or does not cover those exact bytes and that use, edit without the sample or ask for authorization.
2. Before editing, mark the claim, hedge, interval with units, endpoints, limitation, and citation together with the clause it supports. In Methods, mark the design, factual details, and what is still planned. Record exact original and candidate quotes with zero-based, half-open UTF-8 byte ranges `[start, end)` in the corresponding revisions. An omission can be located using its surrounding candidate text. If a citation moves, locate both the old and new claim context, not just the key.
3. Compare every declared span and read the revised passage in context. Remove empty framing and replace vague evaluation with specifics already in the draft. Reject imported facts, stronger judgments without support, changed or broadened citation scope, and wording that turns a plan into a completed action. Record every issue; one rejection does not dispose of the others.
4. Use the existing copyedit verifier to check that the approved edit records reconstruct the exact candidate. A clean literal check does not establish that wording preserves meaning, that a citation supports a claim, or that the sample was authorized. Keep editorial review separate and obtain fresh review if the draft, proposal, or sample changes.

## Worked example

The synthetic route-pilot draft has two endpoints (median transit time and return rate), a one-second estimate with a 95% interval of −2 to 3 seconds, a citation limited to the pilot estimate, and a weekend-route exclusion. The sample illustrates a short opening; its statement about glass trays is not evidence about the draft. The accepted edit shortens the opening while retaining `the pilot suggests`, replaces vague evaluation with the two named endpoints, and clarifies that missing scans **will** be logged for both arms of the paired design. It retains the timing rule, the commitment to keep paired runs, and the Results limitation. An independent comma-only control checks grammar separately from the style pass.

The negative proposals locate an altered hedge, a lost unit, a changed citation key, a sample-only fact, a stronger evaluation, the unchanged key moved to a fleet-wide claim, and a change from `we will log` to `we logged`. The fixture recognizes only these declared changes; it does not claim to find paraphrased facts or arbitrary semantic drift. All records and permissions in the fixture are synthetic.

From the checkout root:

```sh
node --test test/research-manuscript-drafting/source-bounded-style-review.test.mjs
```

## Structure-only exemplar coaching

Before looking for a move, bind the exact exemplar revision to explicit permission for that rhetorical purpose. Record the label, exact source line and digest, and a no-copy note. Import only the abstract rhetorical move; draft with project evidence and project citation keys alone. Log the draft revision, sentence locator, before/after text and project evidence ID; retain a rejected transfer and why it was excluded.

In the [fictional library exercise](abstract-coaching-and-build-diagnostics.md#worked-exercise-a-fictional-library-check), transfer question → bounded observation → limitation without borrowing results, wording, certainty or citation trail. In the [move audit](manuscript-revision-handoffs.md#manuscript-draft-and-handoff-checks), recognize only the declared gap sentence shape. Reject an unlabeled phrase and emit no located card for stale permission. Permission for rhetoric does not permit examination for another purpose or confer permission to copy evidence.
