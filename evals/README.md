# Compare skill evaluations

`node scripts/compare-evaluations.mjs SCORED-TRIALS` aggregates pre-recorded matched trials. It does not invoke a model, spend tokens, or decide whether to promote a skill.

The version 1 JSON record pins `model`, `runtime`, `rubricRevision`, `fixtureRevision`, `baselineRevision` and `candidateRevision`. Each row in `trials` has `caseId`, `seed`, and `expectedActivation`. Each of `baseline` and `candidate` has boolean `activated` and `passed`, plus nonnegative integer `tokens` and `milliseconds`.

Include intended triggers and negative controls. Run both arms with the same task inputs, authority, tool access and budget. Score the artifact separately from activation. Cost reduction is not an improvement if important evidence or accuracy is lost. The comparator reports counts and totals only; it does not authenticate recorded trials, establish significance, or make a scientific claim about the results.
