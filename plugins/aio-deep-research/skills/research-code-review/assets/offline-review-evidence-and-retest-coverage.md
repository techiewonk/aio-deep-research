# Offline review evidence for a change

Use this companion to `research-code-review` for a container config pair, a defensive review handoff, a source-map comparison, or a small interface change. The existing review receipt gates readiness on exact-scope checks and findings. The records below extend what goes into those checks; they do not replace the gate or grant approval. Keep raw reports, source values, scope pins and exact provenance in private audit. Give the handoff only the necessary safe IDs, reviewed paths, statuses, reasons and locators.

## Container reproducibility receipt

Pin the exact Dockerfile, Compose file and declared variable bindings. In an offline review, flag unpinned external `FROM` references (including version tags) and missing or empty `${VAR:?message}` substitutions. For `${VAR?message}`, empty is permitted but unset is not. Do not resolve against the reviewer's ambient environment. If stages, escapes, interpolation or layering exceed the supported reading, mark that check unresolved and request the authoritative config resolution. Record config rendering and build separately as `not-run` unless separately observed on the pinned inputs. Offline lint on its own never validates either.

## Defensive coverage and retest

Scope the review before inspection; record one row per planned component (`reviewed`, `blocked`, `not-run`, or `excluded` with a reason). Keep blocked and explicitly excluded distinct. Map every unfinished required component to an unfinished check in the existing receipt. Use a generic finding ID, severity, safe location and applicable control reference; never embed the triggering source value or raw scanner message. For an administrative report, an example local control is `OFFICE-REDACTION-01`: exported rows must omit the `internalNote` field. Retest field **presence**, not the value, on the exact revised artifact. Keep the observed retest distinct from the original failed check and from other components that remain unreviewed. An open advisory remains visible regardless of readiness.

When reviewing a missing setting, record the effective default with the setting absent in the production-like fixture, then the effective result of the isolated test override. Identify which selected profile supplied the value and mark other profiles `not-run`. A test override does not establish deployed behavior.

## Revision-pinned source dependency map

Record the exact source pins and dates for both snapshots. Name each node by source path and symbol or role. For direct links, give a source anchor at the call or import site; list inferred links separately with the reason. Record a dispatch site with no resolved target as `unknown` / `not-run`, without inventing a destination. Compare like-for-like links. Preserve unchanged links with anchors for both revisions, record a moved call as removal plus addition, and mark its old annotations stale until re-anchored. A static link is not proof of runtime execution or test coverage.

## Saved defensive report intake

Read supplied reports only. Pin each report's exact bytes and the supplied manifest (source ID, tool, source revision, rules or query-pack revision, scope and declared run status). Audit the manifest/report pairing before using it; a digest identifies bytes, not the authority or accuracy of their contents. For SARIF, retain report ID and `runs[i].results[j]`; for Semgrep JSON retain the report ID and `results[j]` (zero-based). Treat malformed or unavailable reports and interrupted runs as separate coverage gaps. Keep skipped files explicit. Do not equate an interrupted empty report with a complete saved report containing zero results. If completion is not substantiated, leave it open. Do not start scanners or claim a clean full scan.

Normalize a relative path lexically against the declared checkout scope without opening the path. Reject traversal, absolute paths and ambiguous encodings; keep absent or unknown locations separate. Merge only when revision, an agreed rule identity, canonical path and source span agree. Do not guess equivalence from similar messages or matching paths. Keep every original locator and separate run identity even after merging; unknown locations never merge. Keep scope-wide coverage incomplete if any required report or file remains unaccounted for.

## Interface source review

Record specific control IDs and the review method. Check static name sources and keyboard reachability separately from visual rendering. A visible caption does not establish an accessible name without association; a click-only, unfocusable filter is a keyboard finding even if pointer use works. A source-level label correction can close the corresponding static finding once the revised association is checked. Keep modal focus entry, exit and return open without observed keyboard interaction. Record assistive-technology checks separately as `not-run` when unavailable; do not infer actual announcements from static inspection.

## Checkout replay

From the repository root: `node --test test/research-code-review/offline-review-evidence-and-retest-coverage.test.mjs`.

The fictional office fixtures replay bounded text and metadata checks only. They are not a general Docker, source-graph, SARIF, Semgrep or accessibility validator. They do not run a build, scanner, app, browser or assistive technology, and prove nothing about real operations or readiness.
