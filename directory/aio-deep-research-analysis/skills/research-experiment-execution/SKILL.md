---
name: research-experiment-execution
description: Plan, smoke-test, execute, or inspect a research run using a reviewed protocol, a recorded baseline, frozen inputs, and a versioned run manifest.
---

# Run a research experiment

## Before running

Record the protocol revision, comparison, expected output shape, input digests, code and environment versions, and authorization. Take the inspection route if a run already exists. If an input changed, start a new run linked to the previous one instead of overwriting its record. If the required approval or input is missing, report what is blocked.

Run a small fixture first. Test both a valid result and a known bad input. A failed smoke test sends the task back to setup. A value of zero, or a result that does not support a hypothesis, is not an execution error.

## Execute and hand off

Record inputs, command, status, observed output, and any deviation for each attempt. Preserve failed attempts and valid null outcomes separately. Give a separate verifier the exact artifacts and check to repeat; successful execution alone does not verify a research claim.

Use the [assignment integrity replay](references.md#assignment-integrity-replay) to check the expected arm ratio, cross-arm exposure, and metric revision. A clean comparison uses assigned arms and does not filter out subjects by exposure.

Use the [guardrail restoration replay](references.md#guardrail-restoration-evidence) to retain the breach and observation windows. Restoration stays pending until both the baseline settings and a fresh check match; the replay does not roll anything back.

Use the [capped one-factor replay](references.md#capped-one-factor-result-ledger) to retain a rejected candidate and a separate errored attempt without changing the baseline or treating either as a null result.

## Reconcile multiple computational attempts

Freeze the planned conditions, repeat slots, and total attempt cap before running. Count failures and retries against the cap. Keep execution status, technical QC, and scientific outcome separate: an unrun repeat and a failure are not valid null results. Do not retry a QC-passed repeat under the same plan just because the result was unexpected.

Run `node scripts/check-attempts.mjs ATTEMPT-LEDGER.json` from this bundle. Supply `kind: "computational-attempt-ledger"`, `schemaVersion: 1`, a positive `cap`, `conditions` rows (`id`, `repeats`), and chronological `attempts` rows (`id`, `condition`, one-based `repeat`, `execution`, `qc`, `outcome`). Execution is `failed` or `completed`; QC is `not-checked`, `failed`, or `passed`; outcome is `not-assessed`, `null` (the string for a valid null outcome), or `other`. Assess outcomes only after QC passes. Keep command, raw artifacts, approval, and plan revision in the linked study records.

`cap-reached` means no attempts remain, even if some planned repeats are unrun. `cap-exceeded` emits a discrepancy receipt and exits nonzero. `under-cap` is not authorization to run. The checker reconciles supplied records only.

## Review a failed pilot

Preserve the affected attempts and outputs before changing the plan. Record expected and observed behavior, where the failure was detected, and the consequences for downstream analyses, figures, and claims. A valid null result is not a failed pilot. Separate evidenced contributing factors from guesses, and distinguish temporary containment from a change intended to prevent recurrence.

For each preventive action, name an owner, target date, and a check that could show the action did not work. Keep the action open after implementation until someone verifies it against the new revision. Pass durable decisions and their evidence to decision memory without erasing the history. See the [synthetic failed-pilot review](references.md#failed-pilot-review).

## Runnable local fixture

From this bundle directory with Node.js 22 or later:

```sh
node scripts/paired-run.mjs run assets/paired-fixture.json > run.json
node scripts/paired-run.mjs verify assets/paired-fixture.json run.json
```

Use a new output filename for every attempt. The bundled script uses only a local synthetic fixture and writes its receipt to standard output. The receipt binds the input and runner digests to a paired difference calculation; the verify mode recomputes and compares the full receipt. It does not run external commands or perform inference. See [the fixture protocol](references.md#protocol) for the exact calculation and intended checks.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
