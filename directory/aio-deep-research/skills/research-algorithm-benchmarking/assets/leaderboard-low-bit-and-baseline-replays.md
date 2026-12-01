# Synthetic benchmark replays

Run from the repository checkout:

```sh
node --test test/research-algorithm-benchmarking/leaderboard-low-bit-and-baseline-replays.test.mjs
```

Each subtest prints a JSON output and the SHA-256 of its UTF-8 `JSON.stringify` representation, without the diagnostic prefix or newline. The reports below are from local synthetic fixtures. None establishes real backend compatibility, memory use, throughput, or attainable performance.

## F-25aaf7da62dfa575

| Criterion SHA-256 | Original acceptance evidence | Consolidated acceptance evidence | Output SHA-256 |
| --- | --- | --- | --- |
| `ad895131f7bbce46c5578af9a6ae8f00730d306bf03bb655e60e69ca1b4c9623` | Six snapshots seeded with 17. In protocol `p1` the fixed cohort's top-to-bottom score spread contracts `20 → 8 → 6`. The next transition changes protocol and is excluded from compression. | No cross-protocol comparison; absent `c` at `s5` has rank `null` (unknown), not zero. Neither adjacent comparison uses that incomplete cohort. | `4c7f35aeac14a51e3bd0c9e1c3477a18c62d23c458081dbb376c2481d12e8ebf` |
| `09c4955d8280308b4f1be0f073e416040a2af7c27d3520d2ac5361ab710aac75` | Wrong-base adapter, unsupported toy configuration and changed split each reject. Corrected low-bit and float manifests share `held-out-17`. | Wrong base blocks comparison; matched observations yield candidate-minus-reference deltas of −0.125 quality and −96 MiB peak memory. | `c56763f1ffa889b620f9b6ef99a57ecadf125fc43a0de0244a1f12c3fbd740c8` |
| `0afb19415ec56cd9082135835f411d8339187a23bd718ca6b01df203b9e559dd` | Seeded calibration fixture rejects group size `7` and overlap on `t2`. Corrected float and toy low-bit records report quality, memory, and throughput. | Overlap and tokenizer mismatch each block comparison; the corrected pair reports deltas of −0.125 quality, −96 MiB, and +20 items/s. | `0dbc505421a56012077e824387dffd144df17c07edb37b0be93a729dd83a2904` |
| `bec6702b75da6612b343f95c72e76be2454aa836231c0389e5bcde99fd795100` | Independently changing either toy weight vector fails the conversion receipt. On input `[17,2]`, the dot product changes from `17.375` to `15`. The wrong tokenizer blocks aggregation. | Corrected tokenizer permits comparison of quality (−0.125), peak memory (−96 MiB), and throughput (+20 items/s) from held records. | `13789c8d6edb3fa047cf57bb74cf3023538ac0c3d356f31dd96a268c2ed53fe6` |

Ranks use competition ranking among reported scores, including ties. Compression measures spacing between ranks, not the numeric range of ordinal rank labels. The low-bit numbers are declared observations; the conversion is rounding a two-element vector and is not a GGUF conversion or a runtime check. The three compatibility profiles describe only their respective fixtures.

## F-bcfb6bb90a93fedb

| Criterion SHA-256 | Original acceptance evidence | Consolidated acceptance evidence | Output SHA-256 |
| --- | --- | --- | --- |
| `d1966324b00904a8ba8483dc92805248aeb47996be39c4eb43884b9dbdd9f7aa` | Direct and assisted greedy choices agree despite a different proposal argmax. Both samplers pass the frozen 0.04 absolute frequency tolerance per symbol and seed (17, 29, 53; 2,048 draws each). | Gates precede reporting acceptance (`3,885/6,144`) and modeled latency (`5` versus `4.7353515625` ticks/draw). **Open:** no elapsed latency measured. | `d94871a92b8bfe3b96c25264477e0e92ce1e46b761ee0b9d7c09d34532171b08` |
| `27f89cd8525a6c7cad827796843777550bb553d8bb54c4a0981bab8945e9b2d5` | Four synthetic historical rows include elapsed seconds, minutes, milliseconds, and one missing duration. | Three rows normalize to `34`, `30`, and `40` items/s. The fourth is retained as excluded for a missing time denominator. Headroom remains unknown. | `920fd8bbf7553aa04f445c38dd6b86c780d40c43d195280a275882e2fdea3ee8` |
| `5d1f491fa298d24f7a5d27c7fc9b2e15be0081bf7c6e998235f51bdac916f626` | Three mock reports retain difference bounds and explanation status. The matched range clears the 10 items/s materiality threshold; the other comparison changes hardware. | Matched delta `+15 [11,19]` items/s, cause unverified. Hardware-confounded delta `+30 [25,35]` items/s, descriptive only. | `689205f938acff15087200ab1aa64b982253c692c3c1f78c19f25c89b4d0b470` |
| `8dd6d28b515c89ea20285b3c99cc326d447b4f945402a8b697f96d444519bf52` | Toy throughput `60`, demonstration record `80`, and theoretical record `100` are fixture inputs, not verified claims. | The demonstration gap is 20 items/s conditional on matching workload and hardware, with repeatability unverified. The theoretical gap is 40 items/s assuming no stalls or overhead. | `ea245f5384cf3ad16c0b182f260060a82864b5beaf9f08c4053eabddcbbdfb1e` |

Sampling ticks come from a fixed cost model, not a clock. Discrepancy bounds are arithmetic on declared endpoints, not newly estimated confidence intervals.

