---
name: research-qualitative-analysis
description: Interpret qualitative evidence with an audit trail, or practice research-tool feedback triage on bundled synthetic records. Return a traceable handoff, not a completion claim without evidence.
---

# Interpret qualitative evidence with an audit trail

## Required inputs

Permitted transcripts or records, analytic question, method and reflexivity notes. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Retain locators and original wording as allowed.
2. Name the analytic approach before selecting its checks. Document codes, memos, and positionality.
3. Look for negative cases and competing interpretations.
4. Distinguish an interpretation from a direct observation.

Use the [feedback and follow-up replay](references.md#feedback-scope-and-followup-evidence) to keep mentions, confirmed reporters, and sampling strata separate. Incomplete exposure or missing comparable follow-up cannot verify a proposed fix.

- [Trace a consented pilot interview](references.md#consented-pilot-interview-handoff): keep the guide revision, quote locator, memo, and contrary case together, and make missing consent ineligible.
- [Check feedback by version](references.md#feedback-version-and-remedy): do not merge concerns with different causes, and leave the proposed remedy open until a comparable retest.

### Choose checks that fit the approach

- **Agreement-oriented codebook coding:** Freeze the codebook revision, coding unit, overlap sample, and agreement measure before review. Report how many units were eligible, independently double-coded, missing, and adjudicated. If you report a coefficient, state the unit, treatment of missing or multilabel codes, and uncertainty method; use paired pre-adjudication ratings. Show adjudication separately. If reliability could not be estimated, report why rather than substituting agreement after reconciliation.
- **Reflexive thematic analysis:** Record the researchers’ positions, competing readings, memo revisions, and how themes changed. Use interpretive differences to examine the analysis, not as errors to average away. Do not require an agreement coefficient as an acceptance gate for this approach.

For a mixed design, describe which units and outputs use each approach. Do not apply the reliability check from one branch to the other. See [synthetic case cards](references.md#approach-checks) for the two expected handoffs.

## Handoff

Analytic memos with evidence and negative cases. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

### Run the synthetic shuttle handoff

From the repository root with Node.js 22 or later:

```sh
node skills/research-qualitative-analysis/scripts/check-shuttle-handoff.mjs
```

The checker joins the bundled [synthetic excerpts](assets/shuttle-excerpts.json) to the [reflexive memo](assets/shuttle-memo.json). Pass a revision of that synthetic memo as the single JSON file argument (or `-` for standard input). Keep the exact evidence revision, excerpt IDs and locators. Record both readings separately with their analysts’ positions, retain the flexible-schedule trip as a negative case with its implication, and state how and why the theme changed or was retained.

A successful receipt shows the resolved excerpts, locators and SHA-256 digests alongside the distinct readings, negative case and theme decision. A stale link or missing counterexample fails the handoff. Read the receipt against the memo to judge whether the rationale actually addresses both readings and the counterexample; the checker does not make that judgment. This is a synthetic exercise only: do not pass private interviews or treat the receipt as evidence of qualitative validity or agreement.

### Run the synthetic feedback triage handoff

```sh
node skills/research-qualitative-analysis/scripts/check-feedback-triage-handoff.mjs
```

Use the [bundled selected records](assets/feedback-triage-records.json) and [example decision worklist](assets/feedback-triage-worklist.json). The checker accepts only the pinned evidence file. To revise the worklist, supply its UTF-8 JSON bytes on standard input with `--stdin` (16 KiB maximum). Use only the bundled issue/version keys, one decision each, and the example's owner roles; write only fictional notes. Do not collect identifiers, submit interviews or raw feedback, or send the worklist to any external service.

- Compare **records reviewed**, **coded mentions** and **confirmed distinct participant units** separately. Overlapping labels contribute separate mentions. One unit can file in several channels but contributes only once per issue/version and stance. Unlinked mentions keep their locators but add no confirmed units. Do not sum distinct counts across issues or stances or treat selected records as a population denominator.
- Read the locators, including contrary evidence, before writing the rationale. Keep reported severity attached to the evidence, not to the mention count. A group without evidence is **unknown**, not satisfied. An observed group is not necessarily representative or adequately covered.
- A human supplies the worklist order, role, rationale, proposal and next check. The example puts one reported severe accessibility blocker before the more frequent minor label issue. For retests, record the task and eligible denominator before comparing versions. The receipt hashes both inputs and keeps every action **proposed and unverified**; it neither ranks issues nor approves or verifies a fix.

## Acceptance check

Every material interpretation traces to source evidence and records alternatives. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
