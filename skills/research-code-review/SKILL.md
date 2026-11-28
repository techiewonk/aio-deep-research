---
name: research-code-review
description: Review a research code change before accepting results. Return a traceable artifact, not a completion claim without evidence.
---

# Review a research code change before accepting results

## Required inputs

Code diff or exact revision, study assumptions, tests and run handoff. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Trace material paths against expected behavior.
2. check leakage, units, seeds, numerical handling and dependencies.
3. cite concrete failure cases.
4. route changes back to tests or method.

## Handoff

Review findings with exact locations and closure tests. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Serious issues identify an affected artifact and a way to verify the fix. If the check fails, return to the stage that owns the source artifact and keep the finding open.
