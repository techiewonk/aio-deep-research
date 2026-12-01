# Triage held abstracts

## Pinned toy abstract reranking

`rerankHeldAbstracts` checks the ordered abstract corpus and declared scorer pins (SHA-256 of compact JSON), then ranks by exact Jaccard ratio over a fixed toy synonym map. Ties use exact ID order. Scores at least three quarters flag novelty review, not a novelty verdict. The toy map is not a general semantic model.
