# Frozen retrieval ranking replay

Compare two saved rankings over the same toy corpus and held queries. The configuration labels identify hand-authored rankings; no retriever or model generated them. The fixture says nothing about live retrieval quality or answer grounding.

From the repository root, run this offline check with Node.js:

```sh
node skills/research-model-evaluation/scripts/check-frozen-retrieval-ranking-replay.mjs
```

## Frozen inputs

The JSON block pins the corpus, query texts, complete relevance judgments, configuration IDs, ordered results, and shared cutoff together. The checker verifies SHA-256 over the block's UTF-8 contents (CRLF normalized to LF; fence lines and the newline before the closing fence excluded).

```json
{
  "id": "toy-held-rankings-v1",
  "k": 3,
  "corpus": {
    "d-oak": "Oak lamp with a dimmer",
    "d-blue": "Blue desk lamp",
    "d-green": "Green lamp with a dimmer",
    "d-tray": "Blue desk tray"
  },
  "heldQueries": {
    "q-dimmer": "Dimmable desk lamp",
    "q-tray": "Blue desk tray"
  },
  "grades": {
    "q-dimmer": {"d-oak": 3, "d-blue": 1, "d-green": 2, "d-tray": 0},
    "q-tray": {"d-oak": 0, "d-blue": 0, "d-green": 0, "d-tray": 3}
  },
  "rankings": {
    "toy-baseline-v1": {
      "q-dimmer": ["d-oak", "d-green", "d-blue"],
      "q-tray": ["d-tray", "d-blue", "d-oak"]
    },
    "toy-candidate-v1": {
      "q-dimmer": ["d-blue", "d-oak", "d-tray"],
      "q-tray": ["d-tray", "d-blue", "d-oak"]
    }
  }
}
```

## Read the result

- **Recall@3** counts the grade-positive IDs in the top three, divided by all grade-positive IDs for the query in the frozen corpus.
- **nDCG@3** sums `(2^grade - 1) / log2(rank + 1)` at one-based ranks and divides by the ideal top-three sum drawn from all judgments, including relevant IDs absent from the saved list.
- Report both scores per query. The control query `q-tray` scores `1` on both metrics for both configurations. On `q-dimmer`, the baseline scores `1` on both, and the candidate scores `2/3` Recall@3 and about `0.576667` nDCG@3.
- On `q-dimmer`, the candidate misses `d-green` (grade 2, baseline rank 2). It places lower-grade `d-blue` (grade 1) above `d-oak` (grade 3), reversing their baseline order: baseline ranks `3` and `1`, candidate ranks `1` and `2`, respectively.

For another comparison, freeze a new corpus, held queries, judgments, configuration identities, and saved ranks before scoring. Use the same cutoff on both sides. Keep unjudged items distinct from grade zero and do not interpret missing inputs as failed retrieval. This checker is pinned to the fully judged toy fixture, not a general evaluator.
