# Compare held publication trends

These fictional counts describe supplied records; they do not query an index or perform an access check.

## Annual count and share example

From the checkout root, use Node.js with ES module support. Pass already held JSON-shaped values. This example compares annual counts for fictional school workshops:

```sh
node --input-type=module -e '
import { publicationTrend } from "./skills/research-scholarly-search/scripts/check-held-search-coverage-receipts.mjs";
const exact = (year, outputs, corpusTotal) => ({ year, index: "school-index", corpus: "reports", state: "exact", outputs, corpusTotal, reason: null });
console.log(JSON.stringify(publicationTrend({ index: "school-index", corpus: "reports", series: [{ topic: "workshops", buckets: [exact(2030, 8, 32), exact(2031, 24, 64)] }] }), null, 2));
'
```

The raw count grows by 200%; the share of indexed output rises from 25% to 37.5%, or 50% relative growth.

## Comparable indexed year pairs

`publicationTrend({ index, corpus, series })`: Each series names a `topic` and supplies ordered annual `buckets`. Each bucket names its `year`, `index`, `corpus`, `state`, `outputs`, `corpusTotal`, and `reason`. Exact buckets must use the declared index and corpus, with a positive corpus denominator consistent across topics for that year and a `null` reason. Mark index-lagged numbers `truncated`, measures from another index `proxy`, and absent numbers `unavailable`. These buckets need a reason and a `null` denominator; unavailable outputs are also `null`. Only adjacent exact years with a positive base count produce growth. Rank topics by relative growth in indexed share within the same year pair; never rank a proxy, unavailable year, or truncated year. Acceleration is the difference between successive comparable normalized growth rates.

Where emitted, SHA-256 values fingerprint the JSON-shaped input or the named local projection serialized with `JSON.stringify` and a trailing LF. They do not authenticate any source system.
