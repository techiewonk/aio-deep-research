# research-checkpoint-resume references

Worked examples and method guides for the research-checkpoint-resume skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="checkpoint-stewardship"></a>

## Checkpoint stewardship

Use the existing `memory/checkpoint.mjs` for exact file freshness and worklist handoff. Its dependency check already revalidates changed artifacts and preserves unrelated completions. The companion helpers in `../scripts/check-checkpoint-stewardship.mjs` add narrower decisions that depend on the kind of record, not just its digest.

- **Memory inventory.** Inspect only the explicit intersection of the manifest and the allowlist. Supply a reader over bounded fixture note bytes or `undefined` for a missing entry. Report unindexed captures, dangling in-scope links, missing entries, and equal digests separately. A merge proposal names an existing canonical destination and retains exact source paths and locators, including conflicting and repeated findings. Do not edit or delete anything or mark a capture indexed.
- **Run resume.** Skip recorded completed queries; keep failed queries open. Reopen screening if its bound export is missing or differs; keep other screening unchanged. After a batch, keep the next one unstarted unless the review record is for the exact batch and input digest and says to continue. A launch with no matching terminal receipt or disposition requires inspection of the original attempt ID. None of these records grants permission to proceed or relaunch.
- **Manuscript handoff.** Record the proposed draft revision; retain prior decisions and build receipts visibly as history. Reopen reviews whose input bindings are obsolete. Missing results block results drafting and yield an ordered, owner-scoped handoff. A passing build does not grant submission authority; a record for another revision does not clear the hold.
- **Cleanup only as a proposal.** For the supplied inventory, keep referenced items and list unreferenced scratch for review. Do not infer that even unreferenced files can be deleted.
- **Recovery.** Stop when a required checkpoint is missing. After an isolated fixture restoration, compare output bytes with the frozen baseline and leave the owner's prevention retest open. If a checkpoint is unreadable and surviving records disagree, report their pointers and digests as facts and the authoritative revision as unknown. Do not replay or close the run. For the synthetic receipt exercise only, use a caller-owned directory without concurrent external writers. A retry with the same operation ID publishes at most one complete receipt, reports retained staging remnants, and does not overwrite conflicting or unrelated files. This tests interrupted staging and retry, not power-loss durability.

These helpers compare supplied records or local fixture bytes. They do not authenticate approval, run research, or verify an actual production recovery. The timed workspace restoration case is open: it still needs an explicitly approved snapshot exercise with measured elapsed time and data age, separate missing/extra findings, and objective checks before resume.

Run from the checkout root: `node --test test/research-checkpoint-resume/checkpoint.test.mjs test/research-checkpoint-resume/scripts/check-checkpoint-stewardship.test.mjs`.

<a id="native-observed-restore-observation"></a>

## Observed synthetic workspace restore

This local drill measures recovery from a generated archive into a new, empty workspace. It checks whether the restored workspace is eligible for human review, not whether any follow-on action is authorized. The drill takes no user archives or source workspaces and uses only Node and the checkout’s `memory/checkpoint.mjs` checker. Selecting the opt-in authorizes only these fixed fixtures.

### Run from the checkout

In PowerShell, set `$node` to the absolute path of your trusted, preinstalled Node executable and `$scratch` to an existing, trusted, disposable local scratch directory outside the checkout. Do not use a workspace or a drive root as scratch. From the checkout root:

```powershell
$env:AIO_NATIVE_RESTORE_OBSERVATION = '1'
$env:AIO_NATIVE_RESTORE_SCRATCH = $scratch
& $node ./skills/research-checkpoint-resume/scripts/check-native-observed-restore-observation.mjs
```

To assert the receipts in a development checkout that includes the tests, run `& $node --test ./test/research-checkpoint-resume/scripts/check-native-observed-restore-observation.test.mjs` with the same opt-ins. The checker emits a JSON array of observations; the intentionally blocked cases are outcomes in that array, not CLI errors. Clear the opt-in variables after the drill.

The checker generates a complete source checkpoint independently of each gzip archive’s member list. It checks the staged archive digest and validates every member against fixed names and bytes before writing anything to the empty destination. It writes only checkpoint-listed members, checks the digests of the files read back from disk, and invokes the existing checkpoint checker in the restored workspace. It does not modify the generated source after staging or copy from it during restoration. Cleanup removes only the uniquely created drill directory.

`recoveryMs` is monotonic elapsed time from destination creation through archive read, restore, digest check, and (only for an otherwise eligible candidate) the local handoff query, rounded up to milliseconds. `dataAgeMs` is the observed wall-clock time minus the capture timestamp stored in the archive. The fixture uses capture offsets of one second or one day; it does not wait a day or change the system clock. The fixture objectives are at most 300,000 ms data age and 15,000 ms recovery time, except for the zero-ms recovery limit used as a negative control. These are fixture limits, not production recovery targets.

### Expected observations

| Case | Expected gate outcome |
| --- | --- |
| Complete | Both files match the checkpoint; both time limits hold; `next` is eligible for human review only. |
| Missing and extra | Required `results.json` is missing; unauthorized `unlisted.txt` is reported separately and never written; the checkpoint reports the missing file and `next` is null. |
| Extra only | All required digests pass, but the undeclared member by itself blocks `next`. |
| Older | The complete archive passes checkpoint digest checks and the recovery-time limit; its recorded capture time exceeds the age objective and `next` is null. |
| Recovery limit | All required digests and the age objective pass; measured recovery exceeds the zero-ms limit and `next` is null. |

The table lists expected assertions, not run results. Production restore, real-user and rights/approval evidence, manual checks, and assistive-technology observations are not run by this drill.

<a id="pinned-handoff-and-dependency-replay"></a>

## Offline checkpoint stewardship

Use these R44 checks after the ordinary checkpoint check. The checkout fixture exercises fictional local records only:

```sh
node --test test/research-checkpoint-resume/scripts/check-pinned-handoff-and-dependency-replay.test.mjs
```

The R44 helper accepts records in memory. It does not read files, launch stages, write indexes, grant permission, or establish that a person reviewed a handoff. The separate toy adapter described below runs only its fixed in-memory operators.

### Prepare and inspect a cold handoff

Bind the brief to the SHA-256 of the exact checkpoint bytes. Keep a separate checklist of expected blocker IDs when assembling the brief: if the handoff omits the blocker report, the checklist entry is what allows a recipient to identify the gap as unknown. Do not infer clearance from a missing report or the absence of a checklist entry. Supply explicit action ranks, completed/pending states, and a rationale locator for each pending action. Include a rejected option and rationale, separate current decisions and open questions, and name where to report an inaccessible item without exposing its source.

`previewHandoff` projects the visible fields and includes only permitted pointer IDs. Repeated observations with the same kind and ID merge into one row, retaining distinct pointers; lessons stay separate. The fictional-token check is a fixture guard, not a production secret scanner. Review the preview before saving or distributing anything. `readHandoff` accepts only the projected brief, the checked checkpoint digest and the recipient's authorized pointer IDs. A missing permitted rationale locator or a digest mismatch leaves the action unrecoverable. Even with a matching checkpoint and a completed check, a generic pending action without that locator is not handoff-ready. Do not jump past the highest-ranked pending action when it lacks a locator. `searchHandoff` returns current rationale, pending actions and questions separately; it does not search superseded decisions.

Handoff readiness means the recipient has enough information to receive the work, not that open blockers are resolved or that work can begin. Actual cold-review acceptance still requires a recipient to reconstruct the next action and limitations without the original transcript. Record what that recipient could recover; the local fixture is not a substitute.

### Plan dependency-aware replay

Give `planReplay` a typed stage graph, pinned catalog digests, stage parameter and environment digests, and prior successful receipt descriptors. Cycle, missing catalog binding, and incompatible edge checks precede any returned plan. A stage's input digest binds its catalog entries, configuration and upstream input and retained receipt digests. Changing a node's own inputs or an upstream node reopens the affected path; an independent node with exact inputs retains its prior receipt. A declared failure is a caller-supplied observation, not a run by this helper. Failed or skipped nodes make the plan incomplete, and their consumers are skipped. Even a fully reusable plan reports candidates only. Verify real receipt bytes and current approvals outside the preview.

#### Execute the bounded toy replay

Unlike the planner, `replayToy(stages, catalog)` runs fixed operators on supplied bytes in memory. It checks every supplied catalog digest against the bytes and uses `planReplay` to validate the graph before running any operator. The operators read a short numeric row, summarize text, or total a numeric row. A text summary cannot feed the numeric consumer. The adapter does not accept caller-defined operators, read source paths, or launch external actions.

A toy receipt records the exact catalog, operator and fixture-environment pins and the upstream receipt digests. A malformed numeric row produces a failed upstream receipt and a skipped consumer receipt naming the blocker; the run has no passing summary. Unchanged valid inputs produce byte-identical receipt JSON on replay. `fixture-pass` applies only to this exercise, not to planner candidates or a real workflow.

### Revision-bound resume brief

The examples use fictional tile and frame notes. The brief operates on supplied records and bytes; it does not read files or authorize a return to an earlier phase. Use the [cold handoff checks](#prepare-and-inspect-a-cold-handoff) to assess whether the recipient can recover the next action.

#### Phase journal

`resumeReview` reuses the run-resume dispositions from [Checkpoint stewardship](#checkpoint-stewardship): skip completed queries, keep failed queries open, and reopen dependent screening when its bound export is missing or its digest changes. Skip inspections only when the source pin still matches. If the budget leaves a source unread, record `read-budget`; `inspect-next` is planned work, not a completed read. The brief leaves the question unanswered.

#### Gate history

`reconstructRun` reconstructs the current completed and skipped gates from events in journal order. In the R32 example, the return to evidence review is shown only if the decision matches the current revision, evidence digest, and route and still binds to the exact completed source-gate event. A replacement source-gate event or stale decision cannot select the route. A completed evidence gate from before the return is history, not proof of review after the return.

#### Revision comparison

`compareRevisions` verifies the supplied snapshot bytes and compares stable artifact IDs to distinguish renames from content changes. It reports changes to the result separately. Two snapshots without a decision record cannot establish the previous decision state.

### Checkout acceptance

From the checkout root, run `node --test test/research-checkpoint-resume/checkpoint-replay-and-resume-evidence.test.mjs` separately from the planner check above. This fixture covers failed and byte-identical replay receipts, the bounded review restart, a missing rationale locator, a stale or replaced R32 return binding, and revision comparison. Receipts are local fixture evidence only, not observed human work, native integration, consent, measured performance, or release evidence.

### Preview a local memory inventory

`previewInventory` checks approved notes against source digests. A referenced source with a different digest is stale; an absent referenced source is dangling. An unprocessed capture is listed separately when it has no approved note reference. Drafts are not searched or used to establish a reference. Stable identity groups collect exact note IDs and current tags for tag search and merge proposals. The preview leaves notes, captures and source records unchanged. Review each proposed disposition before persisting it.

### Recover from local command rejection

- For an unknown install pack, run `node bin/aio-deep-research.mjs list --packs` and choose a listed pack before retrying.
- If an audit omitted `--project`, supply the intended existing project directory explicitly: `node bin/aio-deep-research.mjs audit --project <directory>`.
- When `node memory/checkpoint.mjs check <workspace> <checkpoint>` reports a changed file, return to the stage that owns that file and review what changed. Do not replace the checkpoint to clear the failure or treat a new digest as approval.

These are operator instructions. The existing command outputs do not themselves provide the full recovery guidance, so this asset does not close the cross-command recovery acceptance case.

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- Offline checkpoint stewardship
  - [Cold handoff](#prepare-and-inspect-a-cold-handoff) and [replay planning](#plan-dependency-aware-replay)
  - [Bounded toy replay](#execute-the-bounded-toy-replay), [revision-bound resume](#revision-bound-resume-brief), and [separate checkout acceptance](#checkout-acceptance)
  - [Memory inventory preview](#preview-a-local-memory-inventory) and [local command recovery](#recover-from-local-command-rejection)
- [Checkpoint stewardship](#checkpoint-stewardship)
- [Observed synthetic workspace restore](#native-observed-restore-observation)
