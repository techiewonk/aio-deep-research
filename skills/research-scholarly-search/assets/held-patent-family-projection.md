# Held patent-family projection

Use this offline replay to compare publication and family graph measures without losing citation direction or row provenance. The library-sign publications are fictional.

## Patent-family projection

1. Pass `replayPatentFamilies` the held UTF-8 JSON bytes and their fixed SHA-256 pin. For the [frozen patent snapshot](held-search-yield-and-citation-provenance.md#patent-family-projection), use the body of the sole `patent-snapshot` fence, with LF line endings and no final LF. Do not reserialize the JSON or replace the pin if the bytes do not match.
2. Preserve every directed `citing` to `cited` row, with the snapshot digest and its JSON pointer (`/citations/<index>`). Do this even if two rows map to the same undirected edge or to a loop after family collapse.
3. Separately build the simple undirected graphs at the publication and family levels. For the family graph, replace each endpoint with its family. In each projection, discard loops and fold parallel pairs, including citations in opposite directions, into a single edge. Rank by projected degree (the number of neighbors) and count bridges (edges whose removal disconnects their endpoints).

The six publications form a tree with five bridges. Collapsing the two shelf-sign publications into one family creates a triangle and leaves two bridges. The difference is a property of the projected graph, not grounds for inferring technical support from a citation or from graph rank.
