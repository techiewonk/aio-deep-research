---
name: research-question-framing
description: Frame a bounded research question, check whether the recorded design supports the intended claim, and preserve the frozen question for protocol review.
---

# Frame a bounded research question

## Required inputs

Topic, intended contribution, target population or system and plausible evidence. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Write the question and scope together, including meaningful exclusions.
2. Identify the unit and comparison where relevant.
3. Classify the intended claim as descriptive, causal, interpretive, or formal. Read the wording as well as the label: asking whether something caused an outcome is causal even if the record says otherwise.
4. Check whether the proposed evidence can answer the question. If the only recorded design is descriptive, hold an explicitly causal question at R04. Either record a genuinely descriptive question as a new revision or return to study design for a separate assessment; do not clear the hold by changing the label alone.

Between the source-linked shortlist and the frozen question, use the [R04 framing decision worksheet](references.md#framing-decision-worksheet) to compare formulations, document what would change the decision, and prepare the local framing record.

When the researcher would learn more by working the question out themselves, use [Socratic framing](references.md#socratic-framing): ask one question at a time, stop when they can state the population, outcome, comparison, and scope, then return to step 1 with their wording.

## Handoff

Keep the held question and its disposition for traceability. For a descriptive reframe, retain the unit, scope, and source revisions unless there is a documented reason to change them. Freeze the corrected question together with those fields and the exact recorded design revision. Give the frozen record and its receipt to `research-protocol-review` (R20) as inputs; they do not replace the exact protocol, analysis plan, feasibility evidence, or any required approvals.

### Check the local handoff

`scripts/check-question-handoff.mjs` checks the narrow case of a declared causal or descriptive question paired with a recorded descriptive design. Supply the independently recorded SHA-256 of the frozen record as the only argument and its exact UTF-8 JSON bytes (no BOM, at most 32 KiB) on standard input. Use byte redirection rather than text conversion; on Windows use `cmd` for `<` redirection.

```sh
node scripts/check-question-handoff.mjs EXPECTED_SHA256 < question-record.json
```

The JSON object has `schemaVersion: 1`, `question: {text, claimKind, unit, scope}`, `recordedDesign: {kind, source}`, and `sources` (1–16 evidence source revisions). Use `causal` or `descriptive` for `claimKind` and `descriptive` for `kind`. The design's `source` and each evidence source have a distinct `id` and the lowercase `sha256` of that source revision. Record the scope with its exclusions and preserve the record bytes; the receipt's `inputSha256` identifies that record, not a reserialization of the receipt.

A well-formed causal record yields `held-for-reframing` and no protocol handoff. A well-formed descriptive record yields `for-protocol-review` and carries the question, unit, scope, design and cited revisions without rewriting them. Both are routing receipts (exit 0), not protocol findings. Invalid inputs, including duplicate JSON keys or a stale input digest, yield no receipt (exit 1). The checker does not infer intent from prose, open or authenticate sources, compare question history, or assess the design. Record assumptions and unresolved limitations for the reviewer. Neither outcome validates the design or approves execution.

From the repository root, run `node --test test/research-question-framing/scripts/check-question-handoff.test.mjs` for the offline synthetic exercise. It tests the held causal question, the descriptive correction with the same unit, scope and sources, and rejection of stale or invalid inputs.

## Acceptance check

A reader can tell which claims are outside scope and what would make the question unanswerable. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
