# Replay a local patent evidence register

Use the [local checker module](../scripts/check-local-patent-evidence-register.mjs) to organize a supplied export before comparing it against a novelty claim. The module does not retrieve, search, or verify external sources. From a source checkout root, run the fictional shelf-label replays with:

```sh
node --test test/research-novelty-challenge/local-patent-evidence-register.test.mjs
```

## Record the export and its limits

Pass `buildPatentRegister({ asOf, records, coverage, citations })` a report date and the export rows. Dates use `YYYY-MM-DD`. Each evidence object has `sourceId`, `locator`, `excerpt`, and `revisionSha256` (SHA-256 of the exact UTF-8 excerpt, not the whole register). For a recorded classification, assignee, or dispute, wrap this as `{ value, evidence }`.

- Use the supplied `familyId`. Each publication has `type` (`design` or `utility`), `jurisdiction`, `publicationId`, and `title`. Its ID is `type:jurisdiction:publicationId`. For example, `utility:AX:S17` and `utility:BY:S17` can be members of `priority-17`; a same-title `design:AX:S17` can stay in `priority-99`. The title is never a grouping key.
- Supply `status: { capturedOn, value, evidence }`, `classifications`, `assignees`, and `claims: [{ number, evidence }]` separately for each publication. An optional `ownershipDispute` records the dispute, not the owner. Use empty lists when there are no supplied observations of a kind.
- `coverage` has independent `register`, `classification`, and `nonPatentIndex` observations. Each has `state` (`incomplete` or `no-gap-recorded`), `reason`, and `evidence`; `register` also has `from` and `through`. `no-gap-recorded` does not imply complete coverage.
- A citation has `{ from, paperId, evidence }`. `from` is the citing publication's typed ID. The paper is a directed reference target, not a family member. Use `paperId: null` to preserve an unresolved reference and its original pinpoint.

## Keep boundaries and unmatched features visible

`replayClassification({ rootId, classes, neighborIds })` walks the supplied subtree in depth-first order, with siblings in export order. Each class row has `id`, `parentId` (`null` for a top-level class), `evidence`, and `records: [{ id, eligible, evidence }]`. List known boundary neighbors separately. The replay exposes supplied eligible records in excluded neighbors; it neither chooses neighbors nor judges eligibility.

`buildPatentClaimMap(input, features)` takes the register input and feature rows of the form `{ id, matches: [{ memberId, claimNumber }] }`. It attaches the exact claim evidence to each recorded match. An empty `matches` list leaves the feature unresolved; the checker does not decide whether claim text covers a feature.

Keep image search unperformed, ownership unresolved, and applicability unreviewed. Dated status, recorded assignee, and claim evidence do not establish legal scope or freedom to operate. The fictional replays do not substitute for external evidence or human review.
