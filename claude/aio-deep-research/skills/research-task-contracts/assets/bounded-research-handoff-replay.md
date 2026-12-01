# Check a bounded research handoff

Use this local replay to decide what a proposed plan may list in parallel, which returns are still unresolved, and what a human must verify before resuming. All records, revisions, file names, and observations are synthetic. The replay does not dispatch tasks, edit declared paths, install a gate, restore an archive, operate a reference manager, or grant authorization.

## Run the replay

From the repository root, run `node --test test/research-task-contracts/bounded-research-handoff.test.mjs`. The source-checkout test pins the SHA-256 of the first-party record serialized by `JSON.stringify`: `96021cc1a733d1b5c91b32b8841776beb1200104fff8eb80ecdcec2e2b4c4b9a`. Each acceptance unit has separate `original` and `consolidated` assertions keyed by its criterion hash. The five identical delegation consolidations replay the same collision and missing-return cases.

## Keep proposed work separate from returned evidence

1. Supply the [bundle checker](../scripts/check-bounded-research-handoff.mjs) with a bounded in-memory task list: stable ID, owner, context, prerequisites, estimate, declared writes, and expected evidence ID. Keep marked critical work inline with the lead. A new context needs a stated reason and an independently startable, read-only verification role; a stated reason is not itself evidence of independence.
2. Pass `planDelegation`'s `bytes` unchanged to the existing [delivery graph checker](../scripts/check-delivery-graph.mjs) in `--analyze` mode. The hash ties its report to the graph bytes. A collision withholds proposed waves. If both writers are needed, explicitly order their work, then recheck. A different path can remain independent. The graph checker does not validate actual write scope.
3. Pass that report, the selected plan, the current revision, and the return records to `reconcileDelegation`. Each selected task needs exactly one return with the expected owner and evidence ID, current revision, and a stated observation. When a change needs review of the combined revision, set `combinedReviewId` in the original plan and make that read-only reviewer depend on every writer. The reviewer must be distinct from those writers and return an accepted observation for the current combined revision. Missing, duplicate, stale, and unbound returns cannot clear synthesis. The positive result means `ready-for-local-review`, not integrated or finished.

## Escalate the rule, not the keyword

Replay the exact required-evidence predicate on a failing fixture and a passing control. The deterministic missing ID can nominate a specific gate. A warning triggered by the word “omitted” in “No samples were omitted.” is a seeded judgment-dependent false positive: retain a manual reviewer and do not nominate a gate from that warning.

## Resume only against current observations

Record the human owner, prior preview, latest observation ID and state, and expected postcondition. Bind confirmation to the latest observation. After an interrupted mock restore, keep the record paused until the staged copy is observed to match its inventory. Preserve the untouched pre-restore copy as the reversible fallback; the record does not apply it. When the mock selection changes, rebuild the preview from a fresh read, obtain new human confirmation, and record a distinct after-state observation matching the stated postcondition. Stale confirmation, an intended result, or a postcondition observed against an earlier read does not clear the pause.
