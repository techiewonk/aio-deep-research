# Keep verification tied to what ran

A state test, a driven action, an inspected log, and a verified export answer different questions. Use the replay below to see how to keep those observations separate in a research handoff. It accepts fixed fictional cases only; it is not a general runner or a receipt validator for external data.

From the checkout root with Node.js 22 or newer:

```sh
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs broken-enter
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs screenshot-and-skip
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs coverage-matrix
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs recovery-builds
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs keyboard-and-dialog
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs missing-receipt
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs reading-map
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs run-log
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs stale-run-log
```

Exit zero means the requested case produced a report, not that coverage or readiness passed. Retain the checker digest with the report. A `buildSha256` identifies the exact synthetic candidate configuration, not a native binary. Journey reports also pin the candidate, declarations, and receipts together with `inputSha256`.

## Compare declarations with observed actions

Reconcile each declared journey by ID. Match each receipt to the exact candidate digest, environment, and check; credit an executed action only when both its expected and observed state are present. Recorded scope is not permission. Keep failures, permission blocks, unrun or unsupported steps, wrong builds, and wrong runtimes distinct. Record why a check was skipped or unsupported. Do not infer zero from a missing observation.

| Case | What to check |
|---|---|
| `broken-enter` | The direct helper adds one note. After reset, the driven Enter event leaves the count at zero instead of one. Keep the state pass and journey failure separate. |
| `screenshot-and-skip` | An image locator without an observed assertion and a `not-run` record without a reason both remain `unverified`, for different reasons. No screenshot was captured or inspected. |
| `coverage-matrix` | Reset passes at the observed zero; Enter fails; the native case is unsupported; the absent journey is not run. The older-build and wrong-runtime receipts are rejected separately and do not cover the current declarations. |
| `recovery-builds` | Enter on an empty note imports none; Enter after correction imports one on the first build. The second did not run recovery; the first pass does not carry forward. |
| `keyboard-and-dialog` | Synthetic `Tab → Enter` imports one note. The candidate digest is on both rows; `Open host file chooser` is separately unsupported and had no observed action. |
| `missing-receipt` | `import` passes; `confirm` has no current receipt and is not run. `complete` stays false. |

The [coverage and preflight replay](convergence-and-notebook-preflight-replay.md#keep-distinct-checks-distinct) includes a separate scope example: recovery passes in A and is permission-blocked in B; A's receipt cannot clear B. Its applicability summary distinguishes zero selected (`zero-applicable`), one pass plus one failure and one block (`not-cleared`), and the positive control (`clean-pass`). These are synthetic receipts, not evidence of real permissions.

The keyboard cases dispatch Node events, not native input. A native TUI journey, human/operator acceptance, host file chooser, approval gate, or recovery on another runtime still needs evidence from that exact candidate and environment. A fixture-level `complete: true` applies only to its listed synthetic declarations.

## Rebuild a reading path against current source

`reading-map` walks the fixed fixtures' simple static imports and wrapper calls. The old path is `run.mjs:2 → metric.mjs:1`. The current path is `run.mjs:2 → summary.mjs:2 → measure.mjs:1`. The terminal source bytes are identical after the move, but the source-set digest changes, so the old revision is stale. Keep `run.mjs:3 import(name)` unresolved; the checker does not execute the modules or infer a dynamic target. The grammar is intentionally limited to this fixture, not a general JavaScript call graph.

## Distinguish log review from export and runtime readiness

`run-log` matches the fictional log's bytes, identifies warning `GRAPH_PENDING` at line 2 and continuation `export-graph` at line 4, and reports `graph.sha256: null`. The graph was not verified. `stale-run-log` supplies altered log bytes and a present but empty graph. Neither matches its expected digest, and the untrusted warning and continuation are not reported. An absent graph and an empty graph are not the same case.

`Stata` is an executable label in the fixture. Native execution is `not-run`, and there is no exit status. A matching log only establishes identity for this fictional input, not Stata setup, graph generation, or readiness. Those checks remain open until the intended runtime runs and the required artifact is inspected at the same revision.

For the separate [handoff log replay](pinned-log-and-interchange-replay.md#identify-the-log-before-locating-or-previewing-evidence), select the run ID and verify the original log before searching or resuming. The fixed UTF-8/LF example includes a decoy warning in desk A; desk B's warning is on line 2 at byte 18. Return at most one adjacent line on either side and a next-line cursor at byte 41, bound to the same run and digest. Resuming finds the continuation on line 4. Changed bytes, a wrong pin, or a cursor that is not at a valid line start do not produce a match. Offsets refer to the original bytes, not a preview.

Keep the original log separate from a sharing preview. In the fixture, the preview masks the known dummy marker as `[REDACTED]` and shows control characters as code-point tokens while preserving ordinary line breaks. It does not read or write the clipboard. Review the preview for other sensitive content before sharing: this rule recognizes only the dummy marker and is neither a general secret detector nor a terminal sanitizer.
