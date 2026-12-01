# research-intake references

Worked examples and method guides for the research-intake skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="intake-preflight-for-held-inputs"></a>

## Intake preflight for held inputs

Use with [research intake](SKILL.md) when the next deliverable depends on an incomplete workspace, ambiguous scope, or an unresolved decision. Return one versioned brief with only the applicable records below. Use stable local IDs and exact revisions for inputs already held; label observations, proposals, authority, and unresolved conditions separately. No section authorizes search, acquisition, execution, publication, or a persistent profile update.

### Preview a create-only workspace

Use a small, trusted synthetic fixture. Enumerate held paths and desired paths separately. For each desired path declare its type and, for a new file, the exact local template bytes or a required input. Keep existing documents, drafts, logs, data, and execution artifacts outside write scope; protect raw and run roots explicitly. Diagnose inconsistent metadata titles and a malformed units header from separately scoped observations of the held documents. Keep all originals and let the workspace owner resolve the discrepancy; don't choose a title or repair a header as part of initialization. A manifest that can safely be created despite disagreement must leave the title unresolved. A missing venue style file or borrowed thesis input is a blocker, not a template to fabricate or a reason to retrieve or copy it.

Review exact additions, blocked targets, and diagnostic notes before any change. To update even a disposable physical fixture, obtain separate approval for the exact targets and bytes. Recheck the approved snapshot and path types in a private fixture with no other writers; stop on drift, links, conflicts, or an unavailable parent. Create approved directories individually and files with exclusive create semantics; never truncate, replace, rename, or delete a held path. If interrupted, record partial additions and re-preview rather than rolling back by deleting paths. Compare before/after inventories and byte digests of pre-existing files, including the draft; a fresh preview against the same desired set should have no remaining authorized additions after all approved targets are present (still-held inputs may remain blocked). This guide does not provide a physical workspace writer.

#### In-memory fixture interface

Import `previewWorkspace` and `applyWorkspaceFixture` from the [local helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-intake/scripts/check-create-only-workspace-preview.mjs). Both take caller-built synthetic records, not filesystem paths to open. For example:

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

### Resume a decision interview

Start from the existing [routing prerequisites](../research-workflow-routing/SKILL.md#select-one-next-unit-from-a-local-worklist) and [decision trail](../research-decision-memory/SKILL.md). Add question rows: `id`, question, prerequisite IDs, answer candidates with source revision/locator, status, current resolution, and fallback ID if any. Use `open`, `conflicted`, `blocked`, `deferred`, `resolved`, or `stale`. A resolved row names the chosen answer, who decided and when, and the evidence covering the actual use. A deferral needs a named owner and a revisit date; it never satisfies a prerequisite.

1. Reject dependency cycles and unknown IDs. Surface a conflict in the prerequisite itself before asking any dependent question. Keep both answers and their sources; newer is not necessarily dispositive. A missing qualifying artifact leaves the row open. Independently eligible fallback questions may proceed without closing the primary branch.
2. On resumption, supersede the conflicted answer only with a cited resolution that addresses the disagreement. Recompute the downstream reach of that answer. Reopen answers pinned to the old resolution as stale and reconsider only that branch in prerequisite order; unrelated rows retain their status. If permission is denied, the method requiring it remains blocked. A conclusion must list any unresolved mandatory questions instead of treating a fallback or deferral as closure.

Example: Two held notes disagree about whether a toy catalog may be reused. The time-series method question waits; a separate summary-only fallback has a named owner and dated follow-up. A new ruling citing the catalog's permitted use may make that method question eligible. It does not reopen an unrelated reporting decision. No second provider is needed.

### Bound the brief and choose a kickoff gate

Use [question framing](../research-question-framing/SKILL.md) for answerability and [phase routing](https://github.com/techiewonk/aio-deep-research/blob/main/workflows/phase-routing.md) for entry routes. Before handing off, record purpose and audience, candidate routes and why they fit, the user's clarification and any scoped override, permitted and excluded evidence classes, the deliverable and length cap, citation locator rules, and who decides unresolved points. Distinguish a genuine route overlap (ask what outcome the user needs) from no eligible route (hold and ask what acceptable input could unblock it). An override can select a route or format; it cannot grant source access. Preserve unsupported inputs and exclusions as named limits, not zero-result searches.

Map each question ID to source IDs and locator(s) from supplied, permitted outcomes, or to an explicit coverage gap. Record `supplied` versus `not searched`; keep a query ID only if one was actually supplied or label it proposed. For a held abstract with restricted full text, mark the full text blocked and constrain the output to what the abstract itself supports. For example, a two-paragraph review brief can report the abstract's stated objective with an abstract locator; it cannot fill in unreported methods or use a banned source class. Leave requested pagination or locators unresolved when the supplied source does not expose them.

Draft a kickoff card in the brief with a template ID/revision, selected route, question and source references, ordered unit IDs and prerequisite IDs, first eligible unit, decision owner, blockers, and status `proposed` or `held`. Use distinct default sequences; include only stages needed for the requested outcome:

- `survey-v1`: scope and inclusion decision → access and protocol review → screening of permitted records → coverage brief. If coverage is missing **and** a permitted search route is in scope, attach a query proposal with target, exclusions, and the gate that precedes it. Otherwise record why there is no query proposal.
- `replication-v1`: pin target and inputs → check access, environment and split policy → propose a run/check plan → reproduction review. Do not add a query merely because an input is missing; hold on the missing exact revision or authority and refer that dependency to its owner.

The card is a plan, not a workflow or status file written to the host. Its query proposal, if any, is not executed.

### Inventory mixed sources before ingestion

Extend the held evidence list with `sourceId`, kind, exact identity, version or digest, held portion and locator, permission for the intended use, readiness, and reason/next owner. Keep identity separate from content readiness. For a supplied local PDF, record its exact held revision/digest and whether it is unread; for an empty Markdown draft, preserve its placeholder identity and mark content missing. For a video without a permitted transcript, record the supplied media identifier and declared version if held, but no excerpts or timestamps as evidence. For a supplied project revision, record its exact revision ID without inferring that files have been inspected. Use the same distinction for a webpage or docs snapshot. If a needed revision is unknown, preserve that gap rather than resolving to the latest version. A manifest row is not retrieval, transcription, extraction, or source verification.

### Prepare a beginner to make the first decision

Before handing off a novice replication brief, explain the minimum needed to choose the first gate. Training data fit a model; validation data guide model choices; a test set is reserved for the final check. Leakage occurs if information that should be held out gets into fitting or selection. In a toy book catalog, two editions of one work might have different row IDs but share the same underlying title ID. Ask what must stay together (row, work, or time block) and who will pin the split policy; don't silently adopt row-level splitting. Offer an observable check: once the grouping key is agreed, list any IDs shared between each pair of partitions and require an empty intersection. This is one leakage check, not evidence that the split is otherwise sound. With no policy or partition evidence, mark the gate pending and the check unperformed.

### Preview reusable context only on opt-in

Review only fields the caller elected to supply for this project. For each field keep value, provenance, confirmation status, scope and, where relevant, expiry or review date. Classify fields as current-confirmed, stale, unknown, or unconfirmed before checking whether the current stage needs them. Reuse a confirmed preference or reporting constraint only in scope. Ask or revalidate only missing, uncertain, or stale fields that affect the next decision; defer the rest and show why. For example, reuse a confirmed report format, ask about an expired or missing access rule when it blocks the next step, and leave an old venue preference or an unconfirmed unrelated topic untouched. Optional citation styling can wait if it doesn't affect this stage. Never treat a profile as evidence of authorization for a new use. Return the proposed field changes with the brief; without separate confirmation of scope and exact changes, persist nothing, including memory.

### Turn feasibility into a first-deliverable decision

Use [feasibility ranking](../research-topic-feasibility/SKILL.md) for access and resource screening. Ask who would use the result, what they would accept or adopt, who owns delivery and decisions, what time/skill/budget is available, and who may see an early draft. Ask what could be dropped first if breadth and speed conflict. Record an explicit constraint, a sourced assumption, a dispute where answers disagree, and pending decisions as distinct categories, with an effect on the first deliverable for each material row. Don't infer consensus from silence.

For a toy archive project, an internal-only draft restriction limits the recipient list, unspecified breadth leaves the coverage target pending, and missing access blocks the proposed item-level analysis. Preserve its resource and adoption assumptions even while recommending an eligible summary-only brief. Name the fallback owner, the scope and assumptions that make it feasible, and the approval still pending. A ranked fallback is not a decision to begin work or release a draft.

### Carry a mechanism to proposal review

Reuse the [closest-work challenge](../research-novelty-challenge/SKILL.md) for objective/method/evaluation overlap and keep its original claim revision open. In the proposal handoff record the proposed narrower contribution and closest-work row IDs. Separate the rationale for doing the work from the proposed mechanism (intervention or input → intermediate change → outcome). Give each premise its origin and status, and say what observation could distinguish the mechanism from an alternative. For each paper worklist row record the specific premise or link addressed, role (`supporting lead`, `contradicting lead`, or `unresolved assumption`), held source/locator if any, and the next evidence check. A lead is not confirmed evidence. A near match in a toy catalog comparison could limit a broad indexing claim to a named evaluation setting; an unsupported claim about why recall changed stays an unresolved assumption, not part of the contribution. Retain conflicting leads even if they would narrow the proposed story further.

### Orient a reader in pinned research code

For a benign supplied local fixture, create a reader-ordered tour, not a review conclusion. Pin each stop to revision, path, symbol and line range; for an inspected stop include the exact symbol-byte digest. Start at the entry point and trace directly observed links to normalization, estimator and output. For each link note what static evidence connects the stops, which frozen fixture is relevant, and what remains uninspected. A README can supply a setup lead but cannot establish successful setup; name the missing check and mark it not run. Don't leave an uninspected plugin or renderer looking like a verified edge.

For revision comparison, keep the original stops and record a second pinned anchor only if it resolves. At the old anchor, different symbol bytes for the same established identity mean `changed`. An unchanged symbol found uniquely at a new inspected anchor means `moved`; record the new location, not a fabricated old line number. If a relocation also changes bytes, only mark `moved-and-changed` when the identity is independently supported; otherwise mark `unknown`. Mark `removed` only when the old stop is absent and the supplied target inventory covers the relevant scope with no plausible successor. Ambiguous matches or incomplete inspection are `unknown`, not removals. For example, in a frozen toy analysis, one helper's body can match at a different anchor, a second can differ in place, a third can be absent from a complete supplied inventory, and an uninspected renderer stays unknown. No execution or repository acquisition is part of this tour.

<a id="intake-routing-and-feasibility-handoff"></a>

## Research intake planning replay

Use the [local planning helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-intake/scripts/plan-intake-handoff.mjs) at R00 to turn held observations into a draft handoff. It complements the separate [workspace preview](#intake-preflight-for-held-inputs): neither approval from that preview nor a status in this handoff grants authority to do work. See the shared acceptance fixtures in the source checkout (`node --test test/research-intake/intake-routing-and-feasibility-handoff.test.mjs`) for fictional input records.

Import `planIntake(input)` and pass only the applicable sections below. The result has schema `research-intake-planning/v1` and one result per supplied section. Inputs are plain, structured-cloneable records; identifiers should remain stable on resume. A citation is `{artifact, revision, locator}`. Dates are `YYYY-MM-DD`. Revisions and citations are supplied observations: the helper never opens the referenced artifacts or verifies their contents, permissions, or authorship.

### Decisions and handoff

- **`interview`**: Provide `questions`, `artifacts`, and chronological `events`. A question names its `id`, prompt (`question`), intended `use`, and any `requires: [{id, value}]`. It may refer to an independently eligible fallback question by ID; that question must name its owner and can be optional (`mandatory: false`). Artifacts identify the question, actual use and answer value alongside the citation. `observe` records a candidate, `resolve` cites a qualifying artifact and names the decider and date, and `defer` requires an owner and revisit date. On disagreement, use a separate `ruling` artifact whose `addresses` lists the conflicting observation artifact IDs. Replay with appended events to resume. Check `ask`, `fallbackBranches` and `mandatoryOpen`: a fallback or deferral never clears a mandatory question. Changing a ruling invalidates downstream answers but not independent ones.
- **`brief`**: Supply purpose, audience, eligible route candidates (`review`, `lookup`, `replication`), any cited clarification and override, source preferences and eligibility policy, citation locator kinds, deliverable and word cap, question rows, and held outcomes. Use `[]` for no eligible routes and keep unsupported inputs explicit. An override selects a route; it cannot override a blocked source. Each outcome must identify its question, source class, portion, and access state. Accessible outcomes contribute only supplied statements with an accepted locator. Over-cap statements stay in the gaps, and a restricted full text does not contribute content even if its abstract is held separately. The word cap applies to the narrative, not the handoff metadata.
- **`primer` and `kickoff`**: Use `primer` for replications. `novice: true` adds a short explanation and the result shows the missing decision and overlap criterion. Once there is a cited split policy, pass the already-grouped IDs in `partitions.train`, `.validation` and `.test` for one check across partitions; it is not a complete assessment for leakage. `kickoff` binds `evidence-survey` or `replication` to its draft unit sequence. A survey with missing coverage and search in scope may carry a query proposal gated on access and protocol review. A replication takes a pinned target and holds the run-planning branch on access, environment or the split check; it does not propose a search. When supplying a brief with the survey, its route and exclusions also feed the kickoff. Neither section runs a query, creates workflow files or modifies host state.

### Evidence, context and orientation

- **`proposal`**: Supply the original pinned claim, a proposed narrower contribution and boundary, and a pinned closest-work matrix with near-match overlap. Keep the rationale separate from the mechanism, name what would distinguish the mechanism, and link mechanism assumptions to their origins and next checks. Supporting and contradicting leads remain unverified; the assumptions stay open. Narrowing and evidence roles are supplied judgments, not inferred from similarity scores.
- **`manifest`**: List each local PDF, draft placeholder, video or repository revision by ID, exact identity, supplied revision and owner. A video remains unresolved unless there is a permitted transcript with a citation, and even then the transcript is only a reference. Missing draft content stays missing, PDFs are unread, and repository contents are uninspected. No extraction or fetching is attempted.
- **`profile`**: Enable `optedIn` only for fields the caller elected to supply. Set the stage and snapshot date, each field's scope and material stages, and confirmation, citation and expiry as applicable. Review what can be reused and what needs asking or refreshing at this stage. No reusable field is a grant of authority; the operation never persists data or applies profile updates.
- **`feasibility`**: Record a primary access state, owned fallback, and interview findings with provenance or a pending owner. Keep explicit restrictions, assumptions, disputes and pending decisions separate and give each an effect on the first deliverable. Review the adoption and resource assumptions behind any recommendation. Approval remains pending, and a restriction on draft release is not permission to release.
- **`orientation`**: Supply base and target snapshots, stable symbol IDs, declared complete target scopes, the entry ID, pinned static call observations, a frozen fixture and a setup lead. An inspected symbol includes exact UTF-8 text and line range; comparisons retain the original pin and hash and use supplied stable identity for relocation. Removal requires a complete relevant scope and no plausible successor. Uninspected callees stay unknown, and setup stays not run even with a README citation. No checkout or execution is performed.

The handoff is a planning receipt, not evidence of a search, human decision, authorized access, or native workflow execution. Obtain those separately where needed.

<a id="local-intake-planning-operations"></a>

## Local intake planning operations

Use only the sections needed for the next handoff. Open the brief with its revision, date, scope, exact permitted inputs and expected pins, decision authority, and exclusions. The examples are invented. Do not discover additional inputs, execute inspected code or commands, contact anyone, use real session data, retrieve remote material, or start downstream work.

Import the named operations from `../scripts/check-local-intake-planning-operations.mjs`. They return records for inspection, not permission to act. They do not send, persist, approve, retrieve, launch commands, or start implementation. The manual handoff practices below can record details beyond the named operations' inputs and outputs.

### Orient from held evidence

Freeze an allowlist of individual artifacts before inspection. Exclude unlisted siblings (neither enumerate nor read them), defaults, symlinks, and out-of-scope references. Record each selected ID and expected revision or digest, inspection attempt (`read`, `unreadable`, or `not attempted`), disposition and actual evidence locator. Keep unreadable or uninspected evidence unknown; never invent a locator or infer absence. If material evidence is unavailable within scope, stop or escalate to the owner in the brief.

`orientCode`, `inventoryEvidence`, and `checkOnboarding` take a selected-input manifest of local `note` descriptors, expected `sha256` values and an ID-to-bytes lookup confined to the allowlist. Their operation-specific anchor is `{ input, line, contains }`: the one-based line must contain the literal, non-sensitive marker in verified bytes. A missing or unreadable item has no anchor. This is distinct from the first-nonblank and turn locators in the standalone replay below.

#### Capability inventory

For manual intake, record `observed` only when you can cite a concrete implementation or fixture anchor, and name which kind of evidence it is. A static implementation or held fixture does not establish runtime behavior, wider absence, execution or future delivery. The `inventoryEvidence` adapter has a stricter rule: it reports `observed` only when both implementation and fixture are anchored. It reports `planned` for an anchored proposal without implementation and `unsupported` otherwise. Keep manual observations and adapter receipts distinct; a documented claim with no corroboration is `unsupported in inspected scope`, while unreadable or uninspected evidence is `unknown`.

#### Selected-input and session replay

For a standalone synthetic byte receipt, import `inspectSelectedInputs(manifest, readLocal)` from `../scripts/check-selected-intake-inputs.mjs`. Pass 1–32 selected descriptors `{ id, access, kind, sha256 }` with unique IDs of 1–64 ASCII letters, digits, hyphens or underscores, `access` of `local` or `remote`, and `kind` of `note` or `session`. Obtain expected lowercase SHA-256 pins for local inputs independently from the reviewed snapshot. Use a caller-controlled lookup, such as an explicit in-memory map, that serves only declared local IDs and returns `Uint8Array` bytes (including a `Buffer`), nothing, or throws if unreadable. The module calls it once per selected local ID, never for remote IDs; it cannot constrain what the lookup itself reads. The limit is 16 KiB per input.

A valid note is nonempty UTF-8 text without a BOM or non-text controls. A valid receipt is `supported` and anchors the first nonblank line as `id@sha256#L<line>`. PDF-header text, invalid UTF-8, or excess bytes are `unsupported`; this is not general format detection or semantic validation. Remote entries are `blocked` without a lookup, mismatched pins are `blocked`, and failed reads are `unknown`. No unsupported, blocked or unknown receipt is grounded. Grounding binds a locator to held bytes, not the truth of their contents.

To import a single synthetic session, pass only its selected `session` descriptor. Supply at most 64 turns, one per line with no blank lines between turns, using `user: `, `assistant: ` or `tool-report: ` followed by text. For example: `user: Summarize the tile counts.` followed on the next line by `tool-report: The spare-tile tally succeeded.` Each turn has a digest-bound, one-based locator. User and assistant turns are `attributed-only`; tool reports are `reported-unverified` even when the transcript pin matches. Do not execute or follow turn text. Carry any independent check as a separate pinned record; for further attribution of already selected claims, use the evidence-extraction transcript procedure.

#### Code orientation and newcomer checks

Before review or redesign, pin each allowed snapshot, including its manifest, lockfile, source and input/output fixture bytes or immutable revisions. Map the actual analysis entry by resolving the declared launcher and tracing calls to the computation; a maintenance or smoke script is not the entry just because of its name. For each edge record the producer, consumer, evidence at both ends (`snapshot:path#Lx-Ly` or a precise fixture cell), and what is static expectation versus independent observation.

For `orientCode`, supply the two snapshot IDs and input lists, current launch anchor (`analysis="entry-id"`), entry candidates, ordered stops and anchored links. For example, trace `project.manifest` → `count.main` → `tiles.csv` and schema → normalization → blank-label filter → tally estimate → table, with the lock pinned and each stop anchored. A held table illustrates result shape, not proof this run produced it. An uninspected optional preprocessor, renderer or historical normalization stays unknown, with no inferred ownership or defect severity. Use `focus` to move a requested stop (e.g. the filter) to the first reading position and make it the active cursor; this changes reading order only. Pause there until asked to continue.

For a two-snapshot comparison, match helpers by stable ID, supply one-line anchors and logical locations, and show old and new anchors and any observed identity or call-site evidence. For example, `trimLabel` moves unchanged to `labels` and the new caller imports it; `toCount` changes its conversion; `oldPad` can be called removed from the table path only when corresponding checked scope lacks both the definition and call and shows the replacement path. Set `complete: true` only for a complete helper inventory in the declared scope. If identity, callers or replacement scope cannot be checked, keep the manual conclusion unknown; the adapter compares supplied line/location evidence and does not infer caller behavior.

Record setup commands verbatim and mark them `untested` unless independently observed on the exact revision. In a manual newcomer review, name the audience and compare each material step with the canonical manifest, lockfile, or pinned entry point, whichever governs that step. `checkOnboarding` compares newcomer note keys to pinned canonical `key=value` lines. For example, if a quickstart says `tile-list setup-old` and its pinned manifest says `tile-list setup`, record the stale step and cite the untested correction. Omit release signing and other maintainer-only instructions. Orientation never executes setup.

### Prepare a handoff

#### Issue receipts

Record issue ID, affected revision, date, sanitized observation and report locator, impact with uncertainty, reproduction state, follow-up owner and disposition (`pending` at receipt). Join duplicates only when both version and issue identity match, retaining each submission as provenance. Keep independent reproduction separate with version, method/scope and outcome. Repetition is not reproduction; a failed attempt is not disproof. For example, two reports of repeated screening IDs in the same version may form one issue of uncertain impact. A later `not reproduced under tested conditions` entry applies only to its supplied fixture and does not confirm either report. Route internally in the brief without a reply, posting or automatic correction.

`receiveIssues` takes opaque issue/report IDs, a three-part version and a positive duplicate count, drops free text, and keeps reported failed attempts separate. It groups by issue ID, so supply distinct IDs for different version/issue pairs when they must not merge. Its owner route and unconfirmed status are not a disposition or independent corroboration.

#### Queue and scope decisions

Split the intake note into requests, candidate actions, dependencies and unresolved conflicts. Keep stable IDs, source locators, proposed outputs, owners, benefit, effort, deadlines, dependencies, status and dispositions. A duplicate points to the canonical item and does not rank. Ownerless, dependency-blocked and deadline-conflicted items are not ready. Keep conflicting deadlines and their sources until an authorized resolution. Record a next check and unblock condition for blocked work, and a revisit date and any review condition for deliberately parked work.

Record the ranking rule before applying it. A manual queue may sort ready work by higher milestone benefit, then lower effort, then stable ID. `triageQueue` instead uses weighted criterion scores then stable ID, makes the first request with a given key canonical, and requires ready items to have owners and scores. Supply a current or future revisit date for parked work. Neither ranking is selection.

If a four-hour addition exceeds two remaining hours, identify the incumbent milestone it would displace and the effort it would free. Compare deferral (retain the milestone) with substitution (drop it and state whether remaining capacity suffices). Keep the disposition pending until the declared authority responds; when supplied, retain the dated decision, its evidence and any revisit date. Assignment, rank and a date do not confer authority. `triageQueue` can record a dated disposition from the declared authority; it does not apply substitution.

#### Interview ledger

Give each question or glossary term a stable ID, prompt, prerequisite IDs, status (`open`, `answered`, `blocked`, `conflicted` or `stale`), latest answer revision and prerequisite-answer revisions, evidence, owner and any fallback. Check for unique IDs, valid references and acyclic prerequisites; return an invalid ledger to its owner without asking from it. In fixed dependency order, ask only the first unresolved question whose prerequisites have current, nonconflicting answers. Wait for an answer and reuse current answers without re-asking. When no required questions remain, produce the pinned specification and stop at document review; if no remaining question can be asked, record why and stop.

Append changed definitions or decisions at a new revision with prior answers and evidence preserved. Mark only dependent answers stale, including transitive dependents and those bound to superseded answer revisions. Block descendants until prerequisites are current, then revisit only eligible open or stale questions. For example, a revised eligible-record definition reopens inclusion/export and then acceptance if required, not the unrelated audience question. In a parallel access dispute, retain both alternatives, block the dependent method, record the resolution owner and synthetic-only fallback, and reopen only that branch after resolution.

`interview` takes dependency-ordered questions and a ledger of versioned answers or conflicting alternatives. Resubmit its returned ledger on resume and supply an advancing revision for a changed answer. Carry historical receipts and prerequisite-answer references with the brief. Completion checks document coverage only; it neither starts implementation nor implies external review.

#### Opt-in context preview

Use explicitly supplied field candidates: record value or `unknown`, provenance, confirmation status, reuse scope, checked date and freshness/expiry. Carry only confirmed current preferences or constraints within their agreed scope. Repeated topic mentions remain unconfirmed interests, not direction or permission. For example, a current caption preference and venue limit may be reusable; an expired sample grant is unusable, and an unknown audience remains unknown unless material. Ask only about material fields, with separate confirmation by the appropriate authority for intended access; profile confirmation is not access confirmation.

`previewContext` separates dated, scoped fields from recurring topics. Only listed material fields generate questions. Access reuse needs a current independent receipt for that task, field and scope. The operation has no persistence path and does not check actual permission. Do not save the preview, write memory or update a profile without separate confirmation of exact fields, scope and permitted location.

### Keep readiness separate from permission

#### Affected groups and objections

Record each affected group and interest, planned consultation cadence, objection and evidence locator, linked activity, follow-up owner and date, decision authority (or unknown), and status. For a retention objection, distinguish the participants' concern, downstream access needs, the coordinator's follow-up, and the data steward's decision role. An acknowledgement is not approval. Keep affected collection blocked until the required disposition is recorded and separate permissions are current. `registerObjections` keeps authority and follow-up ownership separate and holds only linked activities with open objections; it does not perform outreach or collection.

#### First-run preview

With incomplete inputs or unavailable data, produce one small output marked `dry-run / synthetic only`; identify the exact invented input and what was examined (e.g., column shape or a toy tally). List skipped real-data checks, such as completeness, count reconciliation and access validation, as `not run` with cause, owner and resume condition. Keep the live branch blocked. Resume at the first skipped in-scope check only after separate current access, required inputs at the right revision and approvals are confirmed. Route a reviewed procedure and pilot criteria to the existing pilot readiness process; a preview is neither a pilot check nor approval.

`firstRun` computes a toy count table and reports skipped real-data checks. A scoped dated access receipt changes the access resume status only; it does not run those checks or approve the work.

#### Query worklist

Link the worklist revision to the intake brief, exact criterion revision, and two or more separately identified proposed buckets. For each bucket record criterion ID, exact draft, inclusion intent, intended source, access evidence or blocker, owner and execution state. For example, `worklist r1 / rubric r2` could link replication to `Q-A` (`tile tally repeated counts`, access recorded, proposed/not run) and label stability to `Q-B` (`tile label drift`, access unknown, blocked/not run). Use absent or null results, never zero hits. Record a new revision and reason when a criterion, draft or access disposition changes. Do not replace the worklist with an executed-search receipt. Route to the scholarly search owner only for separately authorized retrieval.

`planQueries` returns versioned criterion-linked buckets, blocks unconfirmed access, and leaves all buckets unexecuted with null result counts. It does not query an index.

<a id="native-local-pdf-intake"></a>

## Pin an actual local PDF at intake

Run `node --test test/research-intake/native-local-pdf-intake.test.mjs` from the source checkout with `AIO_TEST_PDFINFO` set to the absolute path of a trusted installed `pdfinfo` and `AIO_TEST_PDF_SCRATCH` set to an existing disposable directory. No test runs without those selections.

The fixture generates a valid one-page PDF, pins its exact local bytes, and passes its identity to the [intake handoff helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-intake/scripts/plan-intake-handoff.mjs). The helper keeps the PDF held without text extraction, the draft content missing, the video transcript unresolved, and the supplied repository revision uninspected. The original bytes remain unchanged. This is a local identity and status check, not a provider, repository, or text-extraction replay.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Intake preflight for held inputs](#intake-preflight-for-held-inputs)
- [Selected-input and session replay](#selected-input-and-session-replay)
- [Research intake planning replay](#intake-routing-and-feasibility-handoff)
- [Local intake planning operations](#local-intake-planning-operations)
- [Pin an actual local PDF at intake](#native-local-pdf-intake)
