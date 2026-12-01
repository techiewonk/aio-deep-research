---
name: research-sensitivity-analysis
description: Check how assumptions and deviations change conclusions. Return a traceable artifact, not a completion claim without evidence.
---

# Check how assumptions and deviations change conclusions

## Required inputs

Primary analysis ledger, plausible alternate assumptions and deviation history. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Preserve the predeclared comparison and its recorded primary result. Keep any later specification separate.
2. Vary one justified assumption at a time where feasible. Record what changed and why, including whether the alternative was exploratory.
3. Align the metric definition and orientation, unit, and dataset and evaluation revisions before comparing direction. Do not coerce mismatches or use them to clear a finding.
4. Reopen the exact linked claim revision if the alternative changes direction, even when the primary is unchanged. Keep both results. An unchanged direction shows only agreement on direction for this check, not validity.

## Handoff

Sensitivity ledger keyed to original runs and alternative assumptions. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

### Bounded recorded handoff

From this skill directory, pipe [the synthetic worklist](assets/synthetic-sensitivity-handoff.json) to [the checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-sensitivity-analysis/scripts/check-sensitivity-handoff.mjs):

```sh
node scripts/check-sensitivity-handoff.mjs < assets/synthetic-sensitivity-handoff.json
```

In PowerShell, use `Get-Content -Raw assets/synthetic-sensitivity-handoff.json | node scripts/check-sensitivity-handoff.mjs`.

The version 1 worklist expects one declaration, one exact claim link to the declaration and primary result, and two recorded estimates in explicitly separate slots. Provide ID and SHA-256 pairs for the declaration, claim, and each result, and SHA-256 revisions for the metric definition, dataset, and evaluation. Record signed decimal strings for the same oriented contrast against zero; do not pass absolute measurements or infer direction from statistical significance. The exploratory slot requires a distinct specification and one recorded deviation with justification. The checker refuses malformed records and duplicate keys, and consumes at most 64 KiB of UTF-8 JSON.

The fixture uses fictional paired cart-sorting counts (reference → candidate): special-event windows `30 → 38`, `25 → 31`; ordinary windows `20 → 18`, `19 → 15`. The primary mean of paired differences is `2` items/window; the exploratory mean for ordinary windows is `-3`. The fixture's revision digests are placeholders, not attestations about source artifacts.

The receipt hashes the supplied bytes and cites the supplied revision references. `direction-changed` lists the exact claim revision to reopen manually. `incomparable` lists incompatible metric, unit, revision, or link fields and leaves the handoff unresolved without issuing a direction or reopen instruction. Both exit `1`; `direction-unchanged` exits `0`, and malformed input exits `1` without a receipt. A move to or from zero is a direction change. The checker does not authenticate sources, verify predeclaration timing, run analyses, or change claim state. Assess permission to use data, run analyses, or share artifacts separately; recorded evidence is not authorization.

## Acceptance check

A reviewer can distinguish planned results from alternatives and see which claims change. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

Use the [sensitivity flip-boundary reference](references.md#sensitivity-flip-boundary) to distinguish an observed grid flip from minimality on the grid and to report an observed continuous bracket without extrapolating. See the [synthetic fixture index](references.md#verified-fragment-fixtures) for other scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
