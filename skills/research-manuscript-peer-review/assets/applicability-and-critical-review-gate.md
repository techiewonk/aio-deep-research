# Applicability and critical review gate

Apply `manuscript-review-v1` to an exact draft and a complete set of reviewer judgments. A high numeric score is not a readiness decision: an open critical finding forces `revision-required` and `withheld` without changing the score. Use the gate on a bounded internal review, not as a verdict on publication readiness.

## Frozen rubric

Use the same anchors on every applicable criterion: **0** = absent or contradicted in the assessed passage; **1** = present but missing material detail; **2** = explicit and usable within the stated scope. Select the anchor by reading the located passage and its context. Do not use `0` for a criterion that does not apply.

| Criterion ID | Weight | Applies to | What to check |
| --- | ---: | --- | --- |
| `contribution` | 15 | Both | Identify the contribution and what it adds. |
| `framing` | 10 | Both | State the question and delimit its scope. |
| `reasoning` | 20 | Both | Give the inference or derivation and its assumptions. |
| `support` | 20 | Both | Link the claim to an observation, argument or proof. |
| `limitations` | 10 | Both | State where the claim may not hold. |
| `reporting` | 10 | Both | Define terms and make the result traceable in the draft. |
| `empirical-methods` | 10 | Empirical only | Describe sampling and observation procedures. |
| `data-access` | 5 | Empirical only | Specify the data location or a usable access process. |

This rubric distinguishes drafts with observations supporting claims (`empirical`) from drafts scoped to theoretical argument (`theoretical`). A proof counts toward reasoning and support; it is not empirical data. For a mixed draft, scope the review explicitly before choosing a kind; the gate cannot determine which kind applies. If the review is empirical and access is absent, score that absence against the data-access anchor rather than marking it inapplicable. An omitted applicable assessment is invalid for either kind.

Sum `score × weight` over applicable criteria and divide by `2 × sum(applicable weights)` to get the proportion. The high band starts at 85%, compared before rounding. For a theoretical draft, both empirical-only rows are returned as `inapplicable` with `score: null`; their weights contribute to neither the numerator nor the denominator. An open major or minor finding stays visible but does not trigger this specific critical gate.

## Review and replay

1. Record `rubricVersion`, then a `draft` object with `kind`, `lines` (the exact draft passages in order, one string per line), and `revision`. Compute `revision` as the lowercase SHA-256 hex digest of the UTF-8 bytes of JavaScript `JSON.stringify([kind, lines])`, or use the checker's exported `draftRevision(kind, lines)`.
2. Supply `assessments`, one `{ id, score, evidence }` per applicable criterion. An `evidence` locator is `{ revision, line, quote }`, with a one-based line number and the exact full line. Use the point in the draft where missing material would be expected when recording an absence.
3. Supply `findings` as `{ id, severity, state, closureCheck, evidence }` rows. Severity is `critical`, `major`, or `minor`; state is `open` or `closed`. Use `critical` for an issue that invalidates a core claim or otherwise makes readiness untenable. State an observable closure check. Keep a critical finding open until a reviewer checks the stated condition on the assessed revision; a `closed` row also requires `closureEvidence` in the same locator format. Do not delete an open finding to obtain a ready result.
4. Send the JSON worklist to [the bundled checker](../scripts/check-applicability-and-critical-review-gate.mjs) on stdin. From the skill directory, for example, run `Get-Content -Raw worklist.json | node scripts/check-applicability-and-critical-review-gate.mjs` in PowerShell. The checker prints a JSON receipt and exits `0` for `ready` or `1` for `withheld`. Invalid input exits `2` with a diagnostic and no receipt.

The receipt keeps applicability, exact evidence, weighted score, open critical IDs, overall disposition and readiness separate. `high` / `ready` requires a score in the high band and no open critical finding; a lower score without blockers yields `below-high` / `withheld`. The checker validates supplied judgments and locators; it cannot detect an omitted finding, judge a proof, verify data access, or decide whether a closure quotation actually meets the closure check. Keep the reviewer judgments and prior revisions alongside the receipt.

## Bounded synthetic examples

- **Empirical fold-guide report:** the data-access passage identifies Appendix A, rows 1–12. All eight criteria apply; the limitation is mentioned but not explained, so it scores 1 and the others score 2. The result is 190/200 (95%). An open minor limitation finding does not block `high` / `ready`.
- **Theoretical two-state parity paper:** there is no sampling and no dataset, so empirical methods and data access are inapplicable. Reasoning scores 1 because the draft claims an equivalence but gives only the even-parity direction; the other five applicable criteria score 2. The score is 150/170 (about 88.24%). The open critical finding for the missing converse still yields `revision-required` / `withheld`. The closure check is to narrow the claim to the proved direction or supply the missing proof.
