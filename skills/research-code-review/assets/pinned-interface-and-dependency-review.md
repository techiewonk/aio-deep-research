# Pinned review checks

Use these checks to supplement the exact-byte review receipt. Freeze the artifacts first; cite the revision and exact location of each compared declaration, example, observation, or consumer. The shared fixture below concerns a fictional classroom shelf inventory. Its records do not establish live CI, runtime coverage, or scientific results.

## Interface compatibility

Review the response shape and meaning separately. Under the policy here, removing a promised required field or changing the unit of a numerical field is breaking; adding an optional field is nonbreaking for readers that tolerate unknown keys. Do not clear consumers whose behavior is unknown. Compare invalid-input and legitimate-zero cases using the same consumer and pinned behavior records. A placeholder value that looks valid is a defect even when the shape still matches.

## Change handoff

Reuse `node --test test/research-code-review/scripts/check-performance-architecture-and-change-triage.test.mjs` for the stale required-check and not-ready rule. Extend the handoff by retaining the original thread head and anchor alongside the proposed head. Link a fresh disposition only when it names the same thread and cites the proposed head and new anchor. A follow-up disposition is not resolution and does not replace the original anchor or clear required checks.

## Documentation conformance

Compare internal heading references, options, and output keys against the pinned documentation and interface records. Label a missing heading separately from an interface mismatch and retain known-good references. Keep help and source claims separate from observed behavior. If an example is not run, say so; a static match does not show that it ran. When checking dry run, compare the guide's promise with directory entries before and after an isolated toy invocation. Inspect a declared configuration source separately; without it, scope the default conclusion to the no-override case. Do not run examples from the reviewed documentation.

## Dependency evidence

Reuse `node --test test/research-code-review/offline-review-evidence-and-retest-coverage.test.mjs` for pinning two source snapshots and invalidating a moved annotation until the helper's identity is matched. Compare only direct relationships as confirmed impact. Distinguish test edges from callers, and inferred data flow from direct invocation. Record removed test links without treating other links as removed. An unresolved callback stays unknown and untested even if a test directly links to the same estimator.

## Debt and script coverage

Rank a demonstrated clean-rebuild blocker above transition and cosmetic work. Record remediation effort and a specific closure check; a stale or dirty replay is not closure. Output parity justifies only a scoped keep/revert recommendation; an unsupported converter stays open. In a script batch, record each cited inspection independently. Roll up severity only from inspected scripts; keep not-run checks and uninspected paths visible without counting them as clean.

## Shared acceptance fixture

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
