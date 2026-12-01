# Weighted network correctness replay

Use this fixture to check graph benchmark correctness before recording performance. It follows the [held directed-graph benchmark](held-digraph-benchmark.md) in declaring vertices independently of edges. That benchmark operates on a simple unweighted graph; its duplicate-edge rejection is not the right policy for this multigraph.

From the checkout root, run:

```sh
node --test test/research-algorithm-benchmarking/scripts/check-owner-fit-network-check.test.mjs
```

The [checker](../scripts/check-owner-fit-network-check.mjs) exports `encodeGraph(graph)` and `measureGraph(wire)`. The checkout test reuses the [directed graph fidelity receipt](../../research-data-quality-audit/assets/dataset-compatibility-and-fidelity-audit.md#verify-the-features-a-round-trip-must-preserve) on the same wire that is imported for measurement. The test compares the recovered records, held component memberships, and separately specified numerical results. Negative controls drop an isolate, collapse a parallel arc, reverse an arc, and substitute an invalid strength.

## Fixed settings

- **Interchange:** Named node records (`id`, `label`) and directed arc records (`id`, `from`, `to`, `weight`) round-trip through JSON tuples with explicit directed and parallel flags. A node with no incident arc remains in the vertex inventory. Distinct IDs distinguish parallel arcs. The checker accepts at most 16 vertices, 64 loopless arcs, integer strengths from 1 to 1024, and 8 KiB of wire data.
- **Degree and distance:** Count arcs with multiplicity, separately for incoming and outgoing degree. Keep each raw strength and derive an arc distance as `1 / weight`. For paths, take the minimum over parallel arcs and sum directed arc distances; the matrix uses `null` for unreachable pairs and `0` on the diagonal. Rows and columns use ascending node ID order.
- **Centrality:** Sum reciprocal shortest-path distances to other reachable vertices (outgoing, unnormalized harmonic centrality). Unreachable pairs contribute nothing; do not drop the isolate from the report. The test checks the path's centrality values within an absolute tolerance of `1e-12`.
- **Communities:** For this calculation only, discard direction, strengths, and arc multiplicity, but not vertices. On the resulting simple undirected projection, start from singletons and greedily merge the pair with the largest strictly positive modularity gain at resolution 1. Break ties by the ordered pair of minimum node IDs, ascending. There is no random seed. Stop when no positive gain remains; an isolate has zero gain and stays a singleton.

## Expected controls

The three-node case has `a → b` of strength 4 and the isolate `z`. The shortest distance from `a` to `b` is `0.25`, the reverse is unreachable, and outgoing harmonic centrality is `4` for `a` and `0` for both other nodes.

The second case is `a → b → c → d → e → f` with a second `a → b` arc and the isolate `z`. The parallel strengths are 4 and 2, so `a` has out-degree 2, `b` has in-degree 2, and the distance from `a` to `c` is `0.25 + 0.5 = 0.75`. Every reverse path and every off-diagonal pair involving `z` is unreachable. The projected path and `z` are two weak components; greedy modularity instead returns `{a,b}`, `{c,d}`, `{e,f}`, and `{z}`. This distinction catches accidental substitution of connected components for community detection.

This is a local synthetic reference, not a performance measurement, external interchange compatibility check, or validation of an empirical network.
