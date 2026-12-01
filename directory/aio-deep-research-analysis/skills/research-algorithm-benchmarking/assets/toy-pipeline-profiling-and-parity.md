# Profile a toy pipeline without losing correctness

From the checkout root, run:

```sh
node --test test/research-algorithm-benchmarking/assets/completed-work-performance-evidence.test.mjs test/research-algorithm-benchmarking/assets/toy-pipeline-profiling-and-parity.test.mjs
```

The existing completed-work test checks comparability of endpoints and peak accounting on seeded replay; the bundle checks the additional cases below. All workloads are local and synthetic. The Node wall timings are observations of these toys, not benchmark-runtime, production, compiler-path, worker-hardware, or device evidence.

## Shared parse check

To run just the parse and hotspot checks from the checkout root, use `node --test --test-name-pattern="F-7df92488bd81ca91 (parse|hotspot):" test/research-algorithm-benchmarking/assets/toy-pipeline-profiling-and-parity.test.mjs`. Use that run's diagnostics as evidence; the example timings below are not acceptance receipts.

Seed 1,024 CSV rows with ID `i` and value `(17*i+13)%97`, zero-based. Change only the number of parse passes (24 → 1); each version stages, parses and releases in the same order. After one excluded warm-up per arm, alternate order over five paired repetitions, timing each phase with `performance.now()`. Validate the entire output against independently generated numeric rows before comparing timings. The SHA-256 of UTF-8 `JSON.stringify(output)` is `e8c7ae75ce147b9e78b91d6705c3bdedcc61d3ab8ff7b19eb5a90c02725962ff` in both arms.

Example parse times in ms (one checkout run, rounded): baseline `8.1591, 7.6246, 8.3174, 8.0921, 8.1678`; parse-once `0.1938, 0.3397, 0.1897, 0.3130, 0.3133`. Parse dominates the baseline; the largest single baseline stage/release reading in the same run was under `0.019 ms`. The measured peak for the tracked live typed work buffer is 4,096 bytes in both arms, from `byteLength` at stage to logical release. This excludes parser arrays, strings, GC and all other process memory. A 2,048-byte buffer budget routes to a **completed fallback** with no tracked allocation and the same output hash; it is not a primary sample. The separate **capped replay** is a seeded incomplete 3 ms observation censored at 3 ms: do not use it as a completion time or confuse it with fallback. A completed observation exactly at the limit is not censored.

## Fragment F-7df92488bd81ca91

### Worker scaling

Pair compute ticks `[89,90,91]`, `[44,45,46]`, `[21,22,23]` with transfer ticks `[10,10,10]`, `[14,15,16]`, `[33,34,35]` at 1, 2 and 4 workers respectively. Take the median of paired totals, not the timing of only the cheaper phase. The medians are `100, 60, 56`; efficiency `T1/(p*Tp)` is `1, 5/6, 25/56`. Declare saturation at the first doubling with less than 10% elapsed reduction and more than 50% transfer share: at 4 workers elapsed falls only 6.67%, and transfer accounts for 34/56 ticks. These are fixture ticks, not measured parallel scaling. Also run the [shared parse check](#shared-parse-check).

### Parse localization

Use the [shared parse check](#shared-parse-check) to link the parse phase to the single change. Keep the repeated phase readings, measured tracked-memory peak, matched hashes, and separately labelled fallback and censored example together.

### Panel parity

Fit `y ~ 1 + x` on the seeded rows `(A0,A,0,1) (A1,A,1,5) (B0,B,0,2) (B1,B,1,4) (C0,C,0,3) (C1,C,1,9)`. Compare 24 repeated parse-and-fit passes against one. Require exact ordered IDs and group membership; require coefficients `[2,4]` and group-clustered CR1 errors `[sqrt(5/12),sqrt(5/3)]` within `1e-12`. The fit-only medians in one run were `0.0035 ms` (full) and `0.0027 ms` (group C omitted). Reject the shortcut on membership, regardless of its timing. This is a toy JavaScript computation, not an R execution. Use the [shared parse check](#shared-parse-check) for the separate pipeline timing and memory evidence.

### Hotspot trace and removal

Trace pair `parse-r1` uses seeded CPU ticks by `stage/parse/release`: `4/240/1` before and `4/10/1` after. The measured tracked live-byte trace in both cases is `4096/4096/0`. Parse is the only designated baseline hotspot (at least 10× stage ticks). Keep this trace pair linked to the [shared parse check](#shared-parse-check): it changes only parse passes. Disable the collection of trace records and verify the candidate still produces the same canonical hash. Synthetic CPU ticks are not CPU-profiler measurements.

## Fragment F-a542a1c3e28f2756

### Loop routes

With tracing on, count loop visits in the [shared parse check](#shared-parse-check). Baseline parse visits 24,576 rows versus one stage and one release event. Parse-once visits 1,024 rows on the primary route. Record the fallback separately: it visits 1,024 rows with zero buffer stage/release events. All three hashes match. This verifies the fixture's explicit routes, not native compilation or compiler-selected paths.

### Instrumentation diff and overhead

Use [trace pair `parse-r1`](#hotspot-trace-and-removal) to identify parse as the hottest component. Instrumentation diff: enabling `trace` adds three phase/live-byte records and counters for buffer stage, row visits and buffer release; disabling it adds none. Time five traced/plain pairs on the unchanged baseline after excluded warm-ups, alternating order. Report the median of paired wall-time differences, not a ratio or an assumed positive cost. One run gave `-0.7084 ms`; this noisy signed value does not establish that tracing improves speed. Disable trace collection and verify byte-equivalent JSON output by hash against the same baseline artifact used in the [shared parse check](#shared-parse-check).

### Retention threshold

Before sampling, require an exact canonical output hash and elapsed gain of at least 10%, using `1 - candidate_median/baseline_median`. Time each arm over five completed stage/parse/release runs after warm-up, rotating order. The check times two separate changes against the same baseline (example median `5.6721 ms`):

| Single change | Example median | Gain | Correctness and decision |
| --- | ---: | ---: | --- |
| Parse once | 0.2862 ms | 94.95% | Hash matches; retain |
| Skip parse and emit no rows | 0.0014 ms | 99.98% | Hash differs; reject regardless of gain |

The test prints timings and hashes for both decisions and rejects a correct result below the threshold. The [shared parse check](#shared-parse-check) supplies the matched memory and routing evidence.

### Transfer trace and removal

`toy-transfer-r1` pins UTF-8 JSON fixture `{"revision":"toy-transfer-r1","phaseTicks":[["stage",2],["transfer",31],["parse",5],["release",2]],"byteCount":32}` (no newline) at SHA-256 `3bea1f148d6f5a43f67d6e284bc72f4071d0dd532f1cb9c16453b0a29e00b46a`. Transfer dominates the seeded trace at 31/40 ticks. Replaying the same 32-byte local copy with tracing adds four phase records including copied bytes; turning tracing off removes the records, not the copy. Measure five traced/plain wall-time pairs under that fixture revision: one run had median paired delta `-0.0001 ms`, too noisy to infer a speed effect. Removal restores the oracle output hash `a7644aa2176985e098858e44c9977fba367e5e0f86951dfe1faca603aac0d7d9`. The seeded ticks are distinct from the measured toggle overhead. Also run the [shared parse check](#shared-parse-check); the transfer replay is not a device benchmark.
