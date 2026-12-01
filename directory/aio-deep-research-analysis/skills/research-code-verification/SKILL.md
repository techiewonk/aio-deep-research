---
name: research-code-verification
description: Verify a completed research handoff against frozen inputs and a fresh computation or documented evidence check. Keep blocked checks and unresolved findings explicit.
---

# Verify a research handoff

Identify the exact handoff before reading the producer's interpretation. Resolve the protocol, input digest, executable revision, and result locator. Check permissions for the inputs and environment. Keep the recorded output unchanged; use a fresh output location for any rerun.

For each result, select the check the evidence can actually support:

| Check | What a pass establishes |
|---|---|
| Identity | Input, command and output belong to the declared run. |
| Exact rerun | The frozen process regenerates matching bytes or agreed values. |
| Separate recomputation | A different calculation reproduces the specified value without taking it from the producer's output. |
| Evidence-only review | An exact source supports a recorded observation; it does not establish that a rerun took place. |

For the paired pilot, recompute the signed differences from the original fixture rather than copying the table's mean. Check the result ledger digest on the table, plot and claim. Report a stale input, changed output or overstated claim separately so the owning phase can repair it. Do not close a finding until the revised artifact is checked.

- [Verify fixed-grid convergence and conservation](references.md#fixed-grid-convergence-control): report grid reference error separately from conservation and a failed timestep change.
- [Check numerical references and identification](references.md#numerical-reference-and-identification): compare against exact references and withhold precise parameters when multiple parameter sets fit, even if a solver reports success.
- [Check residuals and conditioning separately](references.md#residual-and-conditioning-evidence): compare cancellation against exact arithmetic and verify rank and sensitivity instead of trusting a small residual alone.
- [Replay convergence and sensitivity cases](references.md#convergence-and-sensitivity-cases): retain rejected steps, stalled iterations, and results that fail a known error bound.

Return the target revision, check, expected and observed values, evidence locator, and `verified`, `discrepant` or `not performed` for each item. Record substitutions and untested environments explicitly. A reproducible number does not establish that the inference drawn from it is valid.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
