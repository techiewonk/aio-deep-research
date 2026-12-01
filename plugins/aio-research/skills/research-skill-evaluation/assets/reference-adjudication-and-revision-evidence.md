# Offline evaluation stewardship

Use these local checks alongside the skill's matched-trial comparison and grader calibration. They consume small, supplied synthetic records. They do not run a grading model, launch workers, access a DOI registry, execute a proposed regression check, or approve a revision. Keep the inputs and the resulting decisions together.

Run from the checkout root:

```sh
node --test test/research-skill-evaluation/reference-adjudication-and-revision-evidence.test.mjs test/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.test.mjs
```

## Adjudicate and compare

- `compareReferences`: supply both review lists, a required list and explicit alias-to-canonical pairs. The checker strips common DOI prefixes, case-folds, applies the direct alias map and removes duplicates before calculating intersection over union. A DOI not in the map is kept as supplied after normalization; no external resolution or source verification occurs. Report required IDs missing per review and from both. Empty union has no overlap rate.
- `pairedPreference`: record both presentation orders and the selected zero-based position, or `null` for a tie. Compare the mapped candidate identities; reversal is unstable and has no winner. Keep it separate from provenance votes. `adjudicate` compares a single value in the artifact with its separately supplied sealed fixture value, retains grades through the existing case ledger, and scores the weighted rubric separately. Difficulty is context, not grounds to excuse the same defect. A reference mismatch blocks a positive recommendation even when the weighted score passes. A non-blocked output is still not a promotion decision.
- `rankRevisions`: pin the rubric, exact seed set and ordered secondary metrics. Input trial scores must use the same declared units and scale. Exclude incomplete, extra-seed or rubric-mismatched arms; rank the rest by pass count and then the declared secondary metric totals. Keep ties as tiers without breaking them by revision ID. Retain disposition, supplied rubric evidence reference and digest for every arm. Recheck the chosen revision against its current bytes with `checkSelection`; changed bytes invalidate that selection. A byte match does not verify the receipt or authorize landing.

## Reconcile evidence

- `workflowRetrospective`: keep evidence links for all failures while grouping by the supplied cause fingerprint. Account for a planned repeat separately using its plan reference; record an uncorroborated complaint without counting it as friction. Require a named owner and a fixture, observable field and expected Boolean for every proposed regression check. A check ready to test is not a check run.
- `reconcileWorkerReports`: use one receipt per worker and a stable identifier per distinct finding. Deduplicate contributions, not costs; retain every reporting worker and calculate gross cost as work plus coordination. Use one declared integer cost unit throughout. `completionErrors` divides false completions by judged cases expected to block and false blocks by judged cases expected to complete. Unjudged cases are listed separately and a zero denominator yields no rate.
- `inspectBlindRerun`: compare the rerun inventory to a frozen case list and check supplied visible tokens for exact labels. A missing case and an exposed label are separate reasons to withhold independent validation. A clean token list does not establish blinding, isolation or grader independence. The toy localized-review validator accepts only the keys `status`, `severity`, `explanation` and the declared machine tokens; only the explanation is localized.

## Use matched iteration records

Reuse `compareSnapshots`, `iterationRegister` and `ruleHistory` from the existing skill evaluation register. The shared fixture shows the clarification trade-off (two fewer false triggers, two extraction regressions) and two successive citation regressions under shortening; the changed fixture mix is inconclusive. Activate no promotion based on those toy counts. A declared ineligible period is unobserved; the next eligible declared failure reopens the rule. The local recurrence check exercises that transition only. A real-use recurrence remains open until an actual next eligible observation is recorded.

The host-bound canary remains open. For one isolated host and exact build, retain actual local receipts distinguishing a visible pass, a deliberate failure and an unavailable fixture. An unavailable fixture is not a failure or a pass; do not infer activation on another host or build.
