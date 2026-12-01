---
name: research-code-review
description: Review a research code change against exact diff or file bytes. Record required checks, distinguish blocking and advisory findings, and refuse stale or unsupported closure before accepting results.
---

# Review a research code change before accepting results

## Required inputs

Code diff or exact revision, study assumptions, tests and run handoff. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Trace material paths against expected behavior.
2. check leakage, units, seeds, numerical handling and dependencies.
3. cite concrete failure cases.
4. route changes back to tests or method.

The [change-summary evidence replay](references.md#change-summary-evidence-scope) checks that a summary describes only changes supported by the exact diff. It keeps an unperformed manual check out of completed coverage.

## Handoff

Review findings with exact locations and closure tests. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Serious issues identify an affected artifact and a way to verify the fix. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Check a receipt against exact scope bytes

For a runnable example, use `node scripts/check-review-receipt.mjs assets/synthetic.diff assets/synthetic-receipt.json`. In real work, preserve the exact reviewed diff or file and its SHA-256. Keep private source corrections out of the published package.

The receipt records `schemaVersion: 1`, `kind: "code-review-receipt"`, `scope` (`id`, `kind` of `diff` or `file`, and `sha256`), plus `checks` and `findings`. Each check names `id`, `required`, `status` (`passed`, `failed`, or `not-run`), `scopeSha256`, and `reason`; at least one check is required. `scopeSha256` binds an observed or planned check to the exact bytes it applies to. Updating the receipt's outer scope does not carry checks forward. Each finding names `id`, `severity` (`blocking` or `advisory`), `status` (`open` or `resolved`), `location`, and `evidence`. Resolve it only with `resolution` naming the current `scopeSha256`, a passed `checkId`, and observed `evidence`.

A changed artifact, unfinished required check, or unresolved blocking finding returns `not-ready`. Open advisory findings remain visible. `checks-recorded` only means the supplied metadata is consistent; the helper does not run tests, inspect the code, authenticate the reviewers, or grant release approval.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
