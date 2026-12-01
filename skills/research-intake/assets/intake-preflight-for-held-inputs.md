# Intake preflight for held inputs

Use with [research intake](../SKILL.md) when the next deliverable depends on an incomplete workspace, ambiguous scope, or an unresolved decision. Return one versioned brief with only the applicable records below. Use stable local IDs and exact revisions for inputs already held; label observations, proposals, authority, and unresolved conditions separately. No section authorizes search, acquisition, execution, publication, or a persistent profile update.

## Preview a create-only workspace

Use a small, trusted synthetic fixture. Enumerate held paths and desired paths separately. For each desired path declare its type and, for a new file, the exact local template bytes or a required input. Keep existing documents, drafts, logs, data, and execution artifacts outside write scope; protect raw and run roots explicitly. Diagnose inconsistent metadata titles and a malformed units header from separately scoped observations of the held documents. Keep all originals and let the workspace owner resolve the discrepancy; don't choose a title or repair a header as part of initialization. A manifest that can safely be created despite disagreement must leave the title unresolved. A missing venue style file or borrowed thesis input is a blocker, not a template to fabricate or a reason to retrieve or copy it.

Review exact additions, blocked targets, and diagnostic notes before any change. To update even a disposable physical fixture, obtain separate approval for the exact targets and bytes. Recheck the approved snapshot and path types in a private fixture with no other writers; stop on drift, links, conflicts, or an unavailable parent. Create approved directories individually and files with exclusive create semantics; never truncate, replace, rename, or delete a held path. If interrupted, record partial additions and re-preview rather than rolling back by deleting paths. Compare before/after inventories and byte digests of pre-existing files, including the draft; a fresh preview against the same desired set should have no remaining authorized additions after all approved targets are present (still-held inputs may remain blocked). This guide does not provide a physical workspace writer.

### In-memory fixture interface

Import `previewWorkspace` and `applyWorkspaceFixture` from the [local helper](../scripts/check-create-only-workspace-preview.mjs). Both take caller-built synthetic records, not filesystem paths to open. For example:

```js
const fixture = {
  fixtureId: 'toy-intake',
  entries: [
    { path: 'README.md', kind: 'file', bytes: new TextEncoder().encode('Held draft\n') },
    { path: 'raw', kind: 'directory' }
  ],
  desired: [
    { path: 'README.md', kind: 'file', text: '# Do not replace\n' },
    { path: 'progress.md', kind: 'file', text: '# Progress\n' },
    { path: 'venue.sty', kind: 'file', requiresInput: 'Approved held style file' }
  ],
  protectedRoots: ['raw', 'runs']
};
const preview = previewWorkspace(fixture);
```

Only `progress.md` belongs in `additions`; the style target is `input-not-held`. Another preview on the same input changes nothing. Optional `titles: [{source, title}]` and `unitsHeader: {source, observed, expected}` compare caller-recorded text exactly; `source` should pin a revision and locator. The helper does not parse metadata formats or assert that those observations came from the fixture. Paths are portable ASCII names with slash separators, no hidden segments, and no case aliases. Declare parent directories explicitly, held or desired. The model allows up to 64 held/desired rows per list and 8 KiB per file. Its `planSha256` pins the full held byte inventory plus the reported additions, blockers, and notes.

After a **separate mock decision**, call `applyWorkspaceFixture(fixture, approval)` with `approval: {decision: 'approve-synthetic-additions', fixtureId, planSha256}` matching the independently reviewed plan. To approve a subset, first preview a reduced desired list and review that exact plan. The helper checks the binding, not the authenticity of approval. It returns a new `entries` array with held bytes copied unchanged and records the `added` paths; nothing is written to disk and the input arrays are not mutated. Re-preview using the returned entries and the same desired list: no additions remain on the fully approved branch. An explicitly approved second pass on that empty plan adds nothing. A style file already in the snapshot stays untouched; its presence is not evidence of permission to use it.

## Resume a decision interview

Start from the existing [routing prerequisites](../../research-workflow-routing/SKILL.md#select-one-next-unit-from-a-local-worklist) and [decision trail](../../research-decision-memory/SKILL.md). Add question rows: `id`, question, prerequisite IDs, answer candidates with source revision/locator, status, current resolution, and fallback ID if any. Use `open`, `conflicted`, `blocked`, `deferred`, `resolved`, or `stale`. A resolved row names the chosen answer, who decided and when, and the evidence covering the actual use. A deferral needs a named owner and a revisit date; it never satisfies a prerequisite.

1. Reject dependency cycles and unknown IDs. Surface a conflict in the prerequisite itself before asking any dependent question. Keep both answers and their sources; newer is not necessarily dispositive. A missing qualifying artifact leaves the row open. Independently eligible fallback questions may proceed without closing the primary branch.
2. On resumption, supersede the conflicted answer only with a cited resolution that addresses the disagreement. Recompute the downstream reach of that answer. Reopen answers pinned to the old resolution as stale and reconsider only that branch in prerequisite order; unrelated rows retain their status. If permission is denied, the method requiring it remains blocked. A conclusion must list any unresolved mandatory questions instead of treating a fallback or deferral as closure.

Example: Two held notes disagree about whether a toy catalog may be reused. The time-series method question waits; a separate summary-only fallback has a named owner and dated follow-up. A new ruling citing the catalog's permitted use may make that method question eligible. It does not reopen an unrelated reporting decision. No second provider is needed.

## Bound the brief and choose a kickoff gate

Use [question framing](../../research-question-framing/SKILL.md) for answerability and [phase routing](../../../workflows/phase-routing.md) for entry routes. Before handing off, record purpose and audience, candidate routes and why they fit, the user's clarification and any scoped override, permitted and excluded evidence classes, the deliverable and length cap, citation locator rules, and who decides unresolved points. Distinguish a genuine route overlap (ask what outcome the user needs) from no eligible route (hold and ask what acceptable input could unblock it). An override can select a route or format; it cannot grant source access. Preserve unsupported inputs and exclusions as named limits, not zero-result searches.

Map each question ID to source IDs and locator(s) from supplied, permitted outcomes, or to an explicit coverage gap. Record `supplied` versus `not searched`; keep a query ID only if one was actually supplied or label it proposed. For a held abstract with restricted full text, mark the full text blocked and constrain the output to what the abstract itself supports. For example, a two-paragraph review brief can report the abstract's stated objective with an abstract locator; it cannot fill in unreported methods or use a banned source class. Leave requested pagination or locators unresolved when the supplied source does not expose them.

Draft a kickoff card in the brief with a template ID/revision, selected route, question and source references, ordered unit IDs and prerequisite IDs, first eligible unit, decision owner, blockers, and status `proposed` or `held`. Use distinct default sequences; include only stages needed for the requested outcome:

- `survey-v1`: scope and inclusion decision → access and protocol review → screening of permitted records → coverage brief. If coverage is missing **and** a permitted search route is in scope, attach a query proposal with target, exclusions, and the gate that precedes it. Otherwise record why there is no query proposal.
- `replication-v1`: pin target and inputs → check access, environment and split policy → propose a run/check plan → reproduction review. Do not add a query merely because an input is missing; hold on the missing exact revision or authority and refer that dependency to its owner.

The card is a plan, not a workflow or status file written to the host. Its query proposal, if any, is not executed.

## Inventory mixed sources before ingestion

Extend the held evidence list with `sourceId`, kind, exact identity, version or digest, held portion and locator, permission for the intended use, readiness, and reason/next owner. Keep identity separate from content readiness. For a supplied local PDF, record its exact held revision/digest and whether it is unread; for an empty Markdown draft, preserve its placeholder identity and mark content missing. For a video without a permitted transcript, record the supplied media identifier and declared version if held, but no excerpts or timestamps as evidence. For a supplied project revision, record its exact revision ID without inferring that files have been inspected. Use the same distinction for a webpage or docs snapshot. If a needed revision is unknown, preserve that gap rather than resolving to the latest version. A manifest row is not retrieval, transcription, extraction, or source verification.

## Prepare a beginner to make the first decision

Before handing off a novice replication brief, explain the minimum needed to choose the first gate. Training data fit a model; validation data guide model choices; a test set is reserved for the final check. Leakage occurs if information that should be held out gets into fitting or selection. In a toy book catalog, two editions of one work might have different row IDs but share the same underlying title ID. Ask what must stay together (row, work, or time block) and who will pin the split policy; don't silently adopt row-level splitting. Offer an observable check: once the grouping key is agreed, list any IDs shared between each pair of partitions and require an empty intersection. This is one leakage check, not evidence that the split is otherwise sound. With no policy or partition evidence, mark the gate pending and the check unperformed.

## Preview reusable context only on opt-in

Review only fields the caller elected to supply for this project. For each field keep value, provenance, confirmation status, scope and, where relevant, expiry or review date. Classify fields as current-confirmed, stale, unknown, or unconfirmed before checking whether the current stage needs them. Reuse a confirmed preference or reporting constraint only in scope. Ask or revalidate only missing, uncertain, or stale fields that affect the next decision; defer the rest and show why. For example, reuse a confirmed report format, ask about an expired or missing access rule when it blocks the next step, and leave an old venue preference or an unconfirmed unrelated topic untouched. Optional citation styling can wait if it doesn't affect this stage. Never treat a profile as evidence of authorization for a new use. Return the proposed field changes with the brief; without separate confirmation of scope and exact changes, persist nothing, including memory.

## Turn feasibility into a first-deliverable decision

Use [feasibility ranking](../../research-topic-feasibility/SKILL.md) for access and resource screening. Ask who would use the result, what they would accept or adopt, who owns delivery and decisions, what time/skill/budget is available, and who may see an early draft. Ask what could be dropped first if breadth and speed conflict. Record an explicit constraint, a sourced assumption, a dispute where answers disagree, and pending decisions as distinct categories, with an effect on the first deliverable for each material row. Don't infer consensus from silence.

For a toy archive project, an internal-only draft restriction limits the recipient list, unspecified breadth leaves the coverage target pending, and missing access blocks the proposed item-level analysis. Preserve its resource and adoption assumptions even while recommending an eligible summary-only brief. Name the fallback owner, the scope and assumptions that make it feasible, and the approval still pending. A ranked fallback is not a decision to begin work or release a draft.

## Carry a mechanism to proposal review

Reuse the [closest-work challenge](../../research-novelty-challenge/SKILL.md) for objective/method/evaluation overlap and keep its original claim revision open. In the proposal handoff record the proposed narrower contribution and closest-work row IDs. Separate the rationale for doing the work from the proposed mechanism (intervention or input → intermediate change → outcome). Give each premise its origin and status, and say what observation could distinguish the mechanism from an alternative. For each paper worklist row record the specific premise or link addressed, role (`supporting lead`, `contradicting lead`, or `unresolved assumption`), held source/locator if any, and the next evidence check. A lead is not confirmed evidence. A near match in a toy catalog comparison could limit a broad indexing claim to a named evaluation setting; an unsupported claim about why recall changed stays an unresolved assumption, not part of the contribution. Retain conflicting leads even if they would narrow the proposed story further.

## Orient a reader in pinned research code

For a benign supplied local fixture, create a reader-ordered tour, not a review conclusion. Pin each stop to revision, path, symbol and line range; for an inspected stop include the exact symbol-byte digest. Start at the entry point and trace directly observed links to normalization, estimator and output. For each link note what static evidence connects the stops, which frozen fixture is relevant, and what remains uninspected. A README can supply a setup lead but cannot establish successful setup; name the missing check and mark it not run. Don't leave an uninspected plugin or renderer looking like a verified edge.

For revision comparison, keep the original stops and record a second pinned anchor only if it resolves. At the old anchor, different symbol bytes for the same established identity mean `changed`. An unchanged symbol found uniquely at a new inspected anchor means `moved`; record the new location, not a fabricated old line number. If a relocation also changes bytes, only mark `moved-and-changed` when the identity is independently supported; otherwise mark `unknown`. Mark `removed` only when the old stop is absent and the supplied target inventory covers the relevant scope with no plausible successor. Ambiguous matches or incomplete inspection are `unknown`, not removals. For example, in a frozen toy analysis, one helper's body can match at a different anchor, a second can differ in place, a third can be absent from a complete supplied inventory, and an uninspected renderer stays unknown. No execution or repository acquisition is part of this tour.
