# Local benchmarking replays

From the checkout root, run the shared acceptance fixture:

```sh
node --test test/research-algorithm-benchmarking/frozen-benchmark-records.test.mjs
```

The fixture was prepared for pooled replay, not run here. Inputs are fictional and fixed in the test. The checker is for these bounded records, not a benchmark runner, loader for untrusted indexes, or authorization to deploy, allocate resources, or execute candidate code.

| Case (criteria prefix) | Evidence to retain and check |
| --- | --- |
| `f8ad02f8` | Keep each seeded GPU-memory preflight snapshot with its own arm's limit, decision and partial evidence. At 80 MiB the arm remains eligible; at 81 MiB it is rejected. Eligibility does not imply completion. For measured toy-parse evidence, reuse the shared parse check below. |
| `ba1849d9` | Fit a continuous piecewise line to mean ticks at nine scales, choosing the interior grid breakpoint with minimum squared error (lower cut on ties). Resample repeats within each scale using seed 17 and keep 128 selected breakpoints. The interval uses ranks 4 and 125; it describes stability on this grid, not a population guarantee. The fitted cut is 5; scale 12 is outside [1, 9], so do not quote a forecast there. |
| `655ebbbe` | Rank squared Euclidean distances, breaking ties by ascending ID. Compare a bucket-limited scan against the all-vector scan. Serialize and reload the toy index in memory; compare both ID inventory and ordered result IDs as well as recall. Recall of 0.5 can survive an ID substitution, which is still a failed round trip. |
| `681775bf` | Derive 25% sparsity by counting zeros in four weights against a declared 50% target. The seeded record saves four bytes, loses 0.25 quality points, and saves zero milliseconds. Mark calibration and measurement revisions missing instead of inventing provenance. |
| `54d66fd8`, `da0826bc` | Check engine, model and schema revisions before comparing load records. Report per-repeat precision and parallelism, median first-token latency and p95 completion latency by policy and cold/warm state (nearest rank). Throughput credits only schema-valid output tokens over the full load window, not just the accepted requests' active time. Keep invalid request IDs and incompatible runs separate from measurements. These are trace calculations, not local engine or latency measurements. |
| `61c8147f` | Use all four frozen cells. The descriptive `11 − 10 − 01 + 00` contrast is 3. If the capacity or another frozen control mismatches, keep the contrast but withhold attribution. This does not estimate uncertainty or run any model variant. |
| `d873cde3` | Reuse the seeded full/carried/reset replay. Recall is distinct from token steps and toy workspace size. The long full pass stays in the ledger as an allocation refusal with no recall scored. Elapsed time is unmeasured; neither token steps nor toy workspace is device telemetry. |
| `24ea181d` | Open. The same continuity replay supplies a long allocation-refusal example, but it does not compare attention and state-space models under a matched budget or supply per-arm, per-length timings. |
| `1197ee40`, `36f3dfeb` | Score pregraded booleans only. With three samples, one correct, and k=2, compute `1 − C(2,2)/C(3,2) = 2/3`. Reject k above the count for each task, keep suite, generation and grading revisions distinct, and report each language's number included, number excluded, and mean among supported tasks. |
| `ed08798c` | Bind the one eligible candidate ID per held-out task before scoring. An absent candidate is missing, not a second chance to try another ID. The tuning view projects development-only IDs and scores; its output does not change when held-out outcomes change. This is a fixture data-flow check, not a claim about a real evaluator or access-control service. |

## Reused toy-parse evidence

Use the [shared parse check](toy-pipeline-profiling-and-parity.md#shared-parse-check) for measured evidence from the local toy pipeline. The GPU preflight replay uses seeded readings and provides no actual accelerator evidence.
