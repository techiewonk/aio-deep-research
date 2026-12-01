---
name: research-claim-interpretation
description: Calibrate a research claim to the evidence. Return a traceable artifact, not a completion claim without evidence.
---

# Calibrate a research claim to the evidence

## Required inputs

Pin the question, design and results ledger by exact revision and locator. Bring forward the strongest viable rival explanations and the study limits. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. State the observed result in original units. Keep the contrast direction, denominator and recorded uncertainty (including when no interval was estimated).
2. Compare the result against the question and the design's scope. Distinguish what was observed from what the design can support about association, causation or generalizability.
3. Record a disposition for each viable rival: what bears on it, what remains unresolved and how that changes the claim. An unchanged estimate does not address an omitted rival. For example, if every session measured A first and B second, the observed difference does not separate condition from measurement order without additional evidence.
4. Keep the descriptive result when warranted; narrow or hold stronger claims. Label proposed or unperformed checks rather than claiming they happened.

## Handoff and acceptance

Return a claim-to-evidence record with the exact question, design, result and limitation links, the original result and a disposition linked to each viable rival. A reviewer must check that the wording follows from the evidence and design. If a link is stale, a rival is omitted or the claim exceeds support, return to the owner of the affected artifact and keep the finding open.

## Local synthetic fixture

[`assets/synthetic-interpretation-source.json`](assets/synthetic-interpretation-source.json) pins a paired puzzle task in which layout and attempt order cannot be separated. [`assets/synthetic-interpretation-corrected.json`](assets/synthetic-interpretation-corrected.json) retains the descriptive contrast and explicitly leaves measurement order unresolved. From this skill directory in a shell with input redirection, run:

```sh
node scripts/check-claim-interpretation.mjs assets/synthetic-interpretation-source.json < assets/synthetic-interpretation-corrected.json
```

This versioned fixture checker takes an independently selected local source file and a handoff on stdin, each at most 64 KiB. It matches the source byte hash and JSON pointers, preserves the result and limitations, and requires one linked `unresolved` disposition with a rationale per declared rival. Duplicate JSON keys and duplicate rival decisions are rejected. A `handoff-recorded` receipt means the records are consistent, not that the estimate was reproduced, the rationale was sufficient, the list of rivals was exhaustive, or the wording was entailed. Do not use the checker to generate or approve causal wording.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
