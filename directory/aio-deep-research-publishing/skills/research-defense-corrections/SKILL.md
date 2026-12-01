---
name: research-defense-corrections
description: Track and verify examiner-requested corrections. Return a traceable artifact, not a completion claim without evidence.
---

# Track and verify examiner-requested corrections

## Required inputs

Authorized examiner requests, thesis version and program acceptance rules. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Preserve the exact request, its affected section, the owning study or analysis, and the applicable acceptance rule.
2. Check the revised material against its source evidence. If a correction changes a result or its interpretation, reopen the source analysis rather than treating an edit as verification.
3. Bind the recheck and the applicable declared decision to the exact request, current revision, and current evidence. Keep the request open when evidence is absent, unchanged, mismatched, or stale, or when the decision does not apply.
4. Preserve decisions and residual findings. Route evidence failures to the source owner and missing or inapplicable decisions to the applicable review process.

## Handoff

Return a correction ledger and the exact corrected version. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened. A rehearsed answer or a reconciled [viva brief](../research-viva-preparation/SKILL.md) is not correction evidence or acceptance.

## Local synthetic check

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-defense-corrections/scripts/check-defense-correction-handoff.mjs) consumes one synthetic request from UTF-8 JSON on stdin (up to 64 KiB). From the repository root, run in a POSIX shell:

```sh
node skills/research-defense-corrections/scripts/check-defense-correction-handoff.mjs < skills/research-defense-corrections/assets/synthetic-stale-recheck.json
```

The [seeded fixture](assets/synthetic-stale-recheck.json) changes a toy Chapter 2 retained count from 6 to 7. The current thesis and source values agree, but the recheck and decision cite the earlier revision and evidence. Expect `open`, exit 1, with `recheck-stale`, `decision-stale`, and the synthetic source owner named for recheck. The checker derives the values and SHA-256 digests from the embedded text bytes and runs the existing [reported-values check](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-claim-audit/scripts/check-reported-values.mjs) locally. It does not accept a supplied pass report.

The report exposes the current `requestSha256`, `thesisSha256`, and `evidenceSha256` bindings. The request digest hashes the UTF-8 JSON array `[id, text, owner, locator, ruleId, priorEvidenceSha256]`; the other two hash the exact UTF-8 thesis and evidence strings. To exercise closure, supply new source evidence that matches the observed thesis value, a current `checked` recheck, and a current `accepted` decision citing the request's `ruleId`. Both records must independently bind all three current digests. The dedicated test exercises this transition and checks that neither update alone closes the request.

## Acceptance check and limits

`declared-closed` (exit 0) means only that the synthetic records bind and the count matches. An `open` report or malformed input exits 1; malformed input does not produce a closure report. Do not feed real examiner records to this checker. It does not verify underlying data or source provenance, authenticate anyone, generate a presentation, approve a correction, or sign off a degree.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
