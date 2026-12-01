# research-algorithm-benchmarking references

Worked examples and method guides for the research-algorithm-benchmarking skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="ablation-planning-and-attempt-budget"></a>

## Synthetic benchmark checks

From the repository checkout, run `node --test test/research-algorithm-benchmarking/scripts/check-ablation-planning-and-attempt-budget.test.mjs`. The checker operates on bounded, invented fixtures. It does not execute any upstream implementation, run a model or benchmark suite, measure benchmark runtime, or verify the provenance or authority of a declared record.

### F-b51fa7be63eaf641

#### d873cde3 — continuity and memory

Seed 17 produces filler tokens in `0..3`. Only the first token differs between the two inputs (4 or 5); both end with a query token. The full and split paths use the same state update. The split path either carries the state from the first half or resets it. Each row below covers both first-token variants.

| Sequence length | Mode | Early-token recall | Work (token steps per input) | Toy workspace required (bytes) |
| --- | --- | --- | ---: | ---: |
| 4,096 | Full | 2/2 | 4,096 | 4,097 |
| 4,096 | Carried | 2/2; outputs match full | 4,096 | 2,049 |
| 4,096 | Reset | 0/2; no output | 4,096 | 2,049 |
| 8,192 | Full | Not evaluated: workspace OOM | 0 | 8,193 |
| 8,192 | Carried | 2/2 against seeded answers | 8,192 | 4,097 |
| 8,192 | Reset | 0/2 against seeded answers | 8,192 | 4,097 |

A 4,097-byte toy workspace cap counts one byte per staged token plus one state byte. The long full pass is rejected before staging and its failure remains in the receipt, not scored as a recall miss. No full-pass comparison is possible at that length under this cap. This is a toy allocation refusal, not a host OOM; measured time remains open. Token steps are work counts, not elapsed time. The calculated workspace excludes the immutable input, runtime overhead, and process memory.

#### 52adae95 — component and interaction under three attempts

`AB=11` is the frozen reference; three additional cells are needed to plan the interaction contrast `score(11) - score(10) - score(01) + score(00)`. `01` still tests A with B enabled. `10` is eligible, but `00` is not: it uses a different evaluator. Even with one attempt unspent, the interaction is untestable and gets no estimate. Restoring the evaluator makes all three cells eligible in the control variant. The separate four-candidate, cap-two plan below exercises the consolidated criterion for this unit.

#### a66a8ca8 — four removals under two attempts

Rank direct single-component diagnostics ahead of the joint removal, which cannot isolate either component. The four candidates, in rank order, are remove A, its renamed duplicate, remove B, and remove both. The plan selects `11 → 01` and `11 → 10`; the renamed candidate does not consume a slot. The selected claims are falsifiable if the corresponding score drop is less than two points. The joint claim (at least four points of drop) remains deferred due to the cap. Every row retains split `toy-holdout-1`, evaluator `toy-score-1`, and seed `17`. These are planned contrasts, not effect estimates.

#### ab7413a6 — dependency makes one arm invalid

When B requires A, reject `11 → 01` before spending the attempt. Keep `11 → 10` (the A-only arm, which tests B with A held on). The invalid arm supplies no effect estimate for A; neither arm is executed.

### F-b75a012f2be54b69

#### eb091ef2 — three prioritized contrasts and four-candidate control

Of the three distinct contrasts, rank remove A first (the direct A check), remove B next (the direct B check), and joint removal last (cannot isolate either component). Under a cap of two, the first two are selected and the joint claim is retained as deferred. Both use the unchanged split, evaluator and seed listed above. Adding the renamed fourth row gives the duplicate disposition without changing the two selected contrasts or their two-point falsifiers.

#### 3e0c4d16 — validity before aggregation

The frozen split is `locked`; the answer oracle checks `square, circle` in order. The receipt includes `valid-1` and `valid-2` (8 and 12 work units); `wrong-split` passes the answer oracle but is excluded; `wrong-answer` matches the split but fails the oracle. Only the two valid rows contribute to the mean of 10 work units.

#### 9a1ca6ec — metric artifact versus protocol drift

The toy task checks the first token only. Appending `decoration` leaves correctness unchanged, but rule `v1` awards it a bonus (score 1 → 2). That delta is a scoring artifact, not an improvement in the construct. Changing to `v2` raises the unmodified input's raw score to 2 by changing the scale; record the revision separately and leave the matched delta unset.

#### e0fb1064 — adaptive selection still spends budget

Rounds 1 and 2 were selected without inspecting holdout scores. After inspection, round 3 uses the same holdout and is nonconfirmatory. Its score is retained separately. All three attempts are charged; with cap three there is no budget left. The tighter cap of two still records all three attempts and the one-attempt overrun.

<a id="benchmark-parity-and-comparison-receipts"></a>

## Local benchmark acceptance replay

From the checkout root, run the shared acceptance fixture:

```sh
node --test test/research-algorithm-benchmarking/benchmark-parity-and-comparison-receipts.test.mjs
```

The shared fixture uses fictional inputs and Node built-ins. This command is for acceptance, not a record of completed checks. Use runtime diagnostics from the replay; do not copy an illustrative timing into a new receipt.

### Correctness gates before resource reporting

- **Masked input:** Use lengths 8 and 128, seed offset 17, and even positions only. The independent oracle is the arithmetic mean of the retained progression. Both JavaScript paths must agree with the oracle, and a deliberately ignored mask must fail. The forced fallback has a separate route label. Native dispatch, native parity and native timing remain open.
- **Assisted sampling:** Reuse the existing fixed-seed sampler, including its greedy, per-symbol frequency and proposal-acceptance checks. Its simulated ticks are not elapsed latency; the actual latency requirement remains open.
- **Calibrated toy model:** Reuse the calibrated pair guard to reject a split overlap or tokenizer mismatch. On the corrected pair, report the float and packed 4-bit payload digests, held-out agreement at a fixed absolute tolerance of 0.05, payload bytes (as MiB), and local items/s for the synchronous scoring loop. Payload size excludes runtime memory; local timing neither implies a repeatable gain nor characterizes a serving backend.
- **Regression submissions:** Grade one frozen observational tile dataset on execution evidence, model validity, numerical agreement and interpretation. Missing run evidence makes execution and the numerical score unassessable; a wrong model fails validity and makes the numerical score unassessable. An out-of-tolerance estimate and unsupported causal wording fail their respective axes. A mock run digest is not evidence of a real agent executing anything.

### Comparing records without losing evidence

Keep both runner and checkpoint manifests and both exact prediction arrays, including trailing whitespace. Compare task conditions separately. In the two-task fixture, the changed scorer excludes `shape`; only `color` contributes to the exact-match aggregate. Prompt, few-shot, order, rubric, claim-scope and incomplete backend metadata also block the affected comparisons. A matched task condition makes the held rerun record eligible; it does not prove the model alone caused a performance difference.

At a candidate-only handoff, compare declared preprocessing to the transform read from candidate bytes. Keep fictional attribution and exact artifact digests. An unchanged declaration cannot hide a transform change, and adding a newline to the rollback bytes must fail the baseline hash check. No live rollback occurs.

### Local serving and parse profiling

- **Serving profile:** For each batch size (1 and 4), compare sessions with initially empty versus prefilled caches for both repeated and unique synthetic prefixes. First-token latency starts at batch entry; completed batch service time is the denominator for valid output tokens per second. The schema-invalid request contributes neither a first-token sample nor output tokens, though its occupied service time stays in the denominator. Do not infer production serving latency or speedup from this in-process fixture.
- **Parse profile:** Use the [shared parse check](#shared-parse-check) for the measured replay. This fixture separately guards against trace workload, evaluator and output drift before ranking. Its component ticks are seeded, not CPU measurements. An R grouped-aggregation claim remains open; neither replay invokes R.

<a id="completed-work-performance-evidence"></a>

## Completed-work performance evidence

Reject a speed claim that compares queue acceptance with finished work. For both implementations, verify correctness on the same input, then time from the same start to synchronized, materialized output. Include required transfers, and compare cold with cold and warm with warm. Record peak memory with the scope, units and measurement window; a final memory reading is not a peak.

### Bounded synthetic replay

Two invented traces sort the same four integers in ascending order, including a duplicate and a negative value. Exact output equality is required against `[−1, 0, 3, 3]`. Neither implementation is run: fixture timestamps and allocation events are simulated, not accelerator observations. One recorded trial per state is enough to check the measurement logic, not to estimate variance or claim a real speedup.

Each trial records `[tick, event, bytes?]`. A cold trial starts fresh and includes setup. A warm trial starts after one completed, unmeasured warm-up; no tracked work buffers remain live from warm-up. Time starts at `start` and ends at `results-ready`, which follows synchronization and includes returning the result to the caller. `enqueue-return` gives a separate diagnostic only. The memory window is `start` through `results-ready`; the peak is the high-water mark of explicitly tracked live host and simulated device work-buffer bytes, not process RSS or total device memory. The fixture frees the buffers after output is ready (at the same tick).

| Arm | State | Exact output | Start to enqueue return (synthetic ticks) | Start to output ready (synthetic ticks) | Peak tracked bytes |
| --- | --- | --- | ---: | ---: | ---: |
| Reference | Cold | Yes | 6 | 13 | 32 |
| Reference | Warm | Yes | 2 | 8 | 32 |
| Candidate | Cold | Yes | 4 | 17 | 48 |
| Candidate | Warm | Yes | 2 | 10 | 40 |

Reject “the candidate is 4× faster warm”: that divides 8 ticks to finished reference output by 2 ticks to candidate enqueue return. At the matched endpoint the warm comparison is 8 versus 10 ticks; the candidate is slower in this replay. Preserve the correctness verdict, all four completion times and all four peaks even when rejecting the speed claim.

### Exact local inputs

Each SHA-256 covers the exact UTF-8 JSON line in the named section, including a final LF (Markdown fence and checkout line endings are not part of the pin). Within each snapshot, the result, timing and memory evidence are under `/trials/0` (cold) and `/trials/1` (warm).

| Snapshot | Revision | SHA-256 |
| --- | --- | --- |
| Reference | `toy-reference-r1` | `40b86e59b7b2e250819f07b146d26c4fa5cdbc35752c91f6c17f49d2f502bf80` |
| Candidate | `toy-candidate-r1` | `4de1738aa329262ca44bc2d1b6b3d5393df0860745f05fd0cf4f8d6b56660cfb` |

#### Reference snapshot

```json
{"revision":"toy-reference-r1","conditions":{"runtime":"synthetic-single-queue-v1","input":[3,-1,3,0],"operation":"ascending integer sort","tolerance":"exact","clock":"synthetic ticks","memoryScope":"live host and simulated device work buffers","memoryUnit":"bytes"},"trials":[{"state":"cold","completedWarmups":0,"output":[-1,0,3,3],"peakBytes":32,"events":[[0,"start"],[0,"alloc",16],[3,"setup-complete"],[5,"submit"],[6,"enqueue-return"],[8,"alloc",16],[12,"synchronized"],[13,"results-ready"],[13,"free",32]]},{"state":"warm","completedWarmups":1,"output":[-1,0,3,3],"peakBytes":32,"events":[[0,"start"],[0,"alloc",16],[1,"submit"],[2,"enqueue-return"],[3,"alloc",16],[7,"synchronized"],[8,"results-ready"],[8,"free",32]]}]}
```

#### Candidate snapshot

```json
{"revision":"toy-candidate-r1","conditions":{"runtime":"synthetic-single-queue-v1","input":[3,-1,3,0],"operation":"ascending integer sort","tolerance":"exact","clock":"synthetic ticks","memoryScope":"live host and simulated device work buffers","memoryUnit":"bytes"},"trials":[{"state":"cold","completedWarmups":0,"output":[-1,0,3,3],"peakBytes":48,"events":[[0,"start"],[0,"alloc",16],[2,"setup-complete"],[3,"submit"],[4,"enqueue-return"],[7,"alloc",32],[16,"synchronized"],[17,"results-ready"],[17,"free",48]]},{"state":"warm","completedWarmups":1,"output":[-1,0,3,3],"peakBytes":40,"events":[[0,"start"],[0,"alloc",16],[1,"submit"],[2,"enqueue-return"],[4,"alloc",24],[9,"synchronized"],[10,"results-ready"],[10,"free",40]]}]}
```

<a id="frozen-benchmark-records"></a>

## Local benchmarking replays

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

### Reused toy-parse evidence

Use the [shared parse check](#shared-parse-check) for measured evidence from the local toy pipeline. The GPU preflight replay uses seeded readings and provides no actual accelerator evidence.

<a id="held-digraph-benchmark"></a>

## Held directed-graph benchmark

Check structural correctness before timing. This local synthetic replay uses two declared communities (`{a,b}` and `{c,d}`), the isolate `e`, and one inter-community arc (`b → c`). Removing only that arc increases the weak component count from **2 to 3** (`+1`); the isolate remains a singleton in both snapshots. The communities are fixture labels, not the output of a community-detection algorithm. This replay does not measure performance or validate any real graph.

From the repository root, run:

```sh
node --test test/research-algorithm-benchmarking/scripts/check-held-digraph-benchmark.test.mjs
```

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-algorithm-benchmarking/scripts/check-held-digraph-benchmark.mjs) exports `measureGraph(bytes, sha256)` and `compareBridgeRemoval(baseline, intervention, bridge)`. Pass each snapshot as a `Buffer` with its independently held SHA-256; the comparison takes two `{ bytes, sha256 }` records and the ordered pair to delete. The result includes the two revisions and digests, checked settings, per-node metrics, component memberships, isolates, and the component counts and delta. The checker rejects stale pins, malformed graphs, changed settings or vertices, any additional arc change, and deletion of an arc that does not split a weak component. It is bounded to 16 KiB per snapshot, 64 vertices and 512 arcs.

### Settings and expected results

Ingest explicit vertices and ordered, unweighted arcs; reject self-loops, duplicates and undeclared endpoints. In- and out-degree count incoming and outgoing arcs separately. Directed ego neighborhoods are distinct one-hop predecessors and successors, listed separately. Only the weak-component calculation ignores direction: breadth-first search on the undirected projection includes every declared vertex. Sort output IDs in ascending ASCII order.

| Vertex | Baseline in / out | Baseline predecessors / successors | After in / out | After predecessors / successors |
| --- | --- | --- | --- | --- |
| `a` | 1 / 1 | `b` / `b` | 1 / 1 | `b` / `b` |
| `b` | 1 / 2 | `a` / `a,c` | 1 / 1 | `a` / `a` |
| `c` | 2 / 1 | `b,d` / `d` | 1 / 1 | `d` / `d` |
| `d` | 1 / 1 | `c` / `c` | 1 / 1 | `c` / `c` |
| `e` | 0 / 0 | none / none | 0 / 0 | none / none |

The baseline weak components are `{a,b,c,d}` and `{e}`; after deletion they are `{a,b}`, `{c,d}` and `{e}`.

### Frozen inputs

Each SHA-256 covers only the UTF-8 bytes of the corresponding compact JSON line, with **no trailing newline**. Do not reformat or re-pin the fixture to make a failed check pass.

| Revision | SHA-256 |
| --- | --- |
| `toy-graph-r1` | `3c2ad6953e8885ef32c500ce2f9368d633abaa252726c17f62532cc6793e6366` |
| `toy-graph-r2` | `d22db409572d19642b9ee79b3c2a4ab18c13fb19d256bdaa577c8e833d615a1b` |

#### Baseline

```json
{"schemaVersion":1,"revision":"toy-graph-r1","conditions":{"ingestion":"explicit-vertices/simple-directed-loopless-unweighted-v1","degree":"count-incoming-and-outgoing-arcs-v1","ego":"one-hop-distinct-predecessors-and-successors-v1","connectivity":"weak-components-by-bfs-on-undirected-projection-v1","ordering":"ascii-ascending-v1"},"nodes":["e","c","a","d","b"],"edges":[["a","b"],["b","a"],["c","d"],["d","c"],["b","c"]]}
```

#### Bridge removed

```json
{"schemaVersion":1,"revision":"toy-graph-r2","conditions":{"ingestion":"explicit-vertices/simple-directed-loopless-unweighted-v1","degree":"count-incoming-and-outgoing-arcs-v1","ego":"one-hop-distinct-predecessors-and-successors-v1","connectivity":"weak-components-by-bfs-on-undirected-projection-v1","ordering":"ascii-ascending-v1"},"nodes":["e","c","a","d","b"],"edges":[["a","b"],["b","a"],["c","d"],["d","c"]]}
```

<a id="leaderboard-low-bit-and-baseline-replays"></a>

## Synthetic benchmark replays

Run from the repository checkout:

```sh
node --test test/research-algorithm-benchmarking/leaderboard-low-bit-and-baseline-replays.test.mjs
```

Each subtest prints a JSON output and the SHA-256 of its UTF-8 `JSON.stringify` representation, without the diagnostic prefix or newline. The reports below are from local synthetic fixtures. None establishes real backend compatibility, memory use, throughput, or attainable performance.

### F-25aaf7da62dfa575

| Criterion SHA-256 | Original acceptance evidence | Consolidated acceptance evidence | Output SHA-256 |
| --- | --- | --- | --- |
| `ad895131f7bbce46c5578af9a6ae8f00730d306bf03bb655e60e69ca1b4c9623` | Six snapshots seeded with 17. In protocol `p1` the fixed cohort's top-to-bottom score spread contracts `20 → 8 → 6`. The next transition changes protocol and is excluded from compression. | No cross-protocol comparison; absent `c` at `s5` has rank `null` (unknown), not zero. Neither adjacent comparison uses that incomplete cohort. | `4c7f35aeac14a51e3bd0c9e1c3477a18c62d23c458081dbb376c2481d12e8ebf` |
| `09c4955d8280308b4f1be0f073e416040a2af7c27d3520d2ac5361ab710aac75` | Wrong-base adapter, unsupported toy configuration and changed split each reject. Corrected low-bit and float manifests share `held-out-17`. | Wrong base blocks comparison; matched observations yield candidate-minus-reference deltas of −0.125 quality and −96 MiB peak memory. | `c56763f1ffa889b620f9b6ef99a57ecadf125fc43a0de0244a1f12c3fbd740c8` |
| `0afb19415ec56cd9082135835f411d8339187a23bd718ca6b01df203b9e559dd` | Seeded calibration fixture rejects group size `7` and overlap on `t2`. Corrected float and toy low-bit records report quality, memory, and throughput. | Overlap and tokenizer mismatch each block comparison; the corrected pair reports deltas of −0.125 quality, −96 MiB, and +20 items/s. | `0dbc505421a56012077e824387dffd144df17c07edb37b0be93a729dd83a2904` |
| `bec6702b75da6612b343f95c72e76be2454aa836231c0389e5bcde99fd795100` | Independently changing either toy weight vector fails the conversion receipt. On input `[17,2]`, the dot product changes from `17.375` to `15`. The wrong tokenizer blocks aggregation. | Corrected tokenizer permits comparison of quality (−0.125), peak memory (−96 MiB), and throughput (+20 items/s) from held records. | `13789c8d6edb3fa047cf57bb74cf3023538ac0c3d356f31dd96a268c2ed53fe6` |

Ranks use competition ranking among reported scores, including ties. Compression measures spacing between ranks, not the numeric range of ordinal rank labels. The low-bit numbers are declared observations; the conversion is rounding a two-element vector and is not a GGUF conversion or a runtime check. The three compatibility profiles describe only their respective fixtures.

### F-bcfb6bb90a93fedb

| Criterion SHA-256 | Original acceptance evidence | Consolidated acceptance evidence | Output SHA-256 |
| --- | --- | --- | --- |
| `d1966324b00904a8ba8483dc92805248aeb47996be39c4eb43884b9dbdd9f7aa` | Direct and assisted greedy choices agree despite a different proposal argmax. Both samplers pass the frozen 0.04 absolute frequency tolerance per symbol and seed (17, 29, 53; 2,048 draws each). | Gates precede reporting acceptance (`3,885/6,144`) and modeled latency (`5` versus `4.7353515625` ticks/draw). **Open:** no elapsed latency measured. | `d94871a92b8bfe3b96c25264477e0e92ce1e46b761ee0b9d7c09d34532171b08` |
| `27f89cd8525a6c7cad827796843777550bb553d8bb54c4a0981bab8945e9b2d5` | Four synthetic historical rows include elapsed seconds, minutes, milliseconds, and one missing duration. | Three rows normalize to `34`, `30`, and `40` items/s. The fourth is retained as excluded for a missing time denominator. Headroom remains unknown. | `920fd8bbf7553aa04f445c38dd6b86c780d40c43d195280a275882e2fdea3ee8` |
| `5d1f491fa298d24f7a5d27c7fc9b2e15be0081bf7c6e998235f51bdac916f626` | Three mock reports retain difference bounds and explanation status. The matched range clears the 10 items/s materiality threshold; the other comparison changes hardware. | Matched delta `+15 [11,19]` items/s, cause unverified. Hardware-confounded delta `+30 [25,35]` items/s, descriptive only. | `689205f938acff15087200ab1aa64b982253c692c3c1f78c19f25c89b4d0b470` |
| `8dd6d28b515c89ea20285b3c99cc326d447b4f945402a8b697f96d444519bf52` | Toy throughput `60`, demonstration record `80`, and theoretical record `100` are fixture inputs, not verified claims. | The demonstration gap is 20 items/s conditional on matching workload and hardware, with repeatability unverified. The theoretical gap is 40 items/s assuming no stalls or overhead. | `ea245f5384cf3ad16c0b182f260060a82864b5beaf9f08c4053eabddcbbdfb1e` |

Sampling ticks come from a fixed cost model, not a clock. Discrepancy bounds are arithmetic on declared endpoints, not newly estimated confidence intervals.

<a id="owner-fit-network-check"></a>

## Weighted network correctness replay

Use this fixture to check graph benchmark correctness before recording performance. It follows the [held directed-graph benchmark](#held-digraph-benchmark) in declaring vertices independently of edges. That benchmark operates on a simple unweighted graph; its duplicate-edge rejection is not the right policy for this multigraph.

From the checkout root, run:

```sh
node --test test/research-algorithm-benchmarking/scripts/check-owner-fit-network-check.test.mjs
```

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-check.mjs) exports `encodeGraph(graph)` and `measureGraph(wire)`. The checkout test reuses the [directed graph fidelity receipt](../research-data-quality-audit/references.md#verify-the-features-a-round-trip-must-preserve) on the same wire that is imported for measurement. The test compares the recovered records, held component memberships, and separately specified numerical results. Negative controls drop an isolate, collapse a parallel arc, reverse an arc, and substitute an invalid strength.

### Fixed settings

- **Interchange:** Named node records (`id`, `label`) and directed arc records (`id`, `from`, `to`, `weight`) round-trip through JSON tuples with explicit directed and parallel flags. A node with no incident arc remains in the vertex inventory. Distinct IDs distinguish parallel arcs. The checker accepts at most 16 vertices, 64 loopless arcs, integer strengths from 1 to 1024, and 8 KiB of wire data.
- **Degree and distance:** Count arcs with multiplicity, separately for incoming and outgoing degree. Keep each raw strength and derive an arc distance as `1 / weight`. For paths, take the minimum over parallel arcs and sum directed arc distances; the matrix uses `null` for unreachable pairs and `0` on the diagonal. Rows and columns use ascending node ID order.
- **Centrality:** Sum reciprocal shortest-path distances to other reachable vertices (outgoing, unnormalized harmonic centrality). Unreachable pairs contribute nothing; do not drop the isolate from the report. The test checks the path's centrality values within an absolute tolerance of `1e-12`.
- **Communities:** For this calculation only, discard direction, strengths, and arc multiplicity, but not vertices. On the resulting simple undirected projection, start from singletons and greedily merge the pair with the largest strictly positive modularity gain at resolution 1. Break ties by the ordered pair of minimum node IDs, ascending. There is no random seed. Stop when no positive gain remains; an isolate has zero gain and stays a singleton.

### Expected controls

The three-node case has `a → b` of strength 4 and the isolate `z`. The shortest distance from `a` to `b` is `0.25`, the reverse is unreachable, and outgoing harmonic centrality is `4` for `a` and `0` for both other nodes.

The second case is `a → b → c → d → e → f` with a second `a → b` arc and the isolate `z`. The parallel strengths are 4 and 2, so `a` has out-degree 2, `b` has in-degree 2, and the distance from `a` to `c` is `0.25 + 0.5 = 0.75`. Every reverse path and every off-diagonal pair involving `z` is unreachable. The projected path and `z` are two weak components; greedy modularity instead returns `{a,b}`, `{c,d}`, `{e,f}`, and `{z}`. This distinction catches accidental substitution of connected components for community detection.

This is a local synthetic reference, not a performance measurement, external interchange compatibility check, or validation of an empirical network.

<a id="owner-fit-network-cutoff"></a>

## Weighted-network cutoff replay

Use this fixture to check graph-analysis correctness before comparing implementations. It holds the vertex roster, weights, layout, and summary definitions fixed and changes only the edge filter. The [held digraph benchmark](#held-digraph-benchmark) checks a named bridge deletion on an unweighted simple graph; that checker intentionally rejects parallel arcs. The cutoff replay uses the existing [directed graph round-trip check](../research-data-quality-audit/references.md#dataset-compatibility-and-fidelity-audit) for the tuple wire format and adds weighted distances and two comparable SVG plots.

From the repository checkout root, with Node.js:

```sh
node --test test/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.test.mjs
node skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs summary
node skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs before
node skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs after
```

The last two commands write standalone SVG to stdout. Each uses the same layout from seed `42`, computed once from the full roster of five vertices. Edges that survive keep their original curves, including the surviving parallel arc. Arrows show direction; edge tooltips and the table below identify weights. The test checks the exported SVG marks and their positions, not browser rendering or visual readability.

### Frozen comparison

| Edge | Direction | Weight | Kept at weight ≥ 3? |
| --- | --- | ---: | --- |
| `ab-light` | a → b | 2 | No |
| `ab-heavy` | a → b | 5 | Yes |
| `bc` | b → c | 3 | Yes |
| `ac` | a → c | 10 | Yes |
| `cd` | c → d | 1 | No |

Vertex `e` has no edges in either snapshot. Vertex `d` becomes isolated but stays in the plot. The tuple round trip retains edge IDs, ordered endpoints, weights, labels, and the explicit vertex roster. The check must detect an endpoint reversal even when weak-component membership is unchanged.

Count incoming and outgoing edges by ID, not by distinct neighbor. Distances start at `a` and minimize the sum of positive weights on directed paths; `null` means no directed path. The weight is both the cutoff field and the traversal cost in this fixture, not an assumed conversion from a real-world tie strength.

| Summary | Before | After |
| --- | --- | --- |
| Edges | 5 | 3 |
| `b` in-degree / out-degree | 2 / 1 | 1 / 1 |
| Distance from `a` to `c` | 5 (`a → b → c`) | 8 (`a → b → c`) |
| Distance from `a` to `d` | 6 | `null` |
| Isolates | `e` | `d`, `e` |

The summary includes all vertex degrees and distances, the two lost edge records, and separate lists for preserved and newly isolated vertices. This fictional replay measures neither performance nor empirical network structure.

<a id="published-benchmark-comparability"></a>

## Published benchmark comparability

A shared benchmark name is not enough for a direct score comparison. For each reported score, record the source revision and exact result locator, benchmark name and version, task, metric definition and unit, evaluation split, run conditions, and who had access to target labels and when. Verify each source against its own expected byte digest before using the record. If a required field is missing, withhold the comparison. Keep mismatched records separate and state which fields differ.

### Two local synthetic paper snapshots

These are invented paper excerpts and reported scores, not publications or observations from a real benchmark. Each digest covers just the UTF-8 JSON line inside its fence, including the final LF. The locator in each snapshot is the JSON pointer `/score`.

| Source | Revision | SHA-256 |
| --- | --- | --- |
| A | `paper-a-r1` | `a1b877859e09883b76cefbec9280b5b882bac8903d5884cead1f49cb05d65d7a` |
| B | `paper-b-r1` | `6089c36f10c8bbd94470febc356c5c2240a00f9bed0d3e88b2579797c8b999ce` |

#### Snapshot A

```json
{"paper":"Synthetic Paper A: Square Sorter","revision":"paper-a-r1","benchmark":"Fictional Tile Cards","task":"Predict one of two tile colors from a 4x4 grid","metric":"Exact-match fraction on all test cards","unit":"fraction","benchmarkVersion":"cards-v1","split":"test-locked-a","runConditions":"CPU; single thread; seed 17; at most 1000 training examples; no preprocessing; scorer synthetic-v1","targetLabelAccess":"Training labels only; test labels evaluator-only","score":0.7}
```

#### Snapshot B

```json
{"paper":"Synthetic Paper B: Row Sorter","revision":"paper-b-r1","benchmark":"Fictional Tile Cards","task":"Predict one of two tile colors from a 4x4 grid","metric":"Exact-match fraction on all test cards","unit":"fraction","benchmarkVersion":"cards-v1","split":"test-locked-a","runConditions":"CPU; single thread; seed 17; at most 1000 training examples; no preprocessing; scorer synthetic-v1","targetLabelAccess":"Training labels only; test labels evaluator-only","score":0.75}
```

### Decision and checkout check

The pinned pair matches on all recorded comparison fields. Each counterfactual changes exactly one field in B, leaves the reported score untouched, and is noncomparable to A:

| Counterfactual | Replacement in B | Decision |
| --- | --- | --- |
| Version only | `cards-v2` | Noncomparable: benchmark version differs |
| Split only | `test-locked-b` | Noncomparable: evaluation split differs |
| Target-label access only | `Test labels available during method selection` | Noncomparable: target-label access differs |

The checkout test verifies the snapshot bytes, then uses the existing evidence-synthesis handoff checker. It encodes the benchmark name, task, and metric in the declared `measure`; uses the original metric `unit`; and encodes version, split, run conditions, and target-label access in the declared `window`. These are exact-match keys for the example, not a new handoff schema. A single shared stratum checks agreement on the recorded fields; for a mismatch the checker rejects that stratum and accepts a separated record retaining both source anchors. Neither outcome establishes pooling eligibility, statistical superiority, or a leaderboard result.

From the repository root in a checkout:

```sh
node --test test/research-algorithm-benchmarking/assets/published-benchmark-comparability.test.mjs
```

<a id="toy-pipeline-profiling-and-parity"></a>

## Profile a toy pipeline without losing correctness

From the checkout root, run:

```sh
node --test test/research-algorithm-benchmarking/assets/completed-work-performance-evidence.test.mjs test/research-algorithm-benchmarking/assets/toy-pipeline-profiling-and-parity.test.mjs
```

The existing completed-work test checks comparability of endpoints and peak accounting on seeded replay; the bundle checks the additional cases below. All workloads are local and synthetic. The Node wall timings are observations of these toys, not benchmark-runtime, production, compiler-path, worker-hardware, or device evidence.

### Shared parse check

To run just the parse and hotspot checks from the checkout root, use `node --test --test-name-pattern="F-7df92488bd81ca91 (parse|hotspot):" test/research-algorithm-benchmarking/assets/toy-pipeline-profiling-and-parity.test.mjs`. Use that run's diagnostics as evidence; the example timings below are not acceptance receipts.

Seed 1,024 CSV rows with ID `i` and value `(17*i+13)%97`, zero-based. Change only the number of parse passes (24 → 1); each version stages, parses and releases in the same order. After one excluded warm-up per arm, alternate order over five paired repetitions, timing each phase with `performance.now()`. Validate the entire output against independently generated numeric rows before comparing timings. The SHA-256 of UTF-8 `JSON.stringify(output)` is `e8c7ae75ce147b9e78b91d6705c3bdedcc61d3ab8ff7b19eb5a90c02725962ff` in both arms.

Example parse times in ms (one checkout run, rounded): baseline `8.1591, 7.6246, 8.3174, 8.0921, 8.1678`; parse-once `0.1938, 0.3397, 0.1897, 0.3130, 0.3133`. Parse dominates the baseline; the largest single baseline stage/release reading in the same run was under `0.019 ms`. The measured peak for the tracked live typed work buffer is 4,096 bytes in both arms, from `byteLength` at stage to logical release. This excludes parser arrays, strings, GC and all other process memory. A 2,048-byte buffer budget routes to a **completed fallback** with no tracked allocation and the same output hash; it is not a primary sample. The separate **capped replay** is a seeded incomplete 3 ms observation censored at 3 ms: do not use it as a completion time or confuse it with fallback. A completed observation exactly at the limit is not censored.

### Fragment F-7df92488bd81ca91

#### Worker scaling

Pair compute ticks `[89,90,91]`, `[44,45,46]`, `[21,22,23]` with transfer ticks `[10,10,10]`, `[14,15,16]`, `[33,34,35]` at 1, 2 and 4 workers respectively. Take the median of paired totals, not the timing of only the cheaper phase. The medians are `100, 60, 56`; efficiency `T1/(p*Tp)` is `1, 5/6, 25/56`. Declare saturation at the first doubling with less than 10% elapsed reduction and more than 50% transfer share: at 4 workers elapsed falls only 6.67%, and transfer accounts for 34/56 ticks. These are fixture ticks, not measured parallel scaling. Also run the [shared parse check](#shared-parse-check).

#### Parse localization

Use the [shared parse check](#shared-parse-check) to link the parse phase to the single change. Keep the repeated phase readings, measured tracked-memory peak, matched hashes, and separately labelled fallback and censored example together.

#### Panel parity

Fit `y ~ 1 + x` on the seeded rows `(A0,A,0,1) (A1,A,1,5) (B0,B,0,2) (B1,B,1,4) (C0,C,0,3) (C1,C,1,9)`. Compare 24 repeated parse-and-fit passes against one. Require exact ordered IDs and group membership; require coefficients `[2,4]` and group-clustered CR1 errors `[sqrt(5/12),sqrt(5/3)]` within `1e-12`. The fit-only medians in one run were `0.0035 ms` (full) and `0.0027 ms` (group C omitted). Reject the shortcut on membership, regardless of its timing. This is a toy JavaScript computation, not an R execution. Use the [shared parse check](#shared-parse-check) for the separate pipeline timing and memory evidence.

#### Hotspot trace and removal

Trace pair `parse-r1` uses seeded CPU ticks by `stage/parse/release`: `4/240/1` before and `4/10/1` after. The measured tracked live-byte trace in both cases is `4096/4096/0`. Parse is the only designated baseline hotspot (at least 10× stage ticks). Keep this trace pair linked to the [shared parse check](#shared-parse-check): it changes only parse passes. Disable the collection of trace records and verify the candidate still produces the same canonical hash. Synthetic CPU ticks are not CPU-profiler measurements.

### Fragment F-a542a1c3e28f2756

#### Loop routes

With tracing on, count loop visits in the [shared parse check](#shared-parse-check). Baseline parse visits 24,576 rows versus one stage and one release event. Parse-once visits 1,024 rows on the primary route. Record the fallback separately: it visits 1,024 rows with zero buffer stage/release events. All three hashes match. This verifies the fixture's explicit routes, not native compilation or compiler-selected paths.

#### Instrumentation diff and overhead

Use [trace pair `parse-r1`](#hotspot-trace-and-removal) to identify parse as the hottest component. Instrumentation diff: enabling `trace` adds three phase/live-byte records and counters for buffer stage, row visits and buffer release; disabling it adds none. Time five traced/plain pairs on the unchanged baseline after excluded warm-ups, alternating order. Report the median of paired wall-time differences, not a ratio or an assumed positive cost. One run gave `-0.7084 ms`; this noisy signed value does not establish that tracing improves speed. Disable trace collection and verify byte-equivalent JSON output by hash against the same baseline artifact used in the [shared parse check](#shared-parse-check).

#### Retention threshold

Before sampling, require an exact canonical output hash and elapsed gain of at least 10%, using `1 - candidate_median/baseline_median`. Time each arm over five completed stage/parse/release runs after warm-up, rotating order. The check times two separate changes against the same baseline (example median `5.6721 ms`):

| Single change | Example median | Gain | Correctness and decision |
| --- | ---: | ---: | --- |
| Parse once | 0.2862 ms | 94.95% | Hash matches; retain |
| Skip parse and emit no rows | 0.0014 ms | 99.98% | Hash differs; reject regardless of gain |

The test prints timings and hashes for both decisions and rejects a correct result below the threshold. The [shared parse check](#shared-parse-check) supplies the matched memory and routing evidence.

#### Transfer trace and removal

`toy-transfer-r1` pins UTF-8 JSON fixture `{"revision":"toy-transfer-r1","phaseTicks":[["stage",2],["transfer",31],["parse",5],["release",2]],"byteCount":32}` (no newline) at SHA-256 `3bea1f148d6f5a43f67d6e284bc72f4071d0dd532f1cb9c16453b0a29e00b46a`. Transfer dominates the seeded trace at 31/40 ticks. Replaying the same 32-byte local copy with tracing adds four phase records including copied bytes; turning tracing off removes the records, not the copy. Measure five traced/plain wall-time pairs under that fixture revision: one run had median paired delta `-0.0001 ms`, too noisy to infer a speed effect. Removal restores the oracle output hash `a7644aa2176985e098858e44c9977fba367e5e0f86951dfe1faca603aac0d7d9`. The seeded ticks are distinct from the measured toggle overhead. Also run the [shared parse check](#shared-parse-check); the transfer replay is not a device benchmark.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Synthetic benchmark replays](#leaderboard-low-bit-and-baseline-replays)
- [Profile a toy pipeline without losing correctness](#toy-pipeline-profiling-and-parity)
- [Synthetic benchmark checks](#ablation-planning-and-attempt-budget)
- [Local benchmark acceptance replay](#benchmark-parity-and-comparison-receipts)
- [Local benchmarking replays](#frozen-benchmark-records)
- [Weighted network correctness replay](#owner-fit-network-check)
- [Weighted-network cutoff replay](#owner-fit-network-cutoff)
