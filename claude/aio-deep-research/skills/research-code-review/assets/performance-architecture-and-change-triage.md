# Evidence triage for a local change review

Use this R29 supplement when reviewing a pinned change also requires checking a performance claim, an architectural boundary or a readiness handoff. Start with the parent skill's exact-byte review receipt for ordinary checks and finding closure; this supplement does not replace it. Keep attribution and source revisions in the private audit.

## Performance: separate inspection from measurement

Inventory the paths and languages in scope. For each inspected routine, anchor the static observation, explain which input sizes drive the work, and distinguish traced, uncalled and unknown reachability. A nested scan can be a candidate even when the workload never calls it. Name uninspected paths and unavailable profiler results separately. Only rank an observed hotspot within its pinned workload, environment, input, code revision and trace; do not rank a static candidate against it as a measured result. A benchmark that did not trace the candidate cannot promote it.

## Architecture: compare wiring to accepted rules

Record the observed direction and exact source site of each import or call. Mark an edge prohibited only when it matches an approved rule at a pinned locator; a roadmap is not an approved rule. Mark a directly observed but undocumented edge `observed-only`. Leave unresolved dynamic destinations `unknown`. Separately anchor what each module means by a shared term: conflicting definitions do not identify the responsible owner of a third usage. Do not treat a tour as an audit verdict.

## Change packet: show what can and cannot close

- Draft locally against the supplied template and pinned diff. Group hunks by behavior, schema, presentation and formatting. Give each group its rationale, risk, evidence and unchecked scope; link a finding only to the group it applies to. Record build and golden fixtures as scoped observations, not substitutes for an untested error path.
- Preserve criterion IDs. Resolve only the criterion with a passing, matching current receipt. Compare the same check and workload on baseline and candidate to flag a regression; do not merge to make the comparison. Record whether the checkout is dirty and retain it. Possible dispositions are retain for follow-up, request a separate integration decision, or defer; none changes repository state.
- Compare required checks with the explicit current-head requirement record. A prior pass, an unrelated local pass or an ambiguous issue reference cannot establish readiness or issue closure. Require a current anchored observation to resolve a moved thread. If configuration or closure intent is unclear, leave it unresolved.
- Keep unchecked template attestations unchecked. For migrations, identify the last known usable snapshot separately from rollback verification. Provide an exact manual comparison and expected result, label it unrun until observed, and do not claim rollback, posting, reviewer assignment, cleanup or any other action from a draft.

## Shared replay: fictional school supply summaries

Everything below is invented input, including receipts, timing, revisions and an approved-rule record. The example calls a traced path a hotspot when it accounts for more than half the recorded duration; that is a fixture threshold, not a universal rule. The replay checks classification and evidence binding only; no code under review is executed and nothing here proves real runtime performance, scientific support, approval or an external action. For a real packet, independently verify the supplied revision, artifact bytes and evidence against authorized sources.

The local template's sections are Scope (`base`, `head`, `diff`), Change and risk (`groups`), Verification (`checks`, `required`, `estimator`, `migration`), and Handoff (`criteria`, `threads`, `disposition`). Render a checkbox as checked only when the corresponding attestation is `checked: true`. The planned estimator replay is to feed `[1, 2, 9]` into both pinned revisions with no explicit estimator override and compare against mean `4` at `demo-A` and median `2` at `demo-B`. This plan is `not-run`; the supplied arithmetic comparison is not a runtime replay.

```json
{
  "performance": {
    "revision": "demo-B",
    "workload": "supply list, 1000 fictional entries",
    "environment": "demo-env-1",
    "input": "supplies-v1",
    "paths": [
      {"site":"group.mjs:12","language":"JavaScript","coverage":"inspected","reachability":"uncalled","candidate":"For each room scan all supply entries: rooms × entries."},
      {"site":"aggregate.mjs:8","language":"JavaScript","coverage":"inspected","reachability":"traced"},
      {"site":"legacy.py","language":"Python","coverage":"uninspected"}
    ],
    "benchmark": {"pin":"demo-bench-v1#samples/1","revision":"demo-B","workload":"supply list, 1000 fictional entries","environment":"demo-env-1","input":"supplies-v1","site":"aggregate.mjs:8","ms":18,"totalMs":30},
    "profiler": "unavailable"
  },
  "architecture": {
    "revision":"demo-B",
    "rules": [
      {"from":"plotting","to":"persistence/private","approved":true,"locator":"layout-v2#B1"},
      {"from":"ingestion","to":"exports","approved":true,"locator":"layout-v2#B2"}
    ],
    "edges": [
      {"from":"plotting","to":"persistence/private","site":"plot.mjs:3","kind":"static"},
      {"from":"ingestion","to":"exports","site":"load.mjs:9","kind":"static","absentAt":"demo-A#load.mjs:9"},
      {"from":"plotting","to":"colors","site":"plot.mjs:4","kind":"static"},
      {"from":"exports","site":"export.mjs:17","kind":"dynamic"}
    ],
    "terms":[
      {"term":"trial","definition":"whole practice session","owner":"sessions","site":"sessions.mjs:2"},
      {"term":"trial","definition":"one recorded count","owner":"counts","site":"counts.mjs:6"},
      {"term":"trial","definition":null,"owner":null,"site":"summary.mjs:8"}
    ]
  },
  "change": {
    "base":"demo-A","head":"demo-B","diff":"demo-diff-v1#A-to-B","template":"local-template-v1","dirty":true,
    "issue":{"id":"DEMO-1","closure":"ambiguous"},
    "required":{"head":"demo-B","ids":["required-ci","cross-platform"]},
    "comparison":{"base":"demo-A","head":"demo-B","check":"larger-smoke","workload":"supplies-v2","before":"passed","after":"failed","pin":"demo-smoke-v1#pair"},
    "checks":[
      {"id":"required-ci","head":"demo-A","status":"passed","pin":"demo-ci-v1#A"},
      {"id":"cross-platform","head":"demo-B","status":"not-run"},
      {"id":"build","head":"demo-B","status":"passed","pin":"demo-build-v1#B"},
      {"id":"golden","head":"demo-B","status":"passed","pin":"demo-golden-v1#B"},
      {"id":"seeded-error","head":"demo-B","status":"not-run"},
      {"id":"manual-replay","head":"demo-B","status":"not-run"}
    ],
    "threads":[{"id":"thread-1","head":"demo-A","anchor":"estimate.mjs:5","movedDiscussion":"discussion-2"}],
    "criteria":[{"id":"DEMO-1.a","check":"golden"},{"id":"DEMO-1.b","check":"seeded-error"}],
    "groups":[
      {"kind":"behavior","hunk":"estimate.mjs:5","rationale":"Default to median so one unusually high count does not dominate the summary.","risk":"The default changes reported values.","evidence":"demo-estimator-v1#case-1","finding":"DEMO-F1","unchecked":"manual-replay"},
      {"kind":"formatting","hunk":"estimate.mjs:12","rationale":"Align indentation.","risk":"None identified in the inspected whitespace hunk.","evidence":"demo-diff-v1#whitespace"},
      {"kind":"presentation","hunk":"labels.mjs:3","rationale":"Use Entries instead of Items in the display label.","risk":"Rendered label has not been checked.","evidence":"demo-diff-v1#label","unchecked":"rendered display"},
      {"kind":"schema","hunk":"export.mjs:7","rationale":"Rename count to entries in the export.","risk":"Older readers may not recognize entries.","evidence":"demo-diff-v1#schema","unchecked":"migration replay"}
    ],
    "estimator":{"pin":"demo-estimator-v1#case-1","base":"demo-A","head":"demo-B","values":[1,2,9],"mean":4,"median":2},
    "migration":{"lastUsable":"demo-snapshot-v1","rollback":"not-run","manual":"Replay a row with count=2; compare with entries=2 and confirm the totals remain 2."}
  }
}
```

From the checkout root, run `node --test test/research-code-review/scripts/check-performance-architecture-and-change-triage.test.mjs` or print the local example with `node skills/research-code-review/scripts/check-performance-architecture-and-change-triage.mjs`. These are checkout commands, not installed-package prerequisites.
