# Offline preregistration evidence replay

From the source checkout, run the grouped acceptance batch:

```sh
node --test --test-name-pattern="grouped worksheet preregistration|second a51eb3cd" test/research-preregistration/scripts/check-frozen-worksheet-and-later-evidence-replay.test.mjs test/research-preregistration/assets/blocked-allocation-rival-predictions-and-weekday-stop-fixtures.test.mjs
```

The worksheet fixture exercises decisions against one frozen plan and a separate log of later evidence. It uses the existing design-matrix and chronology checkers for declared test links and timing of unchanged outcomes. The second file already contains the weekday-blocked comparison replay, so this batch selects those existing checks rather than duplicating allocation and stopping logic. They replay assignment of session slots within date blocks, reject a second change and an early stop based on apparent primary benefit, and retain the locked primary and guardrail definitions.

## Read the worksheet receipt

The grouped helper is an importable local function: `reviewPreregistration(planText, inputBytes, pins, evidence)`. Pass the exact compact version-1 `grouped-preregistration` JSON text, a `Buffer` of the frozen input bytes, and independently retained lowercase SHA-256 pins (`protocolSha256` and `inputSha256`). Do not recompute the trusted pins from replacement records. The test supplies the worked record shape; keep the frozen artifacts and later evidence separate.

- **Pilot:** The order and layout explanations predict different effects on the same sorting score when layout is held fixed. The observed one-point effect misses the frozen three-point threshold at the eight-worksheet cap, so the expensive stage stays blocked. Meeting the threshold within the cap would only make it a candidate for separate review.
- **Equivalence:** The toy rubric counts in two-point items, and one item's difference would not change the worksheet revision decision. The frozen rule requires the entire 90% interval to fit inside the inclusive ±2-point band. Both `[-1, 1.5]` and `[-1, 2.5]` include zero; only the first is practically equivalent, and the second is inconclusive. The helper classifies the supplied intervals; it does not estimate them.
- **Question framing:** Preserve the written original and its recorded confirmation separately from the amendment. The retry-count question was added after declared outcome access and is exploratory. A question exactly covered by a rationale-bearing frozen exception is only a candidate; unknown access timing withholds confirmatory status.
- **Forecast:** The dated interval `[10, 16]` remains unchanged when the later request count is 19. Record the miss, the later discovery of an extra class, and the backlog that remains unknown. The later discovery is not an input to the original forecast.
- **Run binding:** Keep both run records. The run with a substituted protocol digest is rejected, and the receipt keeps the first recorded outcome locator and the run it came from. The first logged outcome does not establish first actual access; prior or unrecorded access remains possible.

The examples contain only fictional educational records. A replay is not evidence of actual human confirmation, access, concealment, disclosure, assignment, scientific adequacy, or registration authority. Those outcomes remain open.
