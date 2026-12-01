# Simulation slot precision

## Feasibility and calibration

Use `reviewPrecision(plan, observations)` to add a feasibility bound and dataset pins to the [existing `replicatePrecision` ledger](offline-experiment-receipts.md#reconcile-a-computational-schedule-or-handoff). Freeze the design seed, each integer setting and its allowed range (1 through the declared limit), the calibration or independent-test label, and the dataset ID. A dataset ID cannot appear in both splits. This checks declared IDs, not whether the underlying data are independent.

Pin every planned slot to a design point and a distinct seed. Keep all slots, including failed and missing repeats and slots at rejected points; observations must match the pinned slot seed and dataset, and an observation for an infeasible point is invalid. Report calibration fits and independent-test results separately. For each cell, use only valid binary repeats in the denominator for the rate and its plug-in Monte Carlo standard error; leave the standard error absent for fewer than two valid repeats.

In the four-cell fixture, setting 1 is calibration, settings 2 and 3 are feasible test points, and setting 4 is rejected by a limit of 3. The test cell at setting 2 has outcomes 0 and 1 plus one missing repeat: its denominator is 2, its rate is 0.5, and its Monte Carlo standard error is `sqrt(1/8)`. The rejected cell retains its slot as infeasible and has no precision estimate. The replay compares supplied records; it does not run a native simulator.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results. The base ledger is exercised by `node --test test/research-experiment-execution/offline-experiment-receipts.test.mjs`.
