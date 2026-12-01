# Completed-work performance evidence

Reject a speed claim that compares queue acceptance with finished work. For both implementations, verify correctness on the same input, then time from the same start to synchronized, materialized output. Include required transfers, and compare cold with cold and warm with warm. Record peak memory with the scope, units and measurement window; a final memory reading is not a peak.

## Bounded synthetic replay

Two invented traces sort the same four integers in ascending order, including a duplicate and a negative value. Exact output equality is required against `[−1, 0, 3, 3]`. Neither implementation is run: fixture timestamps and allocation events are simulated, not accelerator observations. One recorded trial per state is enough to check the measurement logic, not to estimate variance or claim a real speedup.

Each trial records `[tick, event, bytes?]`. A cold trial starts fresh and includes setup. A warm trial starts after one completed, unmeasured warm-up; no tracked work buffers remain live from warm-up. Time starts at `start` and ends at `results-ready`, which follows synchronization and includes returning the result to the caller. `enqueue-return` gives a separate diagnostic only. The memory window is `start` through `results-ready`; the peak is the high-water mark of explicitly tracked live host and simulated device work-buffer bytes, not process RSS or total device memory. The fixture frees the buffers after output is ready (at the same tick).

| Arm | State | Exact output | Start to enqueue return (synthetic ticks) | Start to output ready (synthetic ticks) | Peak tracked bytes |
| --- | --- | --- | ---: | ---: | ---: |
| Reference | Cold | Yes | 6 | 13 | 32 |
| Reference | Warm | Yes | 2 | 8 | 32 |
| Candidate | Cold | Yes | 4 | 17 | 48 |
| Candidate | Warm | Yes | 2 | 10 | 40 |

Reject “the candidate is 4× faster warm”: that divides 8 ticks to finished reference output by 2 ticks to candidate enqueue return. At the matched endpoint the warm comparison is 8 versus 10 ticks; the candidate is slower in this replay. Preserve the correctness verdict, all four completion times and all four peaks even when rejecting the speed claim.

## Exact local inputs

Each SHA-256 covers the exact UTF-8 JSON line in the named section, including a final LF (Markdown fence and checkout line endings are not part of the pin). Within each snapshot, the result, timing and memory evidence are under `/trials/0` (cold) and `/trials/1` (warm).

| Snapshot | Revision | SHA-256 |
| --- | --- | --- |
| Reference | `toy-reference-r1` | `40b86e59b7b2e250819f07b146d26c4fa5cdbc35752c91f6c17f49d2f502bf80` |
| Candidate | `toy-candidate-r1` | `4de1738aa329262ca44bc2d1b6b3d5393df0860745f05fd0cf4f8d6b56660cfb` |

### Reference snapshot

```json
{"revision":"toy-reference-r1","conditions":{"runtime":"synthetic-single-queue-v1","input":[3,-1,3,0],"operation":"ascending integer sort","tolerance":"exact","clock":"synthetic ticks","memoryScope":"live host and simulated device work buffers","memoryUnit":"bytes"},"trials":[{"state":"cold","completedWarmups":0,"output":[-1,0,3,3],"peakBytes":32,"events":[[0,"start"],[0,"alloc",16],[3,"setup-complete"],[5,"submit"],[6,"enqueue-return"],[8,"alloc",16],[12,"synchronized"],[13,"results-ready"],[13,"free",32]]},{"state":"warm","completedWarmups":1,"output":[-1,0,3,3],"peakBytes":32,"events":[[0,"start"],[0,"alloc",16],[1,"submit"],[2,"enqueue-return"],[3,"alloc",16],[7,"synchronized"],[8,"results-ready"],[8,"free",32]]}]}
```

### Candidate snapshot

```json
{"revision":"toy-candidate-r1","conditions":{"runtime":"synthetic-single-queue-v1","input":[3,-1,3,0],"operation":"ascending integer sort","tolerance":"exact","clock":"synthetic ticks","memoryScope":"live host and simulated device work buffers","memoryUnit":"bytes"},"trials":[{"state":"cold","completedWarmups":0,"output":[-1,0,3,3],"peakBytes":48,"events":[[0,"start"],[0,"alloc",16],[2,"setup-complete"],[3,"submit"],[4,"enqueue-return"],[7,"alloc",32],[16,"synchronized"],[17,"results-ready"],[17,"free",48]]},{"state":"warm","completedWarmups":1,"output":[-1,0,3,3],"peakBytes":40,"events":[[0,"start"],[0,"alloc",16],[1,"submit"],[2,"enqueue-return"],[4,"alloc",24],[9,"synchronized"],[10,"results-ready"],[10,"free",40]]}]}
```
