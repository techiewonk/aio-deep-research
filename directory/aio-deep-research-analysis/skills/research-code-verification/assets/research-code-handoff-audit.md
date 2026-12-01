# Audit a research-code handoff

From the checkout root, run the shared offline acceptance fixture:

```sh
node --test test/research-code-verification/scripts/check-research-code-handoff-audit.test.mjs
```

The fixture uses fictional source records, data and response bodies. It does not invoke the example commands, open a connector, or change the handoff. A passing fixture does not establish that a native runtime, API, or repair passed acceptance.

## Record what the evidence supports

- **Numerical interchange:** Reuse the matrix round-trip and transpose checks in `test/research-code-verification/pinned-log-and-interchange-replay.test.mjs` for shape, axes, values and missing positions. A missing runtime is `untested`; a required but missing toolbox is `unsupported`. Neither result establishes native interchange or equivalence. A cross-interpreter solve stays open until both intended environments produce comparable pinned results.
- **First-run handoff and behavior inventory:** Pin each source set, then follow declared wiring from entry point to parser to output. In the fixture, `README.md:1` points to a missing script, while `run.mjs:1` and `inspect.mjs:1` identify the current candidates. Across `toy-1` and `toy-2`, the accepted field and output change from `count` to `quantity`. The test declaration is an expectation, not a run receipt. `archive` is documented but unreachable through the listed entry points; the undocumented flag's intent is unresolved. Smoke execution stays unverified.
- **Validator independence:** Trace both the reference data and transformation dependencies. A direct lookup and a wrapper agree on `4` because both depend on the same wrong producer table. The separate rule, sum the original observation rows, gives `5` and fails both checks. Agreement is not corroboration while the shared dependency is unresolved.
- **API contract:** A visit without a response-body assertion stays unverified. Against `inventory-v1`, HTTP 200 with a finite quantity in `boxes` fails the semantic assertion for `items`. The clean response is a positive control, not an endpoint receipt.
- **Implementation conformance:** Pin each stated requirement separately from each reviewed hunk or probe. Record an observed match as `enforced`, an observed mismatch as `contradicted`, confirmed implementation absence as `unimplemented`, and missing evidence that prevents a decision as `blocked`. A passing style rule cannot clear a contradictory default or a record wrongly excluded under the inclusion rule. An uncited promise establishes neither a requirement nor an implementation. An observed parser fallback or configuration hunk without a requirement is `undocumented`, not presumed harmful or necessary. See the [conformance replay](failure-diagnosis-and-numerical-controls.md#implementation-conformance-ledger).

## Hand off diagnosis without applying the repair

Record the controlled observation, the cause it rules out, the proposed correction, and the edit or evidence still blocked. A control only rules out a cause within its tested scope. Before diagnosing a failed assertion, check its setup, including fixture presence and expected locale. A setup failure leaves every dependent check `blocked-unobserved`, not failed. Keep that record; restore only setup in a separate replay and reopen all affected checks, not just the initially reported one.

Retain unsuccessful attempts in order. After two consecutive failures with the same evidence key, pause edits until a specified control distinguishes the possible causes. A different signature calls for review of the new evidence, not an automatic retry. The [diagnosis replay](failure-diagnosis-and-numerical-controls.md#failure-diagnosis-handoff) exercises these conditions without applying a proposed repair.

| Case | Observation and handoff |
|---|---|
| Import count | The count drops from two to one before the estimator runs. Review the import boundary; leave estimator execution unrun. |
| Conversion | The same two distinct rows yield `30` with the wrong divisor and `3` with the correct one. Duplicate rows and a required runtime change do not explain this fixture. Propose the divisor change without editing the producer. |
| Missing fixture or read-only schema | A missing prerequisite leaves the downstream assertion unrun. Separately, compare expected and supplied field names and record the proposed schema repair without changing the read-only input. |
| Connector revision | Retain the supplied older response shape separately from the unresolved change hypothesis. The unavailable current revision is untestable; no endpoint was contacted. |
| Stale cache | The same counter reports `1` on stale data and the expected `2` on fresh data. A counter change is not needed to explain this fixture. Refreshing the installed cache remains an owner action because write access is missing. |
