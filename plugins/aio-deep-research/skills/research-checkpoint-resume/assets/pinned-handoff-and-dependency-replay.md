# Offline checkpoint stewardship

Use these R44 checks after the ordinary checkpoint check. The checkout fixture exercises fictional local records only:

```sh
node --test test/research-checkpoint-resume/scripts/check-pinned-handoff-and-dependency-replay.test.mjs
```

The R44 helper accepts records in memory. It does not read files, launch stages, write indexes, grant permission, or establish that a person reviewed a handoff. The separate toy adapter described below runs only its fixed in-memory operators.

## Prepare and inspect a cold handoff

Bind the brief to the SHA-256 of the exact checkpoint bytes. Keep a separate checklist of expected blocker IDs when assembling the brief: if the handoff omits the blocker report, the checklist entry is what allows a recipient to identify the gap as unknown. Do not infer clearance from a missing report or the absence of a checklist entry. Supply explicit action ranks, completed/pending states, and a rationale locator for each pending action. Include a rejected option and rationale, separate current decisions and open questions, and name where to report an inaccessible item without exposing its source.

`previewHandoff` projects the visible fields and includes only permitted pointer IDs. Repeated observations with the same kind and ID merge into one row, retaining distinct pointers; lessons stay separate. The fictional-token check is a fixture guard, not a production secret scanner. Review the preview before saving or distributing anything. `readHandoff` accepts only the projected brief, the checked checkpoint digest and the recipient's authorized pointer IDs. A missing permitted rationale locator or a digest mismatch leaves the action unrecoverable. Even with a matching checkpoint and a completed check, a generic pending action without that locator is not handoff-ready. Do not jump past the highest-ranked pending action when it lacks a locator. `searchHandoff` returns current rationale, pending actions and questions separately; it does not search superseded decisions.

Handoff readiness means the recipient has enough information to receive the work, not that open blockers are resolved or that work can begin. Actual cold-review acceptance still requires a recipient to reconstruct the next action and limitations without the original transcript. Record what that recipient could recover; the local fixture is not a substitute.

## Plan dependency-aware replay

Give `planReplay` a typed stage graph, pinned catalog digests, stage parameter and environment digests, and prior successful receipt descriptors. Cycle, missing catalog binding, and incompatible edge checks precede any returned plan. A stage's input digest binds its catalog entries, configuration and upstream input and retained receipt digests. Changing a node's own inputs or an upstream node reopens the affected path; an independent node with exact inputs retains its prior receipt. A declared failure is a caller-supplied observation, not a run by this helper. Failed or skipped nodes make the plan incomplete, and their consumers are skipped. Even a fully reusable plan reports candidates only. Verify real receipt bytes and current approvals outside the preview.

### Execute the bounded toy replay

Unlike the planner, `replayToy(stages, catalog)` runs fixed operators on supplied bytes in memory. It checks every supplied catalog digest against the bytes and uses `planReplay` to validate the graph before running any operator. The operators read a short numeric row, summarize text, or total a numeric row. A text summary cannot feed the numeric consumer. The adapter does not accept caller-defined operators, read source paths, or launch external actions.

A toy receipt records the exact catalog, operator and fixture-environment pins and the upstream receipt digests. A malformed numeric row produces a failed upstream receipt and a skipped consumer receipt naming the blocker; the run has no passing summary. Unchanged valid inputs produce byte-identical receipt JSON on replay. `fixture-pass` applies only to this exercise, not to planner candidates or a real workflow.

## Revision-bound resume brief

The examples use fictional tile and frame notes. The brief operates on supplied records and bytes; it does not read files or authorize a return to an earlier phase. Use the [cold handoff checks](#prepare-and-inspect-a-cold-handoff) to assess whether the recipient can recover the next action.

### Phase journal

`resumeReview` reuses the run-resume dispositions from [Checkpoint stewardship](checkpoint-stewardship.md): skip completed queries, keep failed queries open, and reopen dependent screening when its bound export is missing or its digest changes. Skip inspections only when the source pin still matches. If the budget leaves a source unread, record `read-budget`; `inspect-next` is planned work, not a completed read. The brief leaves the question unanswered.

### Gate history

`reconstructRun` reconstructs the current completed and skipped gates from events in journal order. In the R32 example, the return to evidence review is shown only if the decision matches the current revision, evidence digest, and route and still binds to the exact completed source-gate event. A replacement source-gate event or stale decision cannot select the route. A completed evidence gate from before the return is history, not proof of review after the return.

### Revision comparison

`compareRevisions` verifies the supplied snapshot bytes and compares stable artifact IDs to distinguish renames from content changes. It reports changes to the result separately. Two snapshots without a decision record cannot establish the previous decision state.

## Checkout acceptance

From the checkout root, run `node --test test/research-checkpoint-resume/checkpoint-replay-and-resume-evidence.test.mjs` separately from the planner check above. This fixture covers failed and byte-identical replay receipts, the bounded review restart, a missing rationale locator, a stale or replaced R32 return binding, and revision comparison. Receipts are local fixture evidence only, not observed human work, native integration, consent, measured performance, or release evidence.

## Preview a local memory inventory

`previewInventory` checks approved notes against source digests. A referenced source with a different digest is stale; an absent referenced source is dangling. An unprocessed capture is listed separately when it has no approved note reference. Drafts are not searched or used to establish a reference. Stable identity groups collect exact note IDs and current tags for tag search and merge proposals. The preview leaves notes, captures and source records unchanged. Review each proposed disposition before persisting it.

## Recover from local command rejection

- For an unknown install pack, run `node bin/aio-deep-research.mjs list --packs` and choose a listed pack before retrying.
- If an audit omitted `--project`, supply the intended existing project directory explicitly: `node bin/aio-deep-research.mjs audit --project <directory>`.
- When `node memory/checkpoint.mjs check <workspace> <checkpoint>` reports a changed file, return to the stage that owns that file and review what changed. Do not replace the checkpoint to clear the failure or treat a new digest as approval.

These are operator instructions. The existing command outputs do not themselves provide the full recovery guidance, so this asset does not close the cross-command recovery acceptance case.
