# Scoped evidence packs and summary fidelity

Use this local replay to prepare subsection evidence before drafting, answer a scoped evidence question, or check whether a shortened paragraph still carries its warning and release stop. The inputs are fictional. The replay checks supplied records and never searches for more evidence.

## Supply the scope and anchors first

The helper in `scripts/check-scoped-evidence-packs.mjs` takes in-memory inputs. A caller supplies two separate lookups keyed by logical passage ID:

- `grants` names each passage's exact `scope`, `sourceId`, `revision`, `locator`, and SHA-256 of the excerpt bytes. Each grant declares a `role` (`support`, `limitation`, or `context`), `claimIds` pre-mapped for support, and the last freshness tick `reviewedThrough`.
- `excerpts` holds the UTF-8 bytes for each pinned passage. The helper checks scope and claim mapping before looking up bytes and verifies the digest before quoting. It does not open a path or substitute another revision. A passage is stale when the supplied `asOf` tick exceeds its `reviewedThrough` tick.

The caller is responsible for supplying approved grants and verified locator metadata. A matching digest verifies excerpt bytes, not the locator's accuracy, claim entailment, permissions, or freshness in the world.

## Prepare writer and question packs

`writerPacks({ modules, grants, excerpts, asOf, previous })` takes subsection plans. The subsection's `id` is its scope. Each plan sets an excerpt-byte `budget` and lists paragraphs with an `id`, `intent`, `claimId`, and ordered `evidence` entries (`passageId`, citation `tier`, `required`). The byte budget counts the excerpt bytes, not the JSON wrapper or tokens. Required evidence is admitted before optional evidence across all paragraphs, in plan order within each priority. A required omission blocks the pack and withholds all excerpts. A budget-trimmed optional passage leaves its exact anchor, tier, and byte cost. A paragraph with no retained current support reports a `support-gap`; evidence cannot carry over from a neighboring scope.

The writer helper returns deterministic versioned records and one JSONL line per subsection, sorted by ID. Pass the previous `digests` map as `previous` to get `invalidated`: only prior records whose normalized plan or output changed, or whose subsection was removed. Neither unrelated source records nor reordering subsections invalidates a pack.

`questionPack({ scope, claims, grants, excerpts, asOf })` takes claims with an `id` and candidate `passageIds`. It returns only exact permitted citations, labels stale passages, and records `abstain` when no current mapped support remains. Stale passages can explain the limitation but cannot count as current support. An out-of-scope version contributes neither excerpt bytes nor citation details.

## Check a shortened paragraph

Reuse `checkSummary` from `scripts/check-context-budget-and-fidelity.mjs`. Supply the original and shortened UTF-8 buffers, independently pinned required lines, and a lookup of the anchor bytes. The existing check reports both byte sizes and the exact pin for each omitted anchor; retaining the number alone does not pass. This is exact line preservation, not a paraphrase or release review.

## Replay from the checkout root

```sh
node --test test/research-context-budgeting/scoped-evidence-packs-and-summary-fidelity.test.mjs
```

The shared fixture uses two subsections and three permitted excerpts, one conflicting newer passage in another scope, and a shortened paragraph that keeps its count while dropping a warning or release stop. These checks are local and synthetic; they do not establish live retrieval, human review, consent, performance, or release readiness.
