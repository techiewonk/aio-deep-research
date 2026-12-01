# Replay a held citation network

Use this offline replay to derive bibliographic coupling and co-citation from a bounded set of held references. The result keeps directed citations, the two projections, similarity-only leads, and the unqueried frontier separate. It does not assess scientific support or verify that a held reference is real.

## Replay the synthetic example

Save these two UTF-8 files with LF line endings, one final newline, and no BOM. The columns in `references.tsv` are separated by a tab. The IDs are synthetic and do not refer to real works.

`hold.json`:

```json
[1,["A","B","C","D"],[["B","D"]],["D"]]
```

`references.tsv`:

```text
citing	cited
A	C
B	C
A	D
```

The hold is a tuple: `[schemaVersion, workIds, similarityOnlyPairs, unqueriedFrontierIds]`. Use distinct IDs for distinct work versions. The original references always point from the citing work to the cited work, regardless of how the reference was discovered.

With Node.js 22 or later, run from the repository root using the reviewed exact-byte SHA-256 pins:

```text
node skills/research-scholarly-search/scripts/check-typed-citation-network-replay.mjs hold.json d72ef3624e00b1be11193c92688843709b9d4fb5f83841c3fc13a41a0d3d1114 references.tsv 6b479912f3306f0d042581a4aebabe29bc3e872cab4c9beca57bb1bf3c9bfe09
```

For other inputs, keep independently recorded pins from the review; do not recompute them to make a changed file pass. Both files must be regular local files of at most 16 KiB. The replay accepts 2–64 work IDs, up to 256 directed rows, and up to 256 similarity-only pairs. IDs are case-sensitive, begin with an ASCII letter or digit, and may also contain `.`, `_`, `@`, or `-`, up to 64 characters. A bad pin, malformed or duplicate edge, unknown endpoint, self-edge, or similarity-only pair already joined by a held citation results in exit 2 without a receipt. The checker does not repair or fetch references.

## Read the receipt

| Output | Expected result | How to interpret it |
|---|---|---|
| Held citations | `A → C`, `B → C`, `A → D` | These are the three input rows, with direction preserved. |
| Bibliographic coupling | `A–B`, weight 1, via `C` | Two citing works share one cited work. |
| Co-citation | `C–D`, weight 1, via `A` | Two cited works share one citing work. |
| Similarity only | `B–D` | This is a separate lead, not a citation or a projection input. |
| Unqueried frontier | `D`, `unqueried` | `D` can already appear as a cited endpoint even though it has not been expanded. Unqueried does not mean no results. |

Projection weights count distinct witnesses in the pinned references only. The two projections are computed separately from the incoming and outgoing citation lists, never from each other or from similarity links. The receipt preserves the pins, reports scientific support as `not-assessed`, and makes no claim about references outside this capture.

Run the focused replay and acceptance checks with `node --test test/research-scholarly-search/scripts/check-typed-citation-network-replay.test.mjs`.
