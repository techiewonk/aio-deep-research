# Bounded research code fixtures

From the repository checkout root, run `node --test test/research-code-testing/property-mutant-and-worker-fault-checks.test.mjs`. The latest focused run passed eight checks. All inputs are synthetic; no external runtime, worker process, provider, or network service is needed. Test diagnostics retain the witnesses and observations. An intentionally incorrect calculation is a negative control, not a defect found in production code.

## Generated inputs and serial progress — `F-0d70c51df72b9778`

Each generated-input check restarts at `0x41c0ffee` and samples 32 inputs. Diagnostics list zero-based executed, discarded, and negative-control mismatch IDs. Each generator is also tested with an impossible precondition: 0 executed, 32 discarded, and a rejected run. Shrinking checks single deletions, not a general proof of minimality across different inputs.

| Unit | Original check | Consolidated evidence |
| --- | --- | --- |
| `964875be…` | The integer sum agrees across every permutation of each eligible vector. Only 32 vectors of length 0–5 from integers −3 to 3 were sampled, and vectors of length below 2 were discarded. | 18 executed, 14 discarded. The first-item negative control gives `2` versus `-2` on the minimized witness `[2,-2]` and its reversal. The all-discarded run fails. |
| `d1ea5507…` | Single synthetic rows use one to three cells from `''`, `a`, and `b,c`. Some rows contain both an empty cell and a quoted comma. The source cell arrays supply the oracle; all 32 valid case IDs ran. | 32 executed, 0 discarded. Splitting the minimized row `"b,c"` on commas gives 2 cells instead of 1. The toy quote-aware parser recovers the source array on all executed rows; the all-discarded run fails. This is not a general CSV parser. |
| `dd9cdb68…` | Seeded paired lists include equal and unequal lengths. The minimized mismatch `[[-1],[]]` is rejected by the strict counting rule; truncation instead returns `0`. | 30 executed, 2 discarded (both lists empty). Neither single deletion can preserve the mismatch. The all-discarded run fails. |
| `675203f6…` | The finite queue retries `b` after a transient failure and completes `a,b,c`. Completed counts are `0,1,1,2,3`. A retry cap of zero stops at the transient failure with only `a` in the output. | Poll exhaustion also returns partial output, but has its own status. An absent poll cap is rejected. Concurrency is inapplicable to this serial replay. |

## Reused queue and separate boundary checks — `F-89d6b8c6ea4030ec`

| Unit | Original check | Consolidated evidence |
| --- | --- | --- |
| `adac8cb1…` | The synthetic worker record has no poll cap; that omission is reported even though a separate replay with a supplied cap terminates in four attempts. Concurrency is inapplicable for this serial worker. | Reuses the first fragment’s queue and the same transient failure: progress is `0,1,1,2,3`. The cap used to bound the replay does not repair the worker record. |
| `df041348…` | In a seeded, interleaved two-worker simulation, `w0` stops after committing partition `a` but before acknowledging it. `w1` retries `a` and completes all outstanding work. | Results reconcile to exactly one row for each partition: `a=6`, `b=7`, `c=8`. Duplicate and missing rows are rejected. The simulation does not establish real thread safety, durable persistence, or distributed recovery. |
| `ddecd96b…` | The local numerical suite consists of the UTF-8 bytes `[[9,10],[6,10],[8,10]]` with no trailing newline. Ratios above, below, and exactly at `4/5` are evaluated separately using integer arithmetic. | `9/10` accepted, `6/10` rejected, `8/10` ambiguous. Both a newline-only edit and a value edit fail the SHA-256 check before classification. Pinned digest: `f7503ff8827dad7bd4e1dc80502cf332c2e56775727d564a3f68469c3a2630de`. |
| `8a7f2a5b…` | Replay the seeded input `[0,-1,-2]` from frozen JSON and from an independent local map. Computing the sum of squares gives `5` with either adapter. Explicit filesystem and network attempts hit throwing stubs; none perform I/O. | Both adapters preserve the result. The restricted script runner rejects the static `fixture-provider` import before evaluation. It checks only these fixture boundaries, not arbitrary JavaScript isolation or production provider wiring. |

## Verification scope

This local replay checks only the synthetic fixtures above. No upstream sources were read or executed, and the replay does not provide external verification.
