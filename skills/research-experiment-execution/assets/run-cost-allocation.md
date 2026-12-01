# Run cost allocation

## Equal-split statement

Use `reconcileRunCost(sheet)` with a fictional statement and the rule `equal-by-run-id-remainder-first`. Keep charges in integer minor units until calculating rates. Assign a direct charge to its named run. For each shared charge, divide evenly across its named runs, assigning any remainder one unit at a time in lexical run-ID order. Keep each unallocated charge on its own line with a reason; do not spread it across runs.

Require both the observed charge sum and the allocated-plus-unallocated sum to match the statement total. Suppress all rates if the sums do not reconcile. Otherwise report **allocated cost per usable output**, using only allocated units in the numerator and distinct declared usable-output IDs in the denominator. Do not count a usable output under multiple runs. A run or total with no usable outputs has no rate. A reconciled fixture is not evidence of provider billing or of output usability.

In the three-line fixture, run A receives 90 direct units. The 101-unit shared charge assigns 51 to A and 50 to B, even when B is listed first; 25 units remain unallocated. The statement reconciles at 216. A has 141 units for two usable outputs (70.5 per output); B has 50 for one (50 per output). The overall rate is `191 / 3`, not `216 / 3`. Changing the statement total to 215 suppresses all rates.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results.
