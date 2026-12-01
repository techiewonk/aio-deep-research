# Weighted batch state replay

Use this fixture to check a keyed merge, a missing-value filter, and a frequency-weighted mean. Check which rows contributed as well as the estimate: two completed runs can have the same mean and sample size but use different observations.

From the package root with Node.js 22 or newer, run the [bundled checker](../scripts/check-weighted-batch-state-replay.mjs):

```sh
node skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs original
node skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs consolidated
node skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs duplicate-key
```

Each command emits one JSON receipt to stdout. Exit `0` means the single batch completed. Exit `1` is deliberate for the second and third commands: the comparison rejects equivalence in the second, and the merge fails in the third. Inspect the receipt to distinguish them. Exit `2` means invalid arguments. The checker accepts only the three fixed case names, not paths, commands, or external data.

## Independent expected output

- **Original:** Join one to one by ID; the weight table starts with `b` then `a`, so a positional join would give the wrong estimate. Match `a,b,c,d,e`, report `f` as left-only and `g` as right-only. Among matches, drop `c` (`null`) and `d` (tagged missing `.a`) before applying the positive-value filter, which drops `e` (`0`). The sample is `a,b`. Frequency weights count copies, giving `(2 + 10 + 10 + 10) / 4 = 8`. Excluded rows contribute neither values nor weights.
- **Consolidated:** Rerun the baseline and a revision that renames `a,b` to `p,q` in both tables. The matched IDs must now be `p,q,c,d,e` in the revision, with the same exclusions and unmatched IDs. Both runs give `32 / 4 = 8` with two eligible IDs, but the sorted ID lists differ. Keep both completed results and reject equivalence.
- **Duplicate key:** A second weight row for `a` violates the one-to-one merge before any estimate. Record the failed batch with `result: null`; do not report a zero mean.

## Saved batch receipt

Compact readout of the local run on Node.js `v22.17.0`, receipt schema `1`, checker SHA-256 `df2b2b7316df4d1944694bc9775066a28059b72c2dc889ee5c397a6f1a185381`. Input pins hash UTF-8 `JSON.stringify` bytes of the corresponding fixed input object.

| Input | SHA-256 |
|---|---|
| Baseline | `1e1041cfa13033064b5dce55499c93becbdaa3793ace95be4ef6bc0154aca363` |
| Revision | `2ea4eb4df8fea5d1a7ef54781f4587d7481fecf560764eb728dad34629c30927` |
| Duplicate | `576d57c893c71c07b0fdc90433acf95143d70870d27a90793c9dc142267f2af2` |

| Case | Exit | Observed batch state |
|---|---:|---|
| `original` | 0 | Baseline completed; matched `a,b,c,d,e`; left-only `f`, right-only `g`; missing `c,d`, nonpositive `e`; sample `a,b`; frequency-weighted `32/4 = 8`. |
| `consolidated` | 1 | Baseline as above; revision completed with matches `p,q,c,d,e`, same unmatched IDs and exclusions, sample `p,q`, and `32/4 = 8`. Same mean: yes. Same sample: no. Equivalent: no. |
| `duplicate-key` | 1 | Failed with `duplicate merge key`; no estimate. |

This replay checks only the synthetic cases. It does not run Stata, a supplied script, or a real study batch, and does not establish runtime parity or cover other weight types.
