# Held directed-graph benchmark

Check structural correctness before timing. This local synthetic replay uses two declared communities (`{a,b}` and `{c,d}`), the isolate `e`, and one inter-community arc (`b → c`). Removing only that arc increases the weak component count from **2 to 3** (`+1`); the isolate remains a singleton in both snapshots. The communities are fixture labels, not the output of a community-detection algorithm. This replay does not measure performance or validate any real graph.

From the repository root, run:

```sh
node --test test/research-algorithm-benchmarking/scripts/check-held-digraph-benchmark.test.mjs
```

The [checker](../scripts/check-held-digraph-benchmark.mjs) exports `measureGraph(bytes, sha256)` and `compareBridgeRemoval(baseline, intervention, bridge)`. Pass each snapshot as a `Buffer` with its independently held SHA-256; the comparison takes two `{ bytes, sha256 }` records and the ordered pair to delete. The result includes the two revisions and digests, checked settings, per-node metrics, component memberships, isolates, and the component counts and delta. The checker rejects stale pins, malformed graphs, changed settings or vertices, any additional arc change, and deletion of an arc that does not split a weak component. It is bounded to 16 KiB per snapshot, 64 vertices and 512 arcs.

## Settings and expected results

Ingest explicit vertices and ordered, unweighted arcs; reject self-loops, duplicates and undeclared endpoints. In- and out-degree count incoming and outgoing arcs separately. Directed ego neighborhoods are distinct one-hop predecessors and successors, listed separately. Only the weak-component calculation ignores direction: breadth-first search on the undirected projection includes every declared vertex. Sort output IDs in ascending ASCII order.

| Vertex | Baseline in / out | Baseline predecessors / successors | After in / out | After predecessors / successors |
| --- | --- | --- | --- | --- |
| `a` | 1 / 1 | `b` / `b` | 1 / 1 | `b` / `b` |
| `b` | 1 / 2 | `a` / `a,c` | 1 / 1 | `a` / `a` |
| `c` | 2 / 1 | `b,d` / `d` | 1 / 1 | `d` / `d` |
| `d` | 1 / 1 | `c` / `c` | 1 / 1 | `c` / `c` |
| `e` | 0 / 0 | none / none | 0 / 0 | none / none |

The baseline weak components are `{a,b,c,d}` and `{e}`; after deletion they are `{a,b}`, `{c,d}` and `{e}`.

## Frozen inputs

Each SHA-256 covers only the UTF-8 bytes of the corresponding compact JSON line, with **no trailing newline**. Do not reformat or re-pin the fixture to make a failed check pass.

| Revision | SHA-256 |
| --- | --- |
| `toy-graph-r1` | `3c2ad6953e8885ef32c500ce2f9368d633abaa252726c17f62532cc6793e6366` |
| `toy-graph-r2` | `d22db409572d19642b9ee79b3c2a4ab18c13fb19d256bdaa577c8e833d615a1b` |

### Baseline

```json
{"schemaVersion":1,"revision":"toy-graph-r1","conditions":{"ingestion":"explicit-vertices/simple-directed-loopless-unweighted-v1","degree":"count-incoming-and-outgoing-arcs-v1","ego":"one-hop-distinct-predecessors-and-successors-v1","connectivity":"weak-components-by-bfs-on-undirected-projection-v1","ordering":"ascii-ascending-v1"},"nodes":["e","c","a","d","b"],"edges":[["a","b"],["b","a"],["c","d"],["d","c"],["b","c"]]}
```

### Bridge removed

```json
{"schemaVersion":1,"revision":"toy-graph-r2","conditions":{"ingestion":"explicit-vertices/simple-directed-loopless-unweighted-v1","degree":"count-incoming-and-outgoing-arcs-v1","ego":"one-hop-distinct-predecessors-and-successors-v1","connectivity":"weak-components-by-bfs-on-undirected-projection-v1","ordering":"ascii-ascending-v1"},"nodes":["e","c","a","d","b"],"edges":[["a","b"],["b","a"],["c","d"],["d","c"]]}
```
