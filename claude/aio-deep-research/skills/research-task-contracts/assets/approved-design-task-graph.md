# Approved design to delivery graph

Use this handoff to turn structured, approved design declarations into input for the [delivery graph checker](../scripts/check-delivery-graph.mjs). It checks coverage and dependencies; it does not run the units, perform their acceptance checks, or grant approval.

## Inputs

Keep the exact approved UTF-8 JSON bytes and obtain their lowercase SHA-256 from a trusted approval record independently of the handoff. Do not calculate the expected digest from the input you are trying to verify. Even whitespace changes to the design require a new trusted pin. The checker compares bytes against the pin; it does not authenticate the approver or verify their authority.

Pass that digest as the sole argument to [`check-approved-design-task-graph.mjs`](../scripts/check-approved-design-task-graph.mjs). On stdin, pass a UTF-8 JSON object with exactly two fields:

- `approvedDesignBase64`: standard, padded Base64 of the design bytes, without whitespace.
- `addedPrerequisites`: candidate-only links. Use `[]` for the approved baseline. A row `{"unitId":"import","prerequisiteId":"analyze"}` makes `import` depend on `analyze`; in the example below it introduces a cycle. Remove that row to diagnose the repair without changing the approved bytes. The overlay can only add links between declared units; it cannot replace approved dependencies, requirements, checks, or waiver terms.

The envelope is limited to 128 KiB and the decoded design to 64 KiB. The design may have up to 128 units, 256 requirement IDs, 256 total checks and 256 added links. JSON object keys must be unique and fields must match the schema exactly. Identifiers are case-sensitive, at most 80 characters, start with an ASCII alphanumeric character and contain only ASCII alphanumerics, `.`, `_`, or `-`.

## Design declarations

`schemaVersion` is `1`. For `kind: "invariants"`, declare `requirementIds` and `units` as in the example, but omit `collection`. Every declared requirement is mandatory, even if no check maps to it. Each unit declares one or more checks with globally distinct check IDs, the applicable declared requirement ID, an observation, and an expected result. Durations and write paths use the delivery graph's analysis format; `writePaths` may be empty for read-only units.

For `kind: "archived-data"`, the approved baseline must have `import` followed by `analyze`. Both units have their own checks. Collection is not a task in this case: it must be explicitly `waived` with reason code `existing-snapshot`, nonblank rationale and a snapshot ID. `optional` is not a waiver. The script validates the declaration, not the snapshot's existence, provenance or fitness.

Example synthetic design:

```json
{
  "schemaVersion": 1,
  "kind": "archived-data",
  "requirementIds": ["REQ-import", "REQ-analyze"],
  "units": [
    {
      "id": "import", "prerequisites": [], "durationMinutes": 4, "writePaths": [],
      "checks": [{"id":"CHECK-import","requirementId":"REQ-import","observation":"Count staged rows","expected":"2"}]
    },
    {
      "id": "analyze", "prerequisites": ["import"], "durationMinutes": 7, "writePaths": [],
      "checks": [{"id":"CHECK-analyze","requirementId":"REQ-analyze","observation":"Sum staged counts","expected":"7"}]
    }
  ],
  "collection": {
    "status":"waived", "reasonCode":"existing-snapshot", "reason":"A frozen two-row snapshot already exists.",
    "snapshotId":"synthetic-snapshot-1"
  }
}
```

Example command from the checkout root (POSIX shell; `APPROVED_DESIGN_SHA256` comes from the trusted approval source):

```sh
node -e 'const fs = require("node:fs"); process.stdout.write(JSON.stringify({approvedDesignBase64: fs.readFileSync(process.argv[1]).toString("base64"), addedPrerequisites: []}));' ./approved-design.json |
  node skills/research-task-contracts/scripts/check-approved-design-task-graph.mjs "$APPROVED_DESIGN_SHA256"
```

## Results

- `0`: `analysis-suggested`; read `diagnostic.suggestedOrder` for the candidate order.
- `1`: `blocked`; `diagnostic.missingCoverage` lists unmapped mandatory requirement IDs separately from `diagnostic.cycleBlockedTaskIds`, which includes tasks blocked downstream of cycles. Resolve both before relying on an order. An acyclic graph with missing coverage can have a structural `criticalPath` estimate, but still has no suggested order. A cyclic graph has no critical path.
- `2`: `invalid-input`; no derived graph is emitted. Check the pin, input schema, or local availability of the graph checker.

`approvedDesignSha256` identifies the immutable declarations. `graph` is the analyzed v2 checker input, and `checkLinks` maps each stable check ID to a unit, requirement and zero-based index in that unit's `acceptance` array. Compare `graph.requirements` and `checkLinks` across dependency repairs; they should not change when removing a candidate edge.

Focused tests from a repository checkout (not shipped as part of the skill):

```sh
node --test test/research-task-contracts/scripts/check-approved-design-task-graph.test.mjs
```
