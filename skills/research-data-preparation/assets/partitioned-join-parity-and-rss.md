# Check a partitioned join's result and memory ceiling

Check result equality and memory separately. An eager plan can produce the right table or aggregate and still fail the resource budget.

1. Declare the key type, join rule, missing-key policy, and peak resident-memory cap before running. In this fixture `001` and `1` are distinct string IDs. The many-to-one lookup assigns them to `blue` and `green`, respectively. Reject an all-space (null) key and count that rejection. Treat an unknown non-null key as an error.
2. Keep groups that span partition boundaries. In the fixture both IDs appear in all 16 partitions, and exactly one row has a null key. Compare each group's ID, label, count, sum, and number of contributing partitions, as well as the missing-key rejection count. Compute the expected result independently of the join code.
3. Compare a partitioned run with a small eager run that fits the cap. Then repeat on a larger-than-cap fixture. Read one partition at a time into a reusable buffer for the partitioned run. For the negative control, copy the full numeric column into one buffer before aggregating. Require exactly the same result, but reject the eager run on measured memory.

## Offline repository check

Run from the repository root with Node.js. Point the temporary path at a disposable offline scratch directory that already exists and has at least 176 MiB free. The test creates and removes its own subdirectories there. It does not require a provider, package installation, or research data.

```powershell
$env:AIO_RUN_FRAGMENT_07254888B404E9E8 = '1'
$env:AIO_FRAGMENT_SCRATCH = '<absolute path to disposable scratch>'
node --test test/research-data-preparation/partitioned-join-parity-and-rss.test.mjs
```

The cap is 112 MiB (114,688 KiB). Each plan runs in a fresh process; Node reports that process's lifetime peak RSS, including runtime overhead and native buffers, rather than just JavaScript heap. A peak at or above the cap fails the budget check. The small fixture requires both plans to fit. The large fixture has 176 MiB of input and a 128 MiB numeric column; it requires the partitioned plan to fit and the full-column run to exceed the cap. A crash or a missing memory reading is not evidence of a budget violation.

This is a bounded check of a fixed-width synthetic table, a two-row lookup, and fixed group cardinality. It does not validate a third-party engine, establish a cap for real datasets, or bound memory when the number of groups grows.

## Administrative parity control

Keep the materialized rows and group denominators, not only final sums. Freeze the input and rule revisions and record the runtime for each mode. This check separates a null group key, a literal empty-string key, and an unmatched lookup key. Group `a` spans partitions and has 4 retained rows, 3 non-null values and sum 11. One, two and three partitions agree in the healthy modes. The faulty three-partition merge leaves the kept rows and sum unchanged but changes the denominator from 3 to 2; reject it.

The distinct negative resource control compares the test process’s lifetime peak RSS with a deliberately small 1 KiB cap. Runtime and test overhead are included. It does not measure individual plans, benchmark production, or replace the separately isolated optional replay above. Neither replay establishes parity for third-party runtimes.
