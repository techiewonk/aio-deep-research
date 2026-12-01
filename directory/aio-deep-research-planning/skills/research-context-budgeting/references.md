# research-context-budgeting references

Worked examples and method guides for the research-context-budgeting skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="context-budget-and-fidelity-replays"></a>

## Local context budget checks

Use these checks to rehearse context selection and compaction against synthetic, preloaded inputs. The helper does not retrieve files, call a provider, send a handoff, or authorize release. Page counts are supplied estimates, not measured context consumption.

From the source checkout root (Node 22+):

```sh
node --test test/research-context-budgeting/scripts/check-context-budget-and-fidelity.test.mjs
```

The checkout tests are not part of the installed skill. The helper is an ES module under this skill's `scripts/` directory; it accepts buffers and logical IDs, not paths to open. A pin is an ID in a caller-supplied snapshot and the lowercase SHA-256 of its original bytes. Verify the pin against that same snapshot, not against a newer copy.

### Select and hand off context

- **Shared read allowance.** Pass proposals in review order to `planReads`. Under a cap of 20 pages, the first two eight-page records use an estimated 16 pages and leave four. The first over-cap proposal stops the batch before its bytes are looked up. The ledger flags unresolved coverage, records whether each skipped item is required, and retains its pin for a separate recoverability check. A stale pin does not become a citation; report an over-cap required dependency without inferring its contents.
- **Proposed handoff.** Give `proposeHandoff` a permitted field-ID set, a review time and a maximum age in the same units as field timestamps. Include only fresh public values from those IDs. Use non-sensitive schema keys in the exclusion log; the log records reasons without including excluded values. A proposal is not a transfer or approval.

### Check changes to retained context

- **Summary fidelity.** Give `checkSummary` the original and candidate UTF-8 buffers and independently pinned required lines. It reports byte counts for both versions and fails if a required line cannot be verified or is omitted. In the fixture, a 56-byte guide retains the headline number but drops the external-release stop from the 113-byte original. Keep that finding open rather than treating the shorter guide as equivalent.
- **Static instruction inventory.** `inventoryInstructions` counts bytes by logical file and category from the explicit allowlist. A duplicate is the same nonblank line in more than one allowed file, treating CRLF and LF alike for comparison but not for byte counts. The fixture inventories three synthetic files and ignores the out-of-scope entry. Runtime-loaded instruction cost stays **unobserved**; static bytes are not a token or runtime measurement.
- **Overflow and pressure.** `compactContext` subtracts the reserve before assigning space and places mandatory clauses first. With 20 pages, four reserved, a 12-page clause and an eight-page appendix, the clause fits but the appendix does not; the appendix pin is kept. At the inclusive pressure threshold (requested pages divided by usable pages), trim optional prose and keep a pin to the original bytes containing the limitation. A missing or changed pin blocks compaction rather than hiding an unresolved limitation.

The fixtures cover the original and consolidated criteria in frozen packet `B-ecf411b99f492a94`, fragments `F-607325602d59c546` and `F-c0db8e13dc568e90`. They do not observe live retrieval, deployment, release, or delivery.

<a id="scoped-evidence-packs-and-summary-fidelity"></a>

## Scoped evidence packs and summary fidelity

Use this local replay to prepare subsection evidence before drafting, answer a scoped evidence question, or check whether a shortened paragraph still carries its warning and release stop. The inputs are fictional. The replay checks supplied records and never searches for more evidence.

### Supply the scope and anchors first

The helper in `scripts/check-scoped-evidence-packs.mjs` takes in-memory inputs. A caller supplies two separate lookups keyed by logical passage ID:

- `grants` names each passage's exact `scope`, `sourceId`, `revision`, `locator`, and SHA-256 of the excerpt bytes. Each grant declares a `role` (`support`, `limitation`, or `context`), `claimIds` pre-mapped for support, and the last freshness tick `reviewedThrough`.
- `excerpts` holds the UTF-8 bytes for each pinned passage. The helper checks scope and claim mapping before looking up bytes and verifies the digest before quoting. It does not open a path or substitute another revision. A passage is stale when the supplied `asOf` tick exceeds its `reviewedThrough` tick.

The caller is responsible for supplying approved grants and verified locator metadata. A matching digest verifies excerpt bytes, not the locator's accuracy, claim entailment, permissions, or freshness in the world.

### Prepare writer and question packs

`writerPacks({ modules, grants, excerpts, asOf, previous })` takes subsection plans. The subsection's `id` is its scope. Each plan sets an excerpt-byte `budget` and lists paragraphs with an `id`, `intent`, `claimId`, and ordered `evidence` entries (`passageId`, citation `tier`, `required`). The byte budget counts the excerpt bytes, not the JSON wrapper or tokens. Required evidence is admitted before optional evidence across all paragraphs, in plan order within each priority. A required omission blocks the pack and withholds all excerpts. A budget-trimmed optional passage leaves its exact anchor, tier, and byte cost. A paragraph with no retained current support reports a `support-gap`; evidence cannot carry over from a neighboring scope.

The writer helper returns deterministic versioned records and one JSONL line per subsection, sorted by ID. Pass the previous `digests` map as `previous` to get `invalidated`: only prior records whose normalized plan or output changed, or whose subsection was removed. Neither unrelated source records nor reordering subsections invalidates a pack.

`questionPack({ scope, claims, grants, excerpts, asOf })` takes claims with an `id` and candidate `passageIds`. It returns only exact permitted citations, labels stale passages, and records `abstain` when no current mapped support remains. Stale passages can explain the limitation but cannot count as current support. An out-of-scope version contributes neither excerpt bytes nor citation details.

### Check a shortened paragraph

Reuse `checkSummary` from `scripts/check-context-budget-and-fidelity.mjs`. Supply the original and shortened UTF-8 buffers, independently pinned required lines, and a lookup of the anchor bytes. The existing check reports both byte sizes and the exact pin for each omitted anchor; retaining the number alone does not pass. This is exact line preservation, not a paraphrase or release review.

### Replay from the checkout root

```sh
node --test test/research-context-budgeting/scoped-evidence-packs-and-summary-fidelity.test.mjs
```

The shared fixture uses two subsections and three permitted excerpts, one conflicting newer passage in another scope, and a shortened paragraph that keeps its count while dropping a warning or release stop. These checks are local and synthetic; they do not establish live retrieval, human review, consent, performance, or release readiness.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Local context budget checks](#context-budget-and-fidelity-replays)
- [Scoped evidence packs and summary fidelity](#scoped-evidence-packs-and-summary-fidelity)
