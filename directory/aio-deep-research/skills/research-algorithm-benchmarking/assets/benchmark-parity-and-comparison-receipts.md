# Local benchmark acceptance replay

From the checkout root, run the shared acceptance fixture:

```sh
node --test test/research-algorithm-benchmarking/benchmark-parity-and-comparison-receipts.test.mjs
```

The shared fixture uses fictional inputs and Node built-ins. This command is for acceptance, not a record of completed checks. Use runtime diagnostics from the replay; do not copy an illustrative timing into a new receipt.

## Correctness gates before resource reporting

- **Masked input:** Use lengths 8 and 128, seed offset 17, and even positions only. The independent oracle is the arithmetic mean of the retained progression. Both JavaScript paths must agree with the oracle, and a deliberately ignored mask must fail. The forced fallback has a separate route label. Native dispatch, native parity and native timing remain open.
- **Assisted sampling:** Reuse the existing fixed-seed sampler, including its greedy, per-symbol frequency and proposal-acceptance checks. Its simulated ticks are not elapsed latency; the actual latency requirement remains open.
- **Calibrated toy model:** Reuse the calibrated pair guard to reject a split overlap or tokenizer mismatch. On the corrected pair, report the float and packed 4-bit payload digests, held-out agreement at a fixed absolute tolerance of 0.05, payload bytes (as MiB), and local items/s for the synchronous scoring loop. Payload size excludes runtime memory; local timing neither implies a repeatable gain nor characterizes a serving backend.
- **Regression submissions:** Grade one frozen observational tile dataset on execution evidence, model validity, numerical agreement and interpretation. Missing run evidence makes execution and the numerical score unassessable; a wrong model fails validity and makes the numerical score unassessable. An out-of-tolerance estimate and unsupported causal wording fail their respective axes. A mock run digest is not evidence of a real agent executing anything.

## Comparing records without losing evidence

Keep both runner and checkpoint manifests and both exact prediction arrays, including trailing whitespace. Compare task conditions separately. In the two-task fixture, the changed scorer excludes `shape`; only `color` contributes to the exact-match aggregate. Prompt, few-shot, order, rubric, claim-scope and incomplete backend metadata also block the affected comparisons. A matched task condition makes the held rerun record eligible; it does not prove the model alone caused a performance difference.

At a candidate-only handoff, compare declared preprocessing to the transform read from candidate bytes. Keep fictional attribution and exact artifact digests. An unchanged declaration cannot hide a transform change, and adding a newline to the rollback bytes must fail the baseline hash check. No live rollback occurs.

## Local serving and parse profiling

- **Serving profile:** For each batch size (1 and 4), compare sessions with initially empty versus prefilled caches for both repeated and unique synthetic prefixes. First-token latency starts at batch entry; completed batch service time is the denominator for valid output tokens per second. The schema-invalid request contributes neither a first-token sample nor output tokens, though its occupied service time stays in the denominator. Do not infer production serving latency or speedup from this in-process fixture.
- **Parse profile:** Use the [shared parse check](toy-pipeline-profiling-and-parity.md#shared-parse-check) for the measured replay. This fixture separately guards against trace workload, evaluator and output drift before ranking. Its component ticks are seeded, not CPU measurements. An R grouped-aggregation claim remains open; neither replay invokes R.
