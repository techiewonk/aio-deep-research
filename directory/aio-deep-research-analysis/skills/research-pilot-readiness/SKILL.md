---
name: research-pilot-readiness
description: Test whether an instrument or procedure is ready. Return a traceable artifact, not a completion claim without evidence.
---

# Test whether an instrument or procedure is ready

## Required inputs

Reviewed procedure, feasibility constraints and declared pilot criteria. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Use a limited fixture or approved pilot.
2. test expected outcomes and known failures.
3. record deviations.
4. compare observed criteria with the planned threshold.
5. require applicable approvals for live work.

Use the [duplicate-triage pilot exercise](references.md#duplicate-triage-pilot-contract) to distinguish a confirmed duplicate from a similar nonduplicate. Keep merge proposals under review; a passing fixture does not authorize unattended merges or a live pilot.

The [interface observation replay](references.md#interface-observation-revision-delta) distinguishes persistent findings, newly observed findings, and findings no longer seen but not verified fixed. A missing scanner report remains unknown.

## Local dry-run readiness receipt

Before a dry run, pin the SHA-256 digests of the exact fixture and protocol bytes and list the required checks and their pass criteria. Record observed outcomes separately; do not infer a pass from silence or replace failed observations. The checker reads only declarations, not the fixture, protocol, or observation evidence.

Pipe a local UTF-8 JSON record into `node scripts/check-readiness.mjs` from this bundle. The version 1 record has four fields:

- `kind`: `"pilot-dry-run"`.
- `schemaVersion`: `1`.
- `plan`: `fixtureSha256`, `protocolSha256` (64 lowercase hexadecimal characters each), and nonempty `requiredChecks` (each with unique `id` and nonempty `criterion`).
- `observations`: an ordered list, oldest first. Each row has a unique `id`, a planned `checkId`, both digest fields, `status` (`"passed"`, `"failed"`, or `"unavailable"`), and nonempty `detail` explaining what happened or why the check was unavailable. The first observation for a check has `retestOf` and `retestReason` both `null`. A retest names the latest failed or unavailable observation for that same check in `retestOf` and records the fix or changed conditions in `retestReason`.

The receipt preserves every declared observation, including failures, and records the input byte digest. Exit `0` (`declared-checks-passed`) means every required check has a final declared pass and every observation matches both planned digests. Exit `1` means blocked: missing checks, unresolved failures or unavailable checks, and any stale observation (a mismatch against either planned digest, even in retest history) are reported in `blockers`. Invalid input, including duplicate JSON keys, exits `1` with an error instead of a receipt. If the fixture or protocol changes, retain the earlier record separately and retest under a new plan pinned to the new digests.

A receipt does not verify that the checks ran, that the plan was fixed before the run, that the digests identify authentic inputs, that the criteria are scientifically adequate, or that anyone approved live work. Independently review the evidence and applicable approvals. This checker never starts downstream work.

## Handoff

Pilot evidence and readiness disposition. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A failed setup or missing approval cannot be relabeled as ready. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
