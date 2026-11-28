# Synthetic experiment to claim

Requires Node 22 or later. Run this from the package root, using a new output directory whose parent exists:

```sh
node examples/synthetic-experiment/pilot.mjs run ./synthetic-output
node examples/synthetic-experiment/pilot.mjs verify ./synthetic-output
```

The example uses the bundled synthetic fixture and writes five artifacts: `run.json`, `results.json`, `table.csv`, `plot.svg`, and `claim.json`. The table, plot and claim bind to the same exact results ledger. The verify command launches a fresh pass and compares each generated artifact against its original bytes. It fails rather than rewriting a mismatched artifact. Run only with a fresh path; a failed run can leave a partial directory for diagnosis.

Acceptance for the bundled fixture: three differences (`2`, `-1`, `2`), total `3`, descriptive mean `1`, and sample standard deviation `√3` fixture units. The plot shows the three paired differences, not an interval around the mean. The claim is descriptive, with no population inference. This exercises the fixed computation and evidence handoff; it is not a general inference engine or a substitute for independent scientific review.
