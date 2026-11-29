# Synthetic experiment to claim

Requires Node 22 or later. Run this from the package root, using a new output directory whose parent exists:

```sh
node examples/synthetic-experiment/pilot.mjs run ./synthetic-output
node examples/synthetic-experiment/pilot.mjs verify ./synthetic-output
```

The example uses the bundled synthetic fixture and writes five artifacts: `run.json`, `results.json`, `table.csv`, `plot.svg`, and `claim.json`. The table, plot and claim bind to the same exact results ledger. The verify command launches a fresh pass and compares each generated artifact against its original bytes. It fails rather than rewriting a mismatched artifact. Run only with a fresh path; a failed run can leave a partial directory for diagnosis.

Both commands print a JSON summary. `skillRuns` names the bundle and script that produced each artifact, and `claimCheck` names the separate check against the results ledger. These are records of scripts run by the local pilot, not host skill invocations.

Acceptance for the bundled fixture: three differences (`2`, `-1`, `2`), total `3`, descriptive mean `1`, and sample standard deviation `√3` fixture units. The plot shows the three paired differences, not an interval around the mean. The claim is descriptive, with no population inference. This exercises the fixed computation and evidence handoff; it is not a general inference engine or a substitute for independent scientific review.

## Optional exact randomization demonstration

```sh
node examples/synthetic-experiment/pilot.mjs run-inferential ./inference-output
node examples/synthetic-experiment/pilot.mjs verify-inferential ./inference-output
```

This separate branch rechecks `run.json` and `results.json`, then builds an `inference.json` ledger and derives both `inference-table.csv` and `inference-plot.svg` from its exact bytes. Verification recomputes all five files and refuses differences. It does not write a manuscript claim.

Under the **illustrative** design of independent fair assignment within each pair, the two-sided sharp-null test counts assignments whose absolute paired sum is at least the observed `3`. Four of eight assignments qualify (including ties), giving `p = 0.5`. The fixture does not establish actual random assignment. This is a bounded verification example, not evidence of equivalence, a general test of zero average effect, or population inference.
