# Catalog checks and opportunity triage

Use this optional audit aid when a catalog handoff needs evidence of instruction timing, new findings versus accepted debt, or a decision on recurring work. Start with curated, permitted local records. The helper returns reports in memory; it does not inspect the checkout, change files, approve changes, or activate skills.

From the checkout root, reproduce the synthetic cases with:

```sh
node --test test/research-skill-audit/scripts/check-catalog-and-opportunity-audit.test.mjs
```

## Prepare the inputs

- **Instruction timing:** Supply ordered entry rows with explicit `link` and `action` markers. Supply the curated resources as arrays with one row per source line, marking restrictions with stable IDs. Compare original and repaired routes. A link on the action line is late; only earlier direct links count. Preserve unresolved rows and source line numbers. This is not a Markdown parser or a check of indirect routes.
- **Catalog ratchet:** Supply the artifact inventory, reference IDs and targets, stable text block IDs in canonical-first order, explicit helper candidates, and accepted finding records. Exact block text identifies copies. Match debt by finding kind, ID and applicable target or canonical block, so a changed target is a new finding. Treat unreferenced helper candidates as suspected, not as proof of non-use or an instruction to delete.
- **Authoring handoff:** Supply a pinned revision, a shared failure pattern, the overlapping route and alternative, and redacted handoffs with stable IDs and independently checked fixture IDs. Two different failing fixtures can justify one extension or composition; reruns, one-offs and transient outages do not count. Include the comparison and evidence in the existing authoring handoff. Route a wrong handoff to phase routing and a missing check to artifact verification; retain a transient outage as no-change. For approved intake notes, use a curated proposal key to merge duplicates and preserve each note's source pointer plus any rejection or deferral reason. Verify independence and intake permission before calling the helper; local labels are not authority.

### Regression scoring

Use `proposeRegression` with supplied fictional summaries for the authoring handoff. Supply the catalog revision, skill SHA-256 digest, failure pattern, existing route and expected regression behavior. Each envelope carries an opaque ID, kind, permission marker and digest. Inspect these fields first; do not access the payload of a denied, mismatched or non-summary record. A fixture permission marker controls fixture intake only; it is not evidence of consent.

Provide sanitized summaries only: fixture ID, pattern, cause and a modeled score (`0` or `1` = failure, `2` = pass). Two distinct failing fixture IDs for the same failure pattern and skill digest justify one extension or composition of existing coverage. A rerun is not independent. Defer unrelated defects, such as a unique typo, and exclude a transient timeout even if it carries the same pattern tag. The proposed regression cites the admitted evidence IDs, fixtures and scores; it is not run or applied.

### Reachability follow-up

Reuse `checkReachability` on the supplied ordered route and restriction lines. Repeated locations show duplication; a unique restriction still has to be available before the guarded action. Reject a move that places its only link after the action; verify a proposed earlier link against the same guarded action without changing the original route.

## Evidence map

The identifiers below refer to frozen packet `B-1c261d85b49ebf25` (R44, `research-skill-audit`). The checks use first-party synthetic data; no upstream material was inspected or copied. No production route, real catalog baseline, approval, release or activation was verified.

| Fragment / criterion hash prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| F-3941d2dda20e9951 / `d516b2af` | A late resource link moves ahead of the guarded action in the repaired fixture. | The report locates a repeated restriction and unique restrictions by line; the unrelated unlinked rule stays unreachable. |
| F-3941d2dda20e9951 / `2d96c13d` | A new copy is flagged, the accepted copy is debt, and the suspected unused helper is queued for review without deletion. | The new broken reference is a regression and the accepted duplicate remains debt. |
| F-3941d2dda20e9951 / `4e6474db` | Only the new unresolved reference is a regression; the accepted unresolved reference remains debt. | Exact baseline matching retains the old debt but flags a changed target. |
| F-3941d2dda20e9951 / `0e5bec55` | Extension wins over an overlapping alternative only after a different fixture also fails. | Two independent matching fixtures support one extension; the unrelated one-off is deferred. |
| F-8bbc6c82ba8ba437 / `6ad29222` | The no-write report pins a revision and compares an existing route with a new skill using two identified handoffs. | The two fixtures support one extension; the one-off is deferred. |
| F-8bbc6c82ba8ba437 / `6d876ac6` | Two redacted cases support extraction plus audit, rather than a new standalone skill. | The two fixtures support one composition; the unrelated defect is deferred. |
| F-8bbc6c82ba8ba437 / `852635e5` | A wrong handoff and missing verification go to different owners; a transient outage is no-change. | The two independent fixture failures support one extension, with the outage excluded from promotion. |
| F-8bbc6c82ba8ba437 / `9597e0e1` | Four intake notes produce one merged proposal with two source pointers, one explicit rejection and one deferral. | The merged sources trace to two independent failures supporting one extension; the one-off remains deferred. |
