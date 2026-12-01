# Weighted-network cutoff replay

Use this fixture to check graph-analysis correctness before comparing implementations. It holds the vertex roster, weights, layout, and summary definitions fixed and changes only the edge filter. The [held digraph benchmark](held-digraph-benchmark.md) checks a named bridge deletion on an unweighted simple graph; that checker intentionally rejects parallel arcs. The cutoff replay uses the existing [directed graph round-trip check](../../research-data-quality-audit/assets/dataset-compatibility-and-fidelity-audit.md) for the tuple wire format and adds weighted distances and two comparable SVG plots.

From the repository checkout root, with Node.js:

```sh
node --test test/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.test.mjs
node skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs summary
node skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs before
node skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs after
```

The last two commands write standalone SVG to stdout. Each uses the same layout from seed `42`, computed once from the full roster of five vertices. Edges that survive keep their original curves, including the surviving parallel arc. Arrows show direction; edge tooltips and the table below identify weights. The test checks the exported SVG marks and their positions, not browser rendering or visual readability.

## Frozen comparison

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
