# Local reproduction fixtures

From the checkout root, run the offline Node demo:

```text
node skills/research-result-reproduction/scripts/check-seeded-replay-and-model-receipts.mjs --demo
```

The demo uses fictional fixtures only and prints JSON. To compare already-recorded experiment identities and metrics instead, use `node skills/research-result-reproduction/scripts/check-reproduction.mjs WORKLIST.json`. That checker distinguishes declared substitutions and identity gaps, but does not execute reruns, validate notebook state or inspect provider receipts.

## Exact toy replay and five repeats

`replayToy(referenceSeeds, rerunSeeds)` uses three unsigned 32-bit seeds for three local streams. The split picks one held-out record, the initializer supplies the starting value, and the sampler draws twice with replacement from the remaining records. The measured quantity is the toy estimate, not held-out performance. Zero is a valid seed. Matching seeds and the same digest over the generated output give `exact-local-toy` within this invocation. Without a sampler seed the demo reports `blocked` without a rerun digest. It does not try a fallback generator.

`repeatToy(schedule)` takes five distinct pinned seed tuples and reports the estimates, their mean, and a separate nominal 95% Student t interval (4 degrees of freedom). The demo gives a mean of about 2.873 and interval [1.940, 3.806]. This illustrates the interval calculation for the mean toy estimate across seed draws; distinct tuples alone do not establish independent random replications or population coverage. The interval is not a replay criterion. No cross-runtime reproducibility is established.

## Offline model receipt comparison

`compareModelReceipts(reference, rerun)` expects declared input and prompt SHA-256 digests, a `modelRevision` string, and an optional nonnegative integer `usage` token count under the same counting convention. Matching request digests with different revisions are a model substitution; a changed request digest is a different request. Omitted or null usage is `unknown`; a measured zero stays `0`. No provider is contacted. Even matching declarations do not prove output identity or authenticate a receipt.

## Fixed regression-to-report example

`regressionFixture()` produces three payloads in the demo: a JSON ledger, a CSV coefficient table, and a plain-text coefficient plot. The same five sample IDs support the OLS slope of `2` and its nominal 95% t interval `[0.8379349136978913, 3.1620650863021087]`. The text plot rounds mark positions to tenths and carries the unrounded values separately. A second fit includes a duplicate predictor column; it records `fit-failed` without estimates or a substituted reduced fit. This only checks the intentionally duplicated column in the fixed toy, not general identifiability or interval coverage.

## Native checks still open

| Criterion prefix | Evidence still required |
| --- | --- |
| `0379f0f0` | A notebook that works with a stale in-memory parameter must fail in a clean kernel. An ordered rerun must bind the recorded parameter contract and regenerated export identity. |
| `2a388694` | Native pinned R restoration with a missing library, then a distinct stale-table regeneration outcome and rebuilt-table comparison against the pinned reference. A restoration failure is not a regeneration result. |
| `4fa18dcb` | A pinned R report rebuild must expose the effect of an undeclared changed input. The missing-library and stale-table checks also need distinct outcomes against the pinned reference. |
| `a8db6c36` | An out-of-order-only notebook must fail top-to-bottom in a clean kernel. An ordered rerun must record kernel, parameters and export status and identity. |
| `b33099bd` | A pinned Python notebook with a hidden seed and cached plot must fail the clean check, then bind the seed and regenerated plot to the recorded kernel. A clean ordered replay must also record the parameters and exported output identity. |

No Jupyter, Python, R restoration, Quarto or R Markdown execution was performed. The Node fixtures and generic identity comparison are not substitutes for that native evidence.
