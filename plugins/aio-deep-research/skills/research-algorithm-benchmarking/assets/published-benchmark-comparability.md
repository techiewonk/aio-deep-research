# Published benchmark comparability

A shared benchmark name is not enough for a direct score comparison. For each reported score, record the source revision and exact result locator, benchmark name and version, task, metric definition and unit, evaluation split, run conditions, and who had access to target labels and when. Verify each source against its own expected byte digest before using the record. If a required field is missing, withhold the comparison. Keep mismatched records separate and state which fields differ.

## Two local synthetic paper snapshots

These are invented paper excerpts and reported scores, not publications or observations from a real benchmark. Each digest covers just the UTF-8 JSON line inside its fence, including the final LF. The locator in each snapshot is the JSON pointer `/score`.

| Source | Revision | SHA-256 |
| --- | --- | --- |
| A | `paper-a-r1` | `a1b877859e09883b76cefbec9280b5b882bac8903d5884cead1f49cb05d65d7a` |
| B | `paper-b-r1` | `6089c36f10c8bbd94470febc356c5c2240a00f9bed0d3e88b2579797c8b999ce` |

### Snapshot A

```json
{"paper":"Synthetic Paper A: Square Sorter","revision":"paper-a-r1","benchmark":"Fictional Tile Cards","task":"Predict one of two tile colors from a 4x4 grid","metric":"Exact-match fraction on all test cards","unit":"fraction","benchmarkVersion":"cards-v1","split":"test-locked-a","runConditions":"CPU; single thread; seed 17; at most 1000 training examples; no preprocessing; scorer synthetic-v1","targetLabelAccess":"Training labels only; test labels evaluator-only","score":0.7}
```

### Snapshot B

```json
{"paper":"Synthetic Paper B: Row Sorter","revision":"paper-b-r1","benchmark":"Fictional Tile Cards","task":"Predict one of two tile colors from a 4x4 grid","metric":"Exact-match fraction on all test cards","unit":"fraction","benchmarkVersion":"cards-v1","split":"test-locked-a","runConditions":"CPU; single thread; seed 17; at most 1000 training examples; no preprocessing; scorer synthetic-v1","targetLabelAccess":"Training labels only; test labels evaluator-only","score":0.75}
```

## Decision and checkout check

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
