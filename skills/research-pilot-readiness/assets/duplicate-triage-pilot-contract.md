# Duplicate-study triage pilot contract

**Disposition:** Synthetic dry run only. Live readiness is unassessed; live pilot authorization is not granted.

## User problem and proposed change

A review screener must decide whether similar reports count as one study or two without losing either report. In synthetic task trace `OBS-01`, a mock screener grouped three same-title reports and then separated the different cohort after checking the study keys and cohort labels. This is a declared problem illustrated by a scripted observation, not evidence from interviews or real screening work.

The prototype uses title similarity only to queue a pair. It shows how the study keys and cohorts compare, then records a supported reviewer classification or leaves the pair unresolved. Keep the original suggestion alongside any correction so another screener can see why it changed. A same-study classification is a review note, not permission to merge records. Automatic or unattended merging, catalog writes, real records, service calls, and approval for live work are out of scope.

## Dry-run inputs and threshold

Use Node.js with the built-in test runner, assertion library and SHA-256 hashing. The standalone source-checkout fixture and tests require no install, existing readiness script, connector or source body. The version 1 input consists of one anchor report and at most three pairs. Before each run, verify the exact UTF-8 JSON strings (no trailing newline):

- Fixture SHA-256: `2e06988f41f07f1568e70f58e5448f42bf17ed562a8e91716882acd33b088406`
- Protocol SHA-256: `ea025dd144fb2ee72117f36e9d0a36780231891e9bba4ffbd85738d42e517a18`

From the repository root, run `node --test test/research-pilot-readiness/duplicate-triage-pilot-contract.test.mjs`. The dry-run threshold is all six checks passing, including each of these distinct outcomes:

| Pair | Fixture evidence | Required output |
| --- | --- | --- |
| `P1`: true duplicate | Same title, study key and cohort | Show the matching evidence and record the mock screener's `same-study` classification. Retain both reports. |
| `P2`: similar nonduplicate | Same title, different study key and cohort | Keep the `possible-duplicate` suggestion and log the mock screener's correction to `distinct-studies`, with the differing fields as its basis. Retain both reports. |
| `P3`: insufficient evidence | Same title, missing study key and cohort | Leave the pair `unresolved`; title alone is not enough. |

The remaining checks cover the problem link and scope limit, missing or unsupported reviewer decisions, and preservation of the input with no merge or approval. If any check fails, retain the output and return to the brief or fixture owner. If the fixture or protocol changes, record the change and freeze new pins before rerunning; do not treat an earlier pass as evidence for the new version.

## What remains open

This exercise does not measure reviewer usability, error rates or behavior on real imports. The synthetic identity rule is not a production matching policy. An independently documented user observation and evidence from the intended environment are still missing. Any move to real data or a live pilot requires separate review of the protocol, permitted data and access, and approval from the applicable owner or authority. Neither a green test run nor this contract supplies that approval.

Before using the proposed correction workflow outside this fixture, obtain a scoped observation of a researcher correcting an eligibility suggestion. Retain the observed correction and the resulting revision or an explicit rationale for retaining the current design. Keep that witness distinct from the mock P2 correction and from authorization to merge or run a pilot.
