# Compare skill evaluations

`node scripts/compare-evaluations.mjs SCORED-TRIALS` aggregates pre-recorded matched trials. It does not invoke a model, spend tokens, or decide whether to promote a skill.

The version 1 JSON record pins `model`, `runtime`, `rubricRevision`, `fixtureRevision`, `baselineRevision` and `candidateRevision`. Each row in `trials` has `caseId`, `seed`, and `expectedActivation`. Each of `baseline` and `candidate` has boolean `activated` and `passed`, plus nonnegative integer `tokens` and `milliseconds`.

Optionally label each trial `caseKind: "capability"` or `"regression"`; older records remain `unclassified`. A case keeps the same kind and activation expectation across seeds. `repeatReliability` groups cases by kind, activation expectation, and number of recorded attempts. For each arm, it reports how many cases passed at least once (`anyPass`) and how many passed on every recorded attempt (`allPass`), with `cases` as the denominator. Do not pool different attempt counts or treat the observed count as proof that all planned seeds ran. To reconcile coverage, supply `plannedAttempts` with one `{ "caseId": "…", "seed": 1 }` row per planned pair from the frozen plan. The comparator reports missing and unexpected pairs and exits nonzero for a mismatch, while preserving the observed summaries. If omitted, `planCoverage` is `null`. Pin and verify the actual plan separately.

Include intended triggers and negative controls. Run both arms with the same task inputs, authority, tool access and budget. Score the artifact separately from activation. Cost reduction is not an improvement if important evidence or accuracy is lost. The comparator reports counts and totals only; it does not authenticate recorded trials, establish significance, or make a scientific claim about the results.

## Evaluation cases

`cases/<skill>.json` lists prompts for a skill: intended triggers (`expectedActivation: true`) and negative controls that should route elsewhere (`false`). Each case has a `caseId` and `caseKind` to use in scored trials, and a `rubric` of checks to score the artifact against. The cases are inputs for recorded trials; nothing here runs a model.
