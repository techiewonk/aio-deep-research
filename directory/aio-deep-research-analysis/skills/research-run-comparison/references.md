# research-run-comparison references

Worked examples and method guides for the research-run-comparison skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="bounded-recorded-comparison-receipts"></a>

## Bounded recorded comparison receipts

This R27 companion compares supplied records only. A receipt describes the stated inputs; it does not authenticate them. Keep the underlying frozen inputs and receipts together. These adapters do not run models, simulate materials, infer missing observations, or make promotion decisions.

### Matched seed groups and ablations

Freeze a version-1 plan (`schemaVersion: 1`) with a named contrast `family`, group IDs, and each group's exact planned `{seed, baselineId, candidateId}` entries. Declare `step`, `axis`, `evaluationRevision`, `metric` (`id`, `revision`, `unit`, `role`), and `uncertainty: "none"`. Register completed runs with their exact `id`, `arm` (`baseline` or the group ID), and `seed`. Preserve planned IDs even when the runs are absent.

Reuse the existing single-pair comparator for each recorded pair. From this skill's directory, pass an already prepared version-1 pair record to `node scripts/compare-runs.mjs PAIR.json`. Collect its JSON receipt, not a manually transcribed delta. Import `matchedLedger(plan, runs, receipts)` from `scripts/check-bounded-recorded-comparisons.mjs` to assemble the group view. The adapter checks registry and receipt alignment, retains the existing comparator's input digest for each accepted pair, and separates off-plan receipts. It neither re-reads the histories nor certifies that receipt digests actually refer to the claimed inputs.

The plan, not the available records, defines each denominator. Keep every planned row and give any excluded row a reason without assigning a score. In the figure handoff, preserve the named family, every declared contrast, counts and excluded attempts. For the fictional two-ablation fixture, the first contrast describes only **2 of 3** planned pairs; the `omit-a-3` attempt is missing and the available deltas do not establish what would have happened in that repeat. The second contrast describes **2 of 2** pairs. Label proxy metrics as proxy when presenting these figures. The adapter supports only descriptive output, with no confidence intervals, multiplicity adjustment, or inferential interpretation; it rejects requests that declare a different uncertainty method.

### Checks on other supplied records

The same module exports four independent adapters. Supply plain in-memory records with distinct frozen `version` labels for each baseline and candidate. Malformed input throws; a comparison blocked by well-formed but incompatible evidence returns `incomparable` and no comparison delta.

- `trajectoryReceipt(baseline, candidate)` retains original `{frame, time}` timing, `frameUnit`, `timeUnit`, `valueUnit`, and closed requested `window` (`start`, `end`). Each recorded frame includes a `value`. Units, window, actual endpoints and sampled time grid must align before a descriptive difference at the final recorded endpoint. Unequal windows are rejected even when they share the last time. No interpolation or averaging over uneven samples.
- `crystalReceipt(baseline, candidate)` checks only the fictional records' declarations of `lengthUnit` (`angstrom`), `angleUnit` (`deg`) and `energyReference`. A swapped unit declaration or different reference blocks comparison, with both versions retained. Even matched metadata does not produce a phase result.
- `energyReceipt(base, lowGeneration, assumptions)` accepts bounded, consecutive hourly integer energy totals. The `scenario` names are `base` and `low-generation`. Match the `basis`, `costVersion`, hours, per-hour demand, and initial stored energy (`initialStorage`, in kWh). Each row declares `hour` and totals named `demand`, `generation`, `grid`, `charge`, `discharge`, `storageEnd`; the scenario's `units` map must identify all six totals as `kWh`. No silent conversion from kW. The low-generation record must have no hour with higher generation and at least one with lower generation. Under this limited fixture model, check both supply and lossless storage residuals before reporting the grid-cost difference, using only the shared `assumptions.version` and `costPerGridKWh` (fictional credits per kWh). This is not a dispatch, forecasting, or feasibility model.
- `buildingReceipt(baselineDesign, candidateDesign, measuredBaseline)` computes each intensity from its own `energy` and `grossArea` (units `kWh` and `m2`). Both design records must be labeled `prediction` and agree on frozen `weather` and `period` IDs before a predicted delta is given. The measured record stays labeled `observation` and is context only; no predicted-versus-measured delta is reported.

### Checkout replay

From the repository root, replay the one shared fictional fixture:

```sh
node --test test/research-run-comparison/scripts/check-bounded-recorded-comparisons.test.mjs
```

This fixture is pending acceptance. The seed fixture uses representative comparator receipts for deterministic testing, not an observed invocation of the single-pair comparator or a validation of upstream data.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Bounded recorded comparison receipts](#bounded-recorded-comparison-receipts)
