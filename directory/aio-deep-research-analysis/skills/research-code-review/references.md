# research-code-review references

Worked examples and method guides for the research-code-review skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="change-summary-evidence-scope"></a>

## Change summary evidence scope

First-party synthetic example for `research-code-review`. The diff is inert text: inspect it without applying the patch or running the code. The receipt records the static read separately from a manual receipt import that was not run. Neither the receipt nor its checker validates runtime behavior.

The evidence consists of two sources: the single-file diff and the review receipt. The original draft and consolidated summary are two separate snapshots, not additional evidence. Each pin below is the SHA-256 of its UTF-8 block contents with LF line endings, including the final LF and excluding the fences.

| Block | Bytes | SHA-256 |
| --- | ---: | --- |
| Diff | 179 | `a972870d79bd437eecfcaa3aa9b75439f947519e0d3797c0ebffac0f6e009c04` |
| Receipt | 744 | `2bc28b8e86628a5f672289a30bfaffab706a27921611f3212049a51d141eb500` |
| Original draft | 148 | `62ce98211d4db43073ecf242fd56b86f220f92be4575e739c5736a0e324d671b` |
| Consolidated summary | 104 | `d3cb3135a819700a47bd0991e19aeef83d1cc46a3b4a99ea201cd4844e6e104b` |

### Diff

```diff
--- a/src/receipt.mjs
+++ b/src/receipt.mjs
@@ -1,3 +1,3 @@
 export function parseReceipt(text) {
-  return JSON.parse(text.trim());
+  return JSON.parse(text.trim() || "{}");
 }
```

### Receipt

```json
{
  "schemaVersion": 1,
  "kind": "code-review-receipt",
  "scope": {
    "id": "synthetic-receipt-parser",
    "kind": "diff",
    "sha256": "a972870d79bd437eecfcaa3aa9b75439f947519e0d3797c0ebffac0f6e009c04"
  },
  "checks": [
    {
      "id": "static-diff-read",
      "required": true,
      "status": "passed",
      "scopeSha256": "a972870d79bd437eecfcaa3aa9b75439f947519e0d3797c0ebffac0f6e009c04",
      "reason": "Inspected the changed return line as text."
    },
    {
      "id": "manual-receipt-import",
      "required": true,
      "status": "not-run",
      "scopeSha256": "a972870d79bd437eecfcaa3aa9b75439f947519e0d3797c0ebffac0f6e009c04",
      "reason": "No manual receipt import was attempted."
    }
  ],
  "findings": []
}
```

### Original draft

```text
Summary: Receipt parsing falls back to an empty object for blank input.
Summary: Updated the receipt documentation.
Manual receipt import: not run.
```

### Consolidated summary

```text
Summary: Receipt parsing falls back to an empty object for blank input.
Manual receipt import: not run.
```

The hunk shows one change to the parser: after trimming, blank input takes the `"{}"` fallback. No documentation change is evidenced by these sources, so omit that claim rather than asserting that no documentation changed elsewhere. Preserve the manual check's `not-run` status. Running `node scripts/check-review-receipt.mjs DIFF RECEIPT` from the skill directory on the extracted blocks reports `not-ready` with `required-check-unfinished`; it does not perform the manual check.

<a id="native-observed-filter-retest"></a>

## Study results: label and keyboard filter retest

Run this opt-in acceptance test from the source checkout. Select a trusted, preinstalled headless Chromium executable and an existing local directory reserved for disposable scratch. Use neither a personal profile nor the path to a personal browser session.

```powershell
$env:AIO_TRUSTED_CHROMIUM = 'C:\absolute\path\to\chrome-headless-shell.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\absolute\path\to\disposable-scratch'
node --test test/research-code-review/native-observed-filter-retest.test.mjs
```

If either opt-in is unset, the test skips and there is no browser evidence. The test uses a fresh profile, a private DevTools pipe, and offline navigation to two fixed script-free data pages. Chromium and the checkout's `check-review-receipt.mjs` run with bounded waits and output. The profile and generated receipts are confined to the new scratch directory.

| Frozen criterion | Expected evidence |
| --- | --- |
| `711143dd9f9e` | The baseline checkbox has no visible label or Chromium accessibility name. The revised checkbox has the rendered label and name “Complete visits only.” The receipt accepts only the label correction. Modal entry, exit and focus return are not run; the modal finding remains open, and a receipt that attempts to close it with a `not-run` check is rejected. |
| `b6d9fe92dc6f` | A keyboard trace reaches the plot and ArrowRight changes the plotted count from 1 of 4 to 3 of 4. Both Tab and Shift+Tab bypass the two rendered, enabled filter checkboxes. The receipt keeps filter reachability open. The bundle budget is **unknown**: no application bundle or budget measurement is in scope. |

The expected overall receipt status is `not-ready`. The two fixture SHA-256 digests below bind any browser observations to those specific generated pages:

- Missing label: `f27c999311ce3542fa7335e30e4d3f721675a25b023e7b99f08bc6e638dc4051`
- Restored label: `12151e4ee838ab3486596f89f18c90850be930129dc2883775b248b6cc69fee7`

These are expected assertions, not run results. The accessibility name comes from Chromium's tree, not from an assistive technology session. Manual keyboard, assistive technology, users, other browsers and real application paths are not tested. The receipt checker checks scope and recorded status; it does not itself observe browser behavior or approve a release.

<a id="offline-link-debt-and-change-review"></a>

## Offline review checks for links, debt, and change impact

Use this R29 supplement with the parent skill's exact-scope review. The examples use a fictional library cart summary and supplied records. They check review logic, not a real package layout, live host, checkout state, owner decision, runtime check, or scientific result.

### Resolve local documentation destinations

Give `auditLocalLinks` an exact package-relative source path, its text, an exact-case file inventory, and optional title-to-path declarations. The bounded syntax is one inline Markdown link or one `[[Title]]` reference on its own line. Inline relative destinations resolve from the source directory. An exact spelling passes; a case-fold-only match reports `wrong-case` and suggests the exact relative spelling. Paths absent from the inventory are `missing`; destinations outside the package are flagged. The report includes a one-based source line. Multiple existing paths with the same declared title are ambiguous: offer every exact relative reference and let the author choose. A declared but removed file supplies no replacement. Other Markdown constructs, encoded paths, fragment checks, and remote destinations are outside this replay. The helper neither opens destinations nor changes source text.

### Carry a reproducibility debt register across revisions

Provide two comparable snapshots with distinct revision identifiers. Assign one stable ID per underlying cause and retain each symptom ID and locator as well as each affected consumer and its locator. Keep the prior record for persistent debt. Report newly observed debt separately, and leave an item absent from the new snapshot open unless one current, passing, located record matches its declared retirement assertion. Absence from an inventory on its own proves nothing.

Rank remaining debt by effect on reproducibility (blocker, risk, then cosmetic), then by the number of **distinct** located consumers. Record the impact rationale and locator. Do not increase priority for duplicate reports of the same underlying issue. Keep an effort estimate with its basis or `null` for unknown; an estimate is not measurement. In the example an unpinned shuffle and divergent denominators outrank formatting. A shared cache is one liability with three linked symptoms, not three liabilities.

### Compare mock declarations and changed surfaces

- `lintMockManifests` compares both declarations with an explicit read-only requirement and named field types. Report the host ID, field, expected value and supplied value. An absent capability or incompatible declared type says nothing about a running host.
- For a renamed interface or alias, record before and after sites, the located consumer, an alternative that omits the change or reuses an existing path, and a rollback trigger and restoration plan. A current assertion on the new spelling cannot substitute for exercising the old one. Require a current value assertion for a public field claimed unchanged. Reuse the existing scoped consumer coverage check with assertion-specific fixture records; do not infer coverage from a general pass.
- Compare proposed work to the charter at the **base** revision. A reporting feature added to a parser-only change cannot authorize itself by editing the exception list. Flag the need for a separate decision tied to the exact proposal and base, and validate that decision independently even if a separate record is present. No authorization follows from the replay.

### Retain work and keep uncovered criteria open

For supplied checkout snapshots, retain each row marked dirty or unmerged and say why. The helper does not inspect or modify a repository. Reuse the change-packet replay to record only closures backed by current, matching evidence and show that an unrun manual check remains unrun. Reuse the invariant replay for the skipped sole exclusion assertion and the absent return-type assertion; other successful checks do not cover either.

From the checkout root, run the shared acceptance fixture and the existing invariant fixture:

```sh
node --test test/research-code-review/offline-link-debt-and-change-review.test.mjs test/research-code-review/scripts/check-revision-pinned-change-impact-and-coverage.test.mjs
```

<a id="offline-review-evidence-and-retest-coverage"></a>

## Offline review evidence for a change

Use this companion to `research-code-review` for a container config pair, a defensive review handoff, a source-map comparison, or a small interface change. The existing review receipt gates readiness on exact-scope checks and findings. The records below extend what goes into those checks; they do not replace the gate or grant approval. Keep raw reports, source values, scope pins and exact provenance in private audit. Give the handoff only the necessary safe IDs, reviewed paths, statuses, reasons and locators.

### Container reproducibility receipt

Pin the exact Dockerfile, Compose file and declared variable bindings. In an offline review, flag unpinned external `FROM` references (including version tags) and missing or empty `${VAR:?message}` substitutions. For `${VAR?message}`, empty is permitted but unset is not. Do not resolve against the reviewer's ambient environment. If stages, escapes, interpolation or layering exceed the supported reading, mark that check unresolved and request the authoritative config resolution. Record config rendering and build separately as `not-run` unless separately observed on the pinned inputs. Offline lint on its own never validates either.

### Defensive coverage and retest

Scope the review before inspection; record one row per planned component (`reviewed`, `blocked`, `not-run`, or `excluded` with a reason). Keep blocked and explicitly excluded distinct. Map every unfinished required component to an unfinished check in the existing receipt. Use a generic finding ID, severity, safe location and applicable control reference; never embed the triggering source value or raw scanner message. For an administrative report, an example local control is `OFFICE-REDACTION-01`: exported rows must omit the `internalNote` field. Retest field **presence**, not the value, on the exact revised artifact. Keep the observed retest distinct from the original failed check and from other components that remain unreviewed. An open advisory remains visible regardless of readiness.

When reviewing a missing setting, record the effective default with the setting absent in the production-like fixture, then the effective result of the isolated test override. Identify which selected profile supplied the value and mark other profiles `not-run`. A test override does not establish deployed behavior.

### Revision-pinned source dependency map

Record the exact source pins and dates for both snapshots. Name each node by source path and symbol or role. For direct links, give a source anchor at the call or import site; list inferred links separately with the reason. Record a dispatch site with no resolved target as `unknown` / `not-run`, without inventing a destination. Compare like-for-like links. Preserve unchanged links with anchors for both revisions, record a moved call as removal plus addition, and mark its old annotations stale until re-anchored. A static link is not proof of runtime execution or test coverage.

### Saved defensive report intake

Read supplied reports only. Pin each report's exact bytes and the supplied manifest (source ID, tool, source revision, rules or query-pack revision, scope and declared run status). Audit the manifest/report pairing before using it; a digest identifies bytes, not the authority or accuracy of their contents. For SARIF, retain report ID and `runs[i].results[j]`; for Semgrep JSON retain the report ID and `results[j]` (zero-based). Treat malformed or unavailable reports and interrupted runs as separate coverage gaps. Keep skipped files explicit. Do not equate an interrupted empty report with a complete saved report containing zero results. If completion is not substantiated, leave it open. Do not start scanners or claim a clean full scan.

Normalize a relative path lexically against the declared checkout scope without opening the path. Reject traversal, absolute paths and ambiguous encodings; keep absent or unknown locations separate. Merge only when revision, an agreed rule identity, canonical path and source span agree. Do not guess equivalence from similar messages or matching paths. Keep every original locator and separate run identity even after merging; unknown locations never merge. Keep scope-wide coverage incomplete if any required report or file remains unaccounted for.

### Interface source review

Record specific control IDs and the review method. Check static name sources and keyboard reachability separately from visual rendering. A visible caption does not establish an accessible name without association; a click-only, unfocusable filter is a keyboard finding even if pointer use works. A source-level label correction can close the corresponding static finding once the revised association is checked. Keep modal focus entry, exit and return open without observed keyboard interaction. Record assistive-technology checks separately as `not-run` when unavailable; do not infer actual announcements from static inspection.

### Checkout replay

From the repository root: `node --test test/research-code-review/offline-review-evidence-and-retest-coverage.test.mjs`.

The fictional office fixtures replay bounded text and metadata checks only. They are not a general Docker, source-graph, SARIF, Semgrep or accessibility validator. They do not run a build, scanner, app, browser or assistive technology, and prove nothing about real operations or readiness.

<a id="performance-architecture-and-change-triage"></a>

## Evidence triage for a local change review

Use this R29 supplement when reviewing a pinned change also requires checking a performance claim, an architectural boundary or a readiness handoff. Start with the parent skill's exact-byte review receipt for ordinary checks and finding closure; this supplement does not replace it. Keep attribution and source revisions in the private audit.

### Performance: separate inspection from measurement

Inventory the paths and languages in scope. For each inspected routine, anchor the static observation, explain which input sizes drive the work, and distinguish traced, uncalled and unknown reachability. A nested scan can be a candidate even when the workload never calls it. Name uninspected paths and unavailable profiler results separately. Only rank an observed hotspot within its pinned workload, environment, input, code revision and trace; do not rank a static candidate against it as a measured result. A benchmark that did not trace the candidate cannot promote it.

### Architecture: compare wiring to accepted rules

Record the observed direction and exact source site of each import or call. Mark an edge prohibited only when it matches an approved rule at a pinned locator; a roadmap is not an approved rule. Mark a directly observed but undocumented edge `observed-only`. Leave unresolved dynamic destinations `unknown`. Separately anchor what each module means by a shared term: conflicting definitions do not identify the responsible owner of a third usage. Do not treat a tour as an audit verdict.

### Change packet: show what can and cannot close

- Draft locally against the supplied template and pinned diff. Group hunks by behavior, schema, presentation and formatting. Give each group its rationale, risk, evidence and unchecked scope; link a finding only to the group it applies to. Record build and golden fixtures as scoped observations, not substitutes for an untested error path.
- Preserve criterion IDs. Resolve only the criterion with a passing, matching current receipt. Compare the same check and workload on baseline and candidate to flag a regression; do not merge to make the comparison. Record whether the checkout is dirty and retain it. Possible dispositions are retain for follow-up, request a separate integration decision, or defer; none changes repository state.
- Compare required checks with the explicit current-head requirement record. A prior pass, an unrelated local pass or an ambiguous issue reference cannot establish readiness or issue closure. Require a current anchored observation to resolve a moved thread. If configuration or closure intent is unclear, leave it unresolved.
- Keep unchecked template attestations unchecked. For migrations, identify the last known usable snapshot separately from rollback verification. Provide an exact manual comparison and expected result, label it unrun until observed, and do not claim rollback, posting, reviewer assignment, cleanup or any other action from a draft.

### Shared replay: fictional school supply summaries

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

<a id="pinned-interface-and-dependency-review"></a>

## Pinned review checks

Use these checks to supplement the exact-byte review receipt. Freeze the artifacts first; cite the revision and exact location of each compared declaration, example, observation, or consumer. The shared fixture below concerns a fictional classroom shelf inventory. Its records do not establish live CI, runtime coverage, or scientific results.

### Interface compatibility

Review the response shape and meaning separately. Under the policy here, removing a promised required field or changing the unit of a numerical field is breaking; adding an optional field is nonbreaking for readers that tolerate unknown keys. Do not clear consumers whose behavior is unknown. Compare invalid-input and legitimate-zero cases using the same consumer and pinned behavior records. A placeholder value that looks valid is a defect even when the shape still matches.

### Change handoff

Reuse `node --test test/research-code-review/scripts/check-performance-architecture-and-change-triage.test.mjs` for the stale required-check and not-ready rule. Extend the handoff by retaining the original thread head and anchor alongside the proposed head. Link a fresh disposition only when it names the same thread and cites the proposed head and new anchor. A follow-up disposition is not resolution and does not replace the original anchor or clear required checks.

### Documentation conformance

Compare internal heading references, options, and output keys against the pinned documentation and interface records. Label a missing heading separately from an interface mismatch and retain known-good references. Keep help and source claims separate from observed behavior. If an example is not run, say so; a static match does not show that it ran. When checking dry run, compare the guide's promise with directory entries before and after an isolated toy invocation. Inspect a declared configuration source separately; without it, scope the default conclusion to the no-override case. Do not run examples from the reviewed documentation.

### Dependency evidence

Reuse `node --test test/research-code-review/offline-review-evidence-and-retest-coverage.test.mjs` for pinning two source snapshots and invalidating a moved annotation until the helper's identity is matched. Compare only direct relationships as confirmed impact. Distinguish test edges from callers, and inferred data flow from direct invocation. Record removed test links without treating other links as removed. An unresolved callback stays unknown and untested even if a test directly links to the same estimator.

### Debt and script coverage

Rank a demonstrated clean-rebuild blocker above transition and cosmetic work. Record remediation effort and a specific closure check; a stale or dirty replay is not closure. Output parity justifies only a scoped keep/revert recommendation; an unsupported converter stays open. In a script batch, record each cited inspection independently. Roll up severity only from inspected scripts; keep not-run checks and uninspected paths visible without counting them as clean.

### Shared acceptance fixture

All records are fictional. The test compares the bounded JSON records below, and directly observes only the separately authored local toy command in a temporary directory. It neither executes documentation examples or reviewed scripts nor performs an actual dependency installation. Run from the checkout root: `node --test test/research-code-review/pinned-interface-and-dependency-review.test.mjs`.

```json
{
  "contracts": [
    {"revision":"shelf-A","openapi":"3.0.3","paths":{"/inventory":{"get":{"responses":{"200":{"description":"Inventory","content":{"application/json":{"schema":{"type":"object","required":["shelf","duration"],"properties":{"shelf":{"type":"string"},"duration":{"type":"integer","x-unit":"seconds"}}}}}}}}}}},
    {"revision":"shelf-B","openapi":"3.0.3","paths":{"/inventory":{"get":{"responses":{"200":{"description":"Inventory","content":{"application/json":{"schema":{"type":"object","required":["duration"],"properties":{"duration":{"type":"integer","x-unit":"milliseconds"},"label":{"type":"string"}}}}}}}}}}}
  ],
  "clients":[{"location":"shelf-A#inventory.ipynb:cell-4","field":"duration","expects":"seconds"},{"location":"archive-reader","inspection":"unknown"}],
  "rates":[
    {"id":"absent-total","before":"shelf-A#rate.R:8","after":"shelf-B#rate.R:8","numerator":3,"beforeValue":null,"afterValue":0},
    {"id":"valid-zero","before":"shelf-A#rate.R:9","after":"shelf-B#rate.R:9","numerator":0,"denominator":5,"beforeValue":0,"afterValue":0}
  ],
  "rateReader":"shelf-B#inventory.ipynb:cell-6",
  "docs": {
    "revision":"shelf-B",
    "guide":["# Shelf summary","## Reading counts","See [setup](#setup).","See [reading](#reading-counts).","Use `--wide` to format the report.","Output example: {\"count\":3}","Default format: wide.","Dry run creates no files."],
    "options":["--dry-run","--format"],"optionSource":"cli.mjs:3","keys":["entries"],"keySource":"cli.mjs:8",
    "helpDefault":"compact","helpSource":"help.txt:4","sourceDefault":"compact","defaultSource":"cli.mjs:5",
    "configuration":{"path":"shelf.conf","status":"not-inspected"},"otherCommand":{"id":"summary --version","status":"not-run"}
  },
  "dependencies": {
    "base":"shelf-A","head":"shelf-B",
    "before":[{"from":"summary","to":"estimate","kind":"call","site":"summary.R:8"},{"from":"summary-test","to":"estimate","kind":"test","site":"summary-test.R:5"},{"from":"old-test","to":"estimate","kind":"test","site":"old-test.R:5"}],
    "after":[{"from":"summary","to":"estimate","kind":"call","site":"summary.R:8"},{"from":"summary-test","to":"estimate","kind":"test","site":"summary-test.R:5"},{"from":"notebook","to":"estimate","kind":"call","site":"inventory.ipynb:cell-2"},{"from":"callback","to":"estimate","kind":"inferred-data-flow","site":"summary.R:12"},{"from":"dynamic-entry","kind":"unresolved","site":"summary.R:13"}]
  },
  "debt": {
    "head":"shelf-B","lock":{"pin":"shelf-B#shelf.lock","required":"2","locked":"1"},
    "converter":{"pin":"shelf-B#convert.R:2","supported":false,"before":[0,3],"after":[0,3]}
  },
  "scripts":[
    {"path":"estimate.R","revision":"shelf-B","source":["estimate <- function(entries) {","  # Frozen fictional toy","  return(shelfTotals)","}"],"runtime":"not-run"},
    {"path":"format.R","revision":"shelf-B","source":["format <- function(label) {","  return(label)","}"],"runtime":"not-run"},
    {"path":"helper.R","inspection":"uninspected","runtime":"not-run"}
  ]
}
```

<a id="refinement-boundaries-and-interface-promises"></a>

## Refinement, boundaries, and interface review

Use this companion when passing research code is being simplified, a dependency or ownership boundary changes, or a public interface changes. Start with the parent skill's exact-scope findings and closure checks and `research-code-testing`'s frozen fixture contract. Keep the original assertions as the behavior-preserving baseline; a revised assertion does not supersede it by itself. Apply the following lenses only where the change calls for them.

### Rank behavior-preserving refinements

1. State the goal. For each new adapter, wrapper or dependency, ask in order whether it can be omitted, replaced by a canonical project helper, or replaced by a standard-library/platform equivalent. Explain the added surface and the simpler option. Check equivalence rather than assuming it: shared parsing can coexist with a caller-specific validation rule; removing a retry layer must not remove a required attempt cap.
2. Inventory the canonical owner and every traced old importer and indirect consumer, including consumers of a hidden default. Compare both pinned interfaces and record what the search did not cover. An unrelated adapter with no consumer in the inspected scope is a provisional omission, not proof of universal non-use. Keep retirement open until the reference artifact replay and unchanged behavior checks for known consumers pass; a lingering old importer must be handled, not silently dropped.
3. For passing code, rank demonstrated correctness or duplicate rule ownership ahead of optional error polish. Explain concrete tradeoffs across duplication, complexity, architectural fit and error handling. E.g., unify competing eligibility thresholds under the approved inclusive rule and replay the exact threshold sample; defer cosmetic wrapping. Count repeated scans from code separately from runtime, which remains unmeasured without a benchmark.
4. Replay the original numeric precision, rejected input (malformed and domain-specific), limits and seeded artifact values/schema that are material to the proposed simplification. Record each old invariant as preserved, failed, or not run. A weaker test, changed scope, or missing consumer check keeps acceptance open. Handle intentional behavior changes separately with explicit rationale and a reviewed contract change.

### Tie boundaries to current decisions

Record each changed import as importer → imported module, exact location, and the current accepted decision's ID, location and rule text. For a repository dependency check, evaluate allowed and prohibited directions explicitly; an allowed-edge control should pass without masking prohibited edges. In a read-only ingestion layer, an import into a writer can violate an accepted rule even when no write has been observed. For ownership changes, cite all competing owners and the approved single-owner rule; rank demonstrated inconsistent results ahead of unverified risks. Dynamic, ambiguous or undocumented edges remain unknown, not conformant. Static checks do not establish runtime completeness.

### Compare pinned interface promises

Compare the before and after contracts at exact revisions and field locations. Look beyond shape: required properties, units, defaults and meanings all matter. Removing a promised field or changing seconds to milliseconds at the same numeric key is breaking. Identify consumers that rely on each changed promise, e.g. a notebook whose old calculation assumes seconds. Include a migration fixture showing that the updated calculation recovers the old meaning. Keep unknown clients visible even when every known fixture passes; a synthetic witness is not evidence of an actual migration.

### Checkout replay

From the checkout root run `node --test test/research-code-review/scripts/check-refinement-boundaries-and-interface-promises.test.mjs`. This is one fictional classroom-supply scenario. It tests the review logic against explicit model inputs, not a repository-wide import scanner, OpenAPI linter, real client inventory, benchmark, or release gate. Use actual observations at the exact artifact revision when applying these lenses. Upstream references remain in the private frozen audit, not in the checkout example.

<a id="revision-pinned-change-impact-and-coverage"></a>

## Revision-bound change review

Use the skill's exact-byte review receipt and `research-code-testing` fixture contract for observed checks. This extension answers four questions that a passing check alone does not answer: which consumers were reached, what the static inventory could not resolve, whether a binding rule lost its test, and whether a stacked slice was compared to the intended predecessor. Keep source attribution in the private audit. The checkout fixture uses fictional classroom summaries only.

### Inventory and changed interfaces

- Pin the inventory to a revision and record the path, language and exact location for each item. Distinguish a manifest-declared entry from one inferred from a code guard or invocation. Do not use an inferred entry as proof that anyone runs it.
- Write directed `consumer -> dependency` edges with an evidence location and resolution kind: verified internal, verified external reference (not a claim about the installed package), or unresolved. Report cycles on verified internal edges only. Keep computed and dynamic references in an unresolved list with their origin; no edge to a guessed target.
- Compare base and head. For each changed interface, record both identities and the precision of the comparison. A resolved symbol rename can be paired by evidence; a file-only change with no symbols is not proof of zero callers. Mark its possible consumers unknown and require manual disposition.
- Walk verified reverse edges to find direct and transitive consumers, including unchanged commands, notebooks, data exports and published outputs; list plausible-but-uninspected consumers separately. Keep paths, compatibility expectations and review depth (for example, a shared weighting change calls for independent checks on both affected tables). Keep a pinned reason when ruling a candidate out; an inaccessible notebook is not ruled out. For a public helper with an external caller but no internal callers, retain compatibility until migration is verified; removal is a separate decision.

### Coverage and invariant decisions

- Use the same pinned input and assertion on the intended base and head. Record assertion failure on base, pass on head and the separate final suite outcome, with command and evidence references. An execution error is not proof the assertion caught the defect.
- Join observations to each specific consumer and revision, not just the diff. Give each consumer its own disposition (verified, unrun, inaccessible, hypothesis, or excluded with pinned evidence). Record incompatible rollback inputs separately from forward coverage. A passing direct caller, candidate package check or green suite does not close a required downstream check that it never exercised. Carry blockers into the delivery summary.
- Compare still-binding protocol rules and return contracts to actual assertions, including skipped and weakened checks. Block if the only exclusion assertion is skipped or if a changed return type has no active type assertion. A value-only assertion or unrelated passing suite is not a replacement.

### Stacked changes

For slice B after A, pin A's accepted head as the intended base of B and pin B's head. Compare the exact snapshots against the declared scope of B. Reject a receipt against the original base, even if B is present: enumerate any A changes it replays. Reissue against A before closing B; do not borrow A's checks as B evidence.

From the repository root in a checkout, run `node --test test/research-code-review/scripts/check-revision-pinned-change-impact-and-coverage.test.mjs`. The replay uses in-memory snapshots and assertable calculations; it does not run a native CLI, notebook, export compatibility check, figure, package pipeline, or external action. Its green result applies only to the fixture.

<a id="scoped-script-transform-and-ci-review"></a>

## Scoped script and CI review

Use this report-only profile on explicitly declared files. Record each script separately with revision, source digest, finding locations and the checks you did not run. A clean static check does not clear an unrun seed check. List helpers outside the declared scope as uninspected without counting them toward coverage or severity. For R scripts, compare return columns on empty and populated groups, and check a legitimate zero against a zero returned by an error handler. When a factor contains numeric labels, check whether a cast actually returns the labels or the internal level codes.

For the CI check, compare the triggering event with each job's explicit permissions. Cite the event, job and permission lines when a job on an untrusted event requests write access. Don't report a read-only job as having write access, and don't run either job. The companion checker understands only the YAML layout below: one `pull_request` event and inert job declarations with explicit `contents: read` or `contents: write`. Other forms are unassessed, not clean; this is not a general YAML or CI policy parser.

From the checkout root, run `node --test test/research-code-review/scripts/check-scoped-script-transform-and-ci-review.test.mjs`. This replay uses fictional shelf inventory. It reuses the owner's bounded single-return script inspection and adds a factor-recode check. It calls an in-process model of one exact R transform shape, not an R runtime; the CI review reads text only. No script is edited, and the receipt does not establish native behavior, workflow execution, or readiness for release.

```json
{
  "revision": "shelf-draft-1",
  "scripts": {
    "declared": [
      { "path": "recode.R", "source": "recode <- function(labels) {\n  return(as.numeric(factor(labels)))\n}\n" },
      { "path": "format.R", "source": "format <- function(counts) {\n  return(counts)\n}\n" }
    ],
    "excluded": ["helper.R"]
  },
  "transform": {
    "path": "summarize.R",
    "source": "summarize <- function(values) {\n  tryCatch(\n    data.frame(n = length(values), total = sum(values)),\n    error = function(e) data.frame(n = length(values), total = 0)\n  )\n}\n",
    "columns": ["n", "total"],
    "groups": { "empty": [], "stocked": [2, 3], "legitimate-zero": [0], "bad-label": ["unknown"] }
  },
  "workflow": {
    "path": "shelf-review.yml",
    "source": "name: Shelf review\non:\n  pull_request:\njobs:\n  publish-results:\n    name: Publish shelf results\n    runs-on: ubuntu-latest\n    permissions:\n      contents: write\n    steps: []\n  verify-results:\n    name: Verify shelf results\n    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n    steps: []\n"
  }
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Refinement, boundaries, and interface review](#refinement-boundaries-and-interface-promises)
- [Revision-bound change review](#revision-pinned-change-impact-and-coverage)
- [Offline review evidence for a change](#offline-review-evidence-and-retest-coverage)
- [Evidence triage for a local change review](#performance-architecture-and-change-triage)
- [Offline review checks for links, debt, and change impact](#offline-link-debt-and-change-review)
- [Pinned review checks](#pinned-interface-and-dependency-review)
- [Scoped script and CI review](#scoped-script-transform-and-ci-review)
- [Study results: label and keyboard filter retest](#native-observed-filter-retest)
