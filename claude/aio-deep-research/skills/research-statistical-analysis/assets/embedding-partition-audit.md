# Embedding partition audit

Use this replay to check observation-ID alignment and partition stability across seeds and neighborhood settings on fictional embedding receipts.

## Method and observables

- Join embeddings to metadata by unique observation ID (`align`) before comparing runs; reject duplicate observation IDs, duplicate metadata IDs, or missing/extra metadata (`IDs differ`).
- Record preprocessing, method, seed, neighborhood parameter, and partition rule.
- Compare memberships on the exact same observation IDs using pairwise co-membership disagreement (unaffected by label renaming).
- Distinguish seed changes at fixed neighborhood from neighborhood changes at fixed seed:
  - Changing only the seed at `neighbors = 2` (`reference` `[0, 0, 1, 1]` vs `seedOnly` `[8, 8, 3, 3]`) yields co-membership disagreement `0`.
  - Changing the neighborhood at fixed seed (`neighbors = 3`, `[2, 3, 2, 3]`) yields co-membership disagreement `4/6` (`> 0.25`).
- Do not infer effect sizes from distances or promote an unstable partition. The toy audits invented partition receipts; it does not run an embedding algorithm.

## Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, scientific support, or a package-specific embedding implementation.

The expression module case requires expression-specific inputs; both spectrum cases require spectrum-specific processing and match evidence; the instrument case requires human-trait orientation and validity diagnostics. Those units remain open rather than substituting toy joins, similarities, or coefficient checks for the requested domain evidence.
