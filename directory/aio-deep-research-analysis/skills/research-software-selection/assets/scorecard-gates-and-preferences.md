# Synthetic scorecard gates and preferences

Use these worked records to separate hard requirements, criterion-level evidence, and tradeable preferences. They are not software measurements or recommendations. To replay, pass one compact JSON line from below on standard input to `node skills/research-software-selection/scripts/check-scorecard-gates-and-preferences.mjs` from the repository root. The receipt includes a SHA-256 of the input bytes, including any trailing newline. The checker accepts up to 8 KiB of UTF-8 and at most four toy options or elicitation criteria per record. `toy:` references and revisions identify synthetic evidence only.

## Rank measured tradeoffs

Runtime tuples are `[value, unit, source]`, with integer seconds (`s`) or minutes (`min`); other measurements are `[value, source]`. Use `null` for unmeasured values. Convert runtime to seconds first, then use `1 − seconds / timeRef` for time and `accuracy / 100` for accuracy. The references stay fixed across options and weight cases. Weights are integer percentages in time/accuracy order. A receipt reports each ranked option's utility and weighted contribution as exact fractions. A tie stays a tie in these records; no replay counts are supplied to break it.

Here, `swift` contributes `2/5` from time and `3/10` from accuracy; `steady` contributes `3/10` and `2/5`. They tie at `7/10`. `pending` has no runtime and stays unranked.

```json
{"kind":"toy-gated-ranking-v1","scope":"mixed-runtime","basis":"toy:batch-a-r1","timeRef":300,"floor":null,"gate":null,"objective":null,"errorBasis":null,"weights":[50,50],"alternate":null,"options":[{"id":"swift","revision":"toy:swift-r1","runtime":[60,"s","toy:swift-clock"],"accuracy":[60,"toy:swift-labels"]},{"id":"steady","revision":"toy:steady-r1","runtime":[2,"min","toy:steady-clock"],"accuracy":[80,"toy:steady-labels"]},{"id":"pending","revision":"toy:pending-r1","runtime":[null,"min","toy:pending-not-timed"],"accuracy":[100,"toy:pending-labels"]}]}
```

## Separate memory failure from unknown memory

The same inclusive 64 MiB cap applies to each option. `edge` passes at the cap and is the only scored option. `over` fails at 65 MiB. `unknown` has no measurement; the reason for withholding a score differs from a measured failure. The checker reports the hard-gate reason first and does not score an option whose hard gate fails or is unknown. Its supplied observations remain visible in the receipt.

```json
{"kind":"toy-gated-ranking-v1","scope":"memory-cap","basis":"toy:cap-batch-r1","timeRef":120,"floor":null,"gate":{"metric":"memory","limit":64,"stakeholder":"operator","source":"toy:cap-policy"},"objective":null,"errorBasis":null,"weights":[50,50],"alternate":null,"options":[{"id":"edge","revision":"toy:edge-r1","runtime":[1,"min","toy:edge-clock"],"accuracy":[80,"toy:edge-labels"],"gateValue":[64,"toy:edge-memory"]},{"id":"over","revision":"toy:over-r1","runtime":[0,"s","toy:over-clock"],"accuracy":[100,"toy:over-labels"],"gateValue":[65,"toy:over-memory"]},{"id":"unknown","revision":"toy:unknown-r1","runtime":[0,"s","toy:unknown-clock"],"accuracy":[100,"toy:unknown-labels"],"gateValue":[null,"toy:unknown-memory-log"]}]}
```

## Compare a pair without changing a ranking

The pair shares a controlled basis. Error is tied at 8%; runtime is unresolved because `dune` was not timed. The receipt retains each observation, revision, and evidence limit. It has no overall score or rank.

```json
{"kind":"toy-pair-v1","scope":"pair-evidence","basis":"toy:pair-batch-r1","options":[{"id":"cove","revision":"toy:cove-r1","error":[8,"toy:cove-errors"],"runtime":[1,"min","toy:cove-clock"]},{"id":"dune","revision":"toy:dune-r1","error":[8,"toy:dune-errors"],"runtime":[null,"s","toy:dune-not-timed"]}]}
```

## Avoid counting complementary criteria twice

For the same binary cases, measured error and accuracy sum to 100%. Error (percent, lower is better) stays in the evidence but not in the score. Time (seconds, lower is better) and accuracy (percent, higher is better) are the only weighted metrics. The same-case basis must be declared; complementary numbers alone do not establish that two measurements used identical cases.

```json
{"kind":"toy-gated-ranking-v1","scope":"redundant-metrics","basis":"toy:binary-batch-r1","timeRef":200,"floor":null,"gate":null,"objective":null,"errorBasis":"toy:binary-batch-r1","weights":[50,50],"alternate":null,"options":[{"id":"birch","revision":"toy:birch-r1","runtime":[40,"s","toy:birch-clock"],"accuracy":[50,"toy:birch-labels"],"error":[50,"toy:birch-errors"]},{"id":"cedar","revision":"toy:cedar-r1","runtime":[100,"s","toy:cedar-clock"],"accuracy":[75,"toy:cedar-labels"],"error":[25,"toy:cedar-errors"]}]}
```

## Keep retention outside the tradeoff

The analyst prefers speed. The steward requires at least 30 days of retention. Changing time and accuracy weights reverses `brook` and `glade`, but cannot rescue `sprint`, which fails the retention requirement despite its time and accuracy.

```json
{"kind":"toy-gated-ranking-v1","scope":"retention-gate","basis":"toy:archive-batch-r1","timeRef":300,"floor":null,"gate":{"metric":"retention","limit":30,"stakeholder":"steward","source":"toy:retention-policy"},"objective":{"stakeholder":"analyst","prefer":"time","source":"toy:analyst-preference"},"errorBasis":null,"weights":[80,20],"alternate":[20,80],"options":[{"id":"brook","revision":"toy:brook-r1","runtime":[1,"min","toy:brook-clock"],"accuracy":[60,"toy:brook-labels"],"gateValue":[30,"toy:brook-retention"]},{"id":"glade","revision":"toy:glade-r1","runtime":[120,"s","toy:glade-clock"],"accuracy":[90,"toy:glade-labels"],"gateValue":[60,"toy:glade-retention"]},{"id":"sprint","revision":"toy:sprint-r1","runtime":[0,"s","toy:sprint-clock"],"accuracy":[100,"toy:sprint-labels"],"gateValue":[29,"toy:sprint-retention"]}]}
```

## Withhold weights until judgments are resolved

Judgment entries are `[more important, less important, source]`. The draft preserves the `a > b > c > a` cycle and all three unanswered comparisons involving `d`. Weights remain null. Do not convert ordinal comparisons into weights: the resolved elicitation supplies every pair and a separate positive point allocation in criterion order. The checker releases normalized points only when every judgment agrees with that allocation. The elicitation receipt does not apply these weights to a ranking.

```json
{"kind":"toy-elicitation-v1","scope":"elicitation-draft","basis":"toy:elicitation-r1","stakeholder":"analyst","criteria":["a","b","c","d"],"judgments":[["a","b","toy:draft-ab"],["b","c","toy:draft-bc"],["c","a","toy:draft-ca"]],"points":null}
```

```json
{"kind":"toy-elicitation-v1","scope":"elicitation-resolved","basis":"toy:elicitation-r2","stakeholder":"analyst","criteria":["a","b","c","d"],"judgments":[["a","b","toy:resolved-ab"],["a","c","toy:resolved-ac"],["a","d","toy:resolved-ad"],["b","c","toy:resolved-bc"],["b","d","toy:resolved-bd"],["c","d","toy:resolved-cd"]],"points":[[4,"toy:point-a"],[3,"toy:point-b"],[2,"toy:point-c"],[1,"toy:point-d"]]}
```

## Trace a four-option reversal

With 80% on time, `linen` ranks above `silk`; with 80% on accuracy, the order reverses. `linen` meets the inclusive accuracy floor at 60%. `fray` is vetoed below the floor and `woven` remains unranked without runtime, under both sets of weights. Gate and missingness rules are not adjustable weights. This uses the same scoring and sensitivity logic as the [synthetic option scorecard](option-scorecard-sensitivity.md).

```json
{"kind":"toy-gated-ranking-v1","scope":"four-option-sensitivity","basis":"toy:fabric-batch-r1","timeRef":240,"floor":60,"gate":null,"objective":null,"errorBasis":null,"weights":[80,20],"alternate":[20,80],"options":[{"id":"linen","revision":"toy:linen-r1","runtime":[60,"s","toy:linen-clock"],"accuracy":[60,"toy:linen-labels"]},{"id":"silk","revision":"toy:silk-r1","runtime":[2,"min","toy:silk-clock"],"accuracy":[90,"toy:silk-labels"]},{"id":"fray","revision":"toy:fray-r1","runtime":[0,"s","toy:fray-clock"],"accuracy":[59,"toy:fray-labels"]},{"id":"woven","revision":"toy:woven-r1","runtime":[null,"s","toy:woven-not-timed"],"accuracy":[100,"toy:woven-labels"]}]}
```
