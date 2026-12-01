# research-defense-corrections references

Worked examples and method guides for the research-defense-corrections skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="thesis-findings-ledger"></a>

## Thesis findings ledger

Use this intake step before reconstruction to combine build and self-review findings for one thesis revision without confusing them with examiner requests. Use the [defense corrections workflow](SKILL.md) for actual request handling and rechecks; this ledger does not replace that workflow.

1. Record the round ID and exact thesis revision SHA-256. For each observation, give it a stable issue ID, an affected thesis locator, an owner, and a closure check (`inspect`: the artifact and place to check; `expect`: the observable condition). Keep the source channel, source artifact digest and source locator independently of the thesis locator.
2. Assign the same issue ID and thesis locator to build and self-review observations only after determining that they describe the same problem. The builder merges matching `(kind, id, locator)` records with the same owner and closure check, retaining every distinct `(channel, artifactSha256, sourceLocator)` in intake order. Conflicting records for the same key fail intake; reconcile them instead of choosing one silently. Different issues at the same locator stay separate.
3. Record a committee request separately, even if it overlaps a build or review finding. Retain its exact request wording and rule ID alongside its owner, source and closure check. Route rehearsal notes to viva preparation rather than treating them as committee requests. Route ordinary findings to their owners for reconstruction or evidence review; route committee requests to the defense corrections workflow for any authorized processing and fresh rechecks.

The [`buildFindingsLedger`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-defense-corrections/scripts/check-thesis-findings-ledger.mjs) export accepts `{round, thesisSha256, findings}` for fictional records only. Each finding carries `{id, kind, locator, owner, closureCheck: {inspect, expect}, source: {channel, artifactSha256, sourceLocator}}`. `kind: 'finding'` accepts `self-review` or `build`; `kind: 'committee-request'` requires `committee` and `request: {text, ruleId}`. It is a local, in-memory merge of at most 128 observations. All rows stay `open`: the builder neither reads source artifacts nor performs or validates closure checks, human review, authorization, or scientific support. Missing observations or decisions remain open.

From the repository root, run the shared synthetic acceptance test:

```sh
node --test test/research-defense-corrections/scripts/check-thesis-findings-ledger.test.mjs
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Thesis findings ledger](#thesis-findings-ledger)
