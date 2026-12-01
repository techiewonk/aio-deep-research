# research-package-release-review references

Worked examples and method guides for the research-package-release-review skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="dependency-lock-rollout-and-dispatch-guards"></a>

## Offline release stewardship

Use this release-review companion to record missing evidence before recommending a tag, promoting a rollout, or preparing a dependency contribution. Pin exact bytes where available. Keep supplied, locally checked, and independently established evidence distinct. A digest identifies bytes, not the authority of a person or system. This rehearsal never grants permissions, changes settings, installs a package, contacts a maintainer, or releases anything.

### Restricted request boundary

In the local fixture, check the receipt before dispatching a restricted request. Missing or malformed receipts and operation or request-ID mismatches block dispatch. A matching receipt still blocks without an independently established source of authority. Count worker invocations, not just blocked verdicts. Report host wiring as `not-checked` when the actual adapter is absent. The fixture's harmless read is a control for the counted callback, not an example of an allowed native operation.

### Pinned dependency risks

Build the direct and transitive inventory from the exact resolved lock, not just the top-level manifest. Join supplied notices and advisories by resolved name and version. Retain separate findings for unknown license, unreviewed installation hook, unknown maintenance, and absent component review. Do not run hooks or install a scanner. Carry the advisory as open on a changed lock until that exact lock is checked, no affected version remains, and the replayed analysis rows match the frozen result. Closing that one advisory does not clear unrelated findings.

For a staged update, record each stage's lock fingerprint and outputs in run order; name the first mismatch. When review is overdue, hold unless the previous exact lock and its passing outputs can be recovered. Retain the last known-good lock fingerprint on a failed stage; retaining it is not rolling back. The helper reads a toy resolved inventory from local JSON bytes; it does not interpret npm lockfiles, dependency ranges or real advisories, or substantiate scientific results.

The classroom dependency register matches one frozen fictional advisory by exact resolved name and version, including a transitive entry. An incomplete or unpinned snapshot is unverified. A replacement must remove the affected version and reproduce the frozen classroom mean. For an overdue advisory, record the review owner and verify the previous revision and exact lock preimage. This is not a live advisory check; no dependency is installed or updated.

### Contribution draft

Record the exact local policy snapshot, the proposed patch and the unsent draft. Bind the draft to the exact patch bytes and a separately compared local output. Keep suspected duplicate work `unconfirmed` when the only evidence is a local note. This step does not confirm maintainer policy, clear duplicates or authorize submission.

In the classroom replay, reuse the local replay receipt and compare the exact draft bytes, including any trailing line ending, with the earlier pin. Retain both byte drift and suspected duplicate work in the held receipt. Matching bytes alone do not resolve the duplicate. Maintainer eligibility and duplicate status are not verified remotely; nothing is opened, sent, or published.

### Rollout and recovery

Record promotion thresholds and rollout measurements separately from checks of rollback and temporary-setting retirement ownership. Hold when a required rollback check fails, the retirement owner is missing, or a gate fails. Uptake cannot offset poor install success or excessive first-use errors. For a bad consumer fixture, name the verifier and recovery role and record a planned stop window, corrective criterion, and follow-up plan. Keep follow-up `not-run` until observed; a fictional time slot is not elapsed time. Do not edit settings or touch users.

Reuse the existing local recovery and waiver evidence for artifact selection, irreversible migration and corrective-version fallback. The prior artifact is selectable before migration, not restored; the irreversible migration remains blocked; the corrective version is proposed as a separate version, never as a replacement for an existing release.

For the classroom dependency register, stop at the first held update batch. Nominate a revert candidate only if the sole blocker is a comparable regression on the pinned replacement lock and the previous revision and prior lock preimage are recoverable. A nomination is not a revert; rollback is not run.

### Pre-tag readiness packet

Reconcile planned and installed resource IDs and revisions; list ranked deferrals as inactive. Record the exact candidate source and archive pins alongside the local check, CI receipt, required host smoke check and independent review. A passing local check does not clear manifest drift, CI for another source revision, an omitted host check, or a review held against a previous archive. Equal checksums do not supply missing evidence. Withhold readiness and a tagging recommendation when these checks are open. Even matching mock records do not demonstrate actual CI, host checks or independent sign-off.

### Checkout replay

From the checkout root: `node --test test/research-package-release-review/dependency-lock-rollout-and-dispatch-guards.test.mjs`.

The classroom contribution and dependency register checks use the same replay and the same limits as [the local release evidence checks](#local-release-evidence-checks).

The shared fixture only compares fictional records, bytes and in-memory outcomes. It does not execute the real release workflow, substantiate authority or operational timing, or credit any external action or scientific result.

<a id="local-recovery-waiver-evidence"></a>

## Local recovery and waiver evidence

This is a synthetic release-readiness exercise. The artifacts are inert UTF-8 strings (no trailing newline in either decoded string), not packages or configuration. The built-in checker reads only this bundled asset. It checks the exact LF-terminated JSON block bytes and the exact decoded artifact bytes; it neither consumes real release inputs nor performs an operation.

```json
{
  "kind": "synthetic-recovery-waiver-candidate",
  "candidate": { "version": "toy-v2", "artifact": "toy exhibit: three trays", "sha256": "6a5a05a86be2d0a1391c245a12aee38abd468b185123661feaadbd805938e6da" },
  "prior": { "version": "toy-v1", "artifact": "toy exhibit: two trays", "sha256": "d8b7df1db062c714b52ec4348ec90930700e08072f306fbf979709a83df820fd" },
  "recoveryStep": { "id": "confirm-toy-tray-labels", "owner": null },
  "waiver": { "id": "toy-waiver-1", "stepId": "confirm-toy-tray-labels", "status": "proposed", "approver": null },
  "migration": { "id": "toy-tray-merge", "reversible": false, "applied": false },
  "correctiveVersion": { "version": "toy-v3", "status": "proposed" },
  "retrospective": { "status": "not-run" }
}
```

The expected readiness verdict is `held`: `confirm-toy-tray-labels` has no owner, and the proposed waiver has no approver and does not clear the step. The retrospective remains `not-run`. `toy-v1` is a selectable prior artifact only on the pre-migration path; selection is not restoration. The irreversible migration is blocked and unapplied. If the prior version cannot safely be selected after an irreversible change, `toy-v3` records the proposed corrective-version fallback, not a built or published version.

From this skill's directory, run `node scripts/check-local-recovery-waiver-evidence.mjs`. Exit 0 means the checker reproduced the held toy record, not release readiness. Exit 2 means the bundled evidence could not be verified. No real configuration change, rollback, migration, corrective release, or authorization is implied.

<a id="local-release-readiness-and-recovery"></a>

## Local release evidence

Use these checks for fictional release-review records only. They do not replace the exact package review, the installer, a host check, or release authorization. From the checkout root, replay the shared fixture with `node --test test/research-package-release-review/local-release-readiness-and-recovery.test.mjs`.

| Review | What to record | When to hold or limit the result |
| --- | --- | --- |
| Rollout and recovery | Start with the [pinned local recovery receipt](#local-recovery-waiver-evidence). On explicit fixture opt-in, record candidate-bound workstream sign-offs, the platform install probe, failures and attempts, the maximum failure rate, and who owns the stop window. | A matching checksum does not clear a failing install probe. Hold promotion, leave support ownership open if missing, and label a proposed rollback as not rehearsed. Preserve the original artifact. The prior artifact is selectable only before the blocked irreversible migration; otherwise wait for a new, reviewed corrective artifact. |
| Release notes | Pin the bytes of the supplied synthetic range and cite its endpoints, digest and change ID in the proposed notes. | Drop an explicit in-range revert pair and out-of-range draft items, leaving reasons. Queue ambiguous entries for review. A remaining breaking change calls for a major bump and migration instructions for the changed flag or key. |
| Offline refresh | Explicitly select a disposable project record. Verify two pinned manifests, the existing version and every managed preimage and replacement digest. Preview before supplying a separate fixture-only decision bound to both manifest pins. | Preview makes no writes. A mismatch blocks the whole refresh. The clean apply replaces only the listed flat-name entries in memory, verifies their final digests and records both versions and both sets of hashes. Unrelated bytes are preserved. New files, removals, files on disk and host registration are out of scope. |
| Host readiness | Separate static package validation, installation evidence, configured version and invocation by host and version. Keep dated CLI and hosted-app claims on their own surfaces with provenance and any disagreement reference. | Host drift makes earlier install evidence stale without erasing it. Missing required executable, absent optional integration and untested invocation remain distinct. Advice alone is unverified; missing API evidence cannot be supplied by a CLI excerpt. No settings or permissions change. |
| Accessibility evidence | Bind each keyboard check to the current revision and install route. Give the blocker to a fixture role owner and link the scoped statement to its passing checks and the issue ID. | A reported fix alone, stale receipt, or different input method does not close the issue. A passing current keyboard retest for that same issue and route can close it in the fixture, but untested routes still limit the statement. |

All receipts are modeled. They establish neither observed human activity nor native operation, consent, activation, production performance, or release readiness. No external action is performed.

<a id="promotion-disclosure-and-release-notes"></a>

## Local release review checks

Use these checks to rehearse release review with synthetic, in-memory fixtures. A clean result is not release readiness or owner authorization. The helper does not read an archive, traverse a repository, run an evaluation, edit a skill, tag a revision, or publish anything.

From the repository checkout root, run:

```sh
node --test test/research-package-release-review/scripts/check-promotion-disclosure-and-release-notes.test.mjs
```

The helper exports three functions from `../scripts/check-promotion-disclosure-and-release-notes.mjs`:

- `reviewPromotion`: Pass draft instruction bytes, the recorded instruction and dependency digests, and the instruction bytes already extracted from each synthetic build. Replay and frozen validation must pass with nonempty, disjoint item ID lists using the same ID namespace. Fewer trigger misses do not offset a build mismatch. A dependency digest change makes the recorded evidence stale, and a hold preserves the prior digest without changing the skill. The checker compares supplied evidence; it does not authenticate evaluation records or verify that build or dependency inventories are complete.
- `reviewDisclosure`: Pass arrays of synthetic text entries for the current tree, each historical snapshot, and final bundle prose and metadata. The check recognizes only dummy markers of the form `TOY_SECRET_*` and `TOY_LAB_*`, with an uppercase letter, digit, or underscore suffix. Findings report scopes, synthetic revision fingerprints, and zero-based positions, never matched text. The expected final bundle fingerprint is the lowercase SHA-256 of UTF-8 `JSON.stringify(['bundle', prose, metadata])`. Editing prose alone does not clear a metadata hit; rescan both parts against the new expected fingerprint. `fixture-clean` says nothing about undisclosed files, history completeness, or real credentials.
- `reviewReleaseNotes`: Pass an ordered synthetic base-to-head range with revision/parent fingerprints, explicit change kinds, and draft summaries. A disconnected range yields no recommendation. A breaking change requires a major bump even when the range also includes a docs-only edit. A lower proposed bump is flagged; the draft notes retain the source revision for each summary. The checker does not infer change kinds or verify actual commit history.

### Fixture evidence

The test names use prefixes of the exact frozen-packet criteria and distinguish original from consolidated checks. The slot labels below describe what those tests observe, not live release activity.

| Criterion | Original observation | Consolidated observation |
| --- | --- | --- |
| `0d67191c` | Fewer misses with one stale build still withholds the maintenance verdict. | Mismatched instructions hold the receipt despite passing replay. |
| `1ad5c26a` | Dependency-only drift makes passing evidence stale. | Mismatched instructions hold the receipt despite passing replay. |
| `5ba8a067` | Failed frozen validation with passing replay retains the prior digest. | Mismatched instructions hold the receipt despite passing replay. |
| `80177809` | Draft A matches; archive B is rejected. | Even a line-ending change blocks an archive with passing replay. |
| `de742738` | Reusing a frozen item holds eligibility without editing the candidate. | Passing, disjoint trials cannot clear an archive mismatch. |
| `01ca32dd` | One current and one history-only finding remain scoped and redacted; input is unchanged. | Either scope alone blocks fixture readiness without revealing the marker. |
| `5693b012` | Cleaning prose leaves a metadata hold. | Clean prose and metadata only clear the hold at the newly pinned revision. |
| `38a056a2` | Draft notes flag a minor proposal as too low. | The connected breaking-plus-docs range yields a traceable major recommendation. |

Actual archive inspection, validation runs, repository-wide disclosure review, CI, and release authority remain outside this rehearsal.

<a id="redacted-config-precedence-replay"></a>

## Redacted configuration precedence replay

Run this offline check with Node.js 22 or newer from the package root:

```sh
node skills/research-package-release-review/scripts/check-redacted-config-precedence-replay.mjs
```

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-package-release-review/scripts/check-redacted-config-precedence-replay.mjs) uses only two embedded fictional settings layers. It takes no arguments and does not open host settings or load components. This is a replay of a toy policy, not a check of the host's precedence rules, runtime state, or release readiness.

Each layer is UTF-8 with LF line endings, including a final LF. The checker validates the exact byte length and SHA-256 of both layers before interpreting any records.

| Virtual layer | Bytes | SHA-256 |
| --- | ---: | --- |
| `global` | 196 | `9f41313ca7d17c6f5d2b7eb0b411d1a080ce2b9567ccfbfe4b3723f05844d09e` |
| `project` | 200 | `cf3df30c7467fa40569503246293aefd952af1254467ba9afa4a2fd0c41db2e5` |

In the replay, a project option conflicts with a global option when their IDs match but their values differ. A project instruction shadows a global instruction with the same ID. Component declarations are checked against a fictional approval list, not against anything installed on the host.

A successful replay emits only the scope, counts, and finding codes with 1-based virtual locations. It does not emit IDs, settings values, instruction text, component names, or host paths.

| Finding code | Count | Location | Related location |
| --- | ---: | --- | --- |
| `precedence-conflict` | 1 | `project:1` | `global:1` |
| `shadowed-instruction` | 1 | `global:2` | `project:2` |
| `unapproved-component` | 1 | `project:3` | — |

Exit status `0` means the replay completed, not that it found no issues. An argument (`2`) or replay failure (`1`) produces no findings or settings data.

<a id="redistribution-readiness-and-patch-review"></a>

## Offline package stewardship

From the checkout root, run the shared synthetic acceptance fixture and the existing recovery fixture:

```sh
node --test test/research-package-release-review/scripts/check-redistribution-readiness-and-patch-review.test.mjs test/research-package-release-review/scripts/check-local-recovery-waiver-evidence.test.mjs
```

The new helper takes in-memory toy records. It does not read machine configuration, contact a host, execute a branch diff, apply a patch, or send a draft. For structured pins, use SHA-256 of the UTF-8 `JSON.stringify` bytes in the fixture's field order. Compare with a separately frozen pin; recomputing a pin from a suspect input cannot verify it. The patch-review pin instead hashes the supplied patch bytes directly.

### Local release evidence checks

The classroom replay covers the onboarding, patch readiness, and change routing additions below. These checks use a fictional classroom packet. A passing fixture proves only that the supplied records were handled as expected. It does not clear a release, authenticate a reviewer, or grant permission to make changes. From the repository checkout root, with Node.js 22 or later: `node --test test/research-package-release-review/package-change-review-receipts.test.mjs`.

| Review | Input and expected handoff |
| --- | --- |
| Redistribution | Pass a pinned toy dependency inventory. Keep an unknown license and a missing redistribution condition as separate unresolved findings. Do not infer license compatibility or legal clearance. |
| Local readiness | Compare a toy inventory and a fixture static build result. Report packaged skill, present config, missing required helper, and unprobed session separately. Distinguish a supplied fixture disconnect and mismatched host/profile from unprobed; in all cases leave activation and connectivity unverified and figure replay not run. List next checks as proposals. |
| Destination draft | Flag the fixture sentence claiming activation on all hosts when evidence is static only. Bind revised copy, audience, destination, and any supplied diff and template to a new digest. In the branch-review fixture, report missing work linkage separately from pending CI. Leave the draft unsent and unauthorized. This is a narrow exercise, not a prose fact checker. |
| Recovery and promotion | Reuse `test/research-package-release-review/scripts/check-local-recovery-waiver-evidence.test.mjs` for prior-artifact selection before migration, an unapplied irreversible step, and a proposed corrective version. In the new fixture a default-off option with a failing metric and no checked fallback is withheld; owner and expiry are independently required. Neither check makes a rollout change. |
| Dependency handoff | Replay a benign shelf-label difference against the frozen toy patch. When the policy requires a reproducer, link the successful fixture replay to the exact patch or report it missing. Record a related item as a potential overlap, not a confirmed duplicate, and leave the digest-bound draft unsent. |
| Onboarding | Replay declarative toy examples in a clean in-memory state; leftover inputs and missing expected receipts are separate defects. Compare the declared guide options and skill IDs with the pinned toy CLI/catalog and same-document links with declared headings. Rendering is not tested. This does not run tutorial commands or parse arbitrary guides. In the classroom replay, valid heading links do not clear quickstart findings: check structured arguments separately for superseded names and compare examples for the same onboarding goal. Identical arguments are duplicates; different arguments are conflicts. No install or remote links are exercised. |
| Patch readiness | Compare review and decision scope with the exact patch, revision, and action. A passing static check does not clear a review of an older patch. A current review still cannot clear a missing or invalid rollback preimage pin. A fixture decision claiming approval cannot establish authority; independently confirmed authority remains open. No patch is applied. The classroom fixture reuses this check: review A cannot clear patch B, and even review B leaves it blocked if the rollback preimage is missing or authority is absent or merely asserted. |
| Change routing | Send a typo to copy review, archive scope to package review, and a proposed permission amendment to policy review. The amendment stays pending authority; no permission is approved or changed. |
| Setting drift | Compare the current toy setting name, default, and enforcement locator with the guide and default-guard declaration. Report each stale record without executing the guard or changing configuration. |

**Windows invocation remains open.** The fixture does not observe native Windows shell argument passing or a UTF-8 receipt from CRLF input. Neither local record comparisons nor a successful checkout test establish host registration.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Local release review checks](#promotion-disclosure-and-release-notes)
- [Offline package stewardship](#redistribution-readiness-and-patch-review)
- [Offline release stewardship](#dependency-lock-rollout-and-dispatch-guards)
- [Local release evidence](#local-release-readiness-and-recovery)
- Local release evidence checks: [Exact patch, onboarding, and change routing](#local-release-evidence-checks); [Contribution draft and dependency register](#checkout-replay).

<a id="workflow-document-stewardship"></a>

## Workflow document stewardship

Use this offline exercise to review one synthetic protocol-routing page against one pinned route record. A stale phase link or missing owner stays **pending review**. The checker reports proposed changes; it does not assign an owner, edit the page, follow the link, or archive anything.

### Synthetic inputs

Use the bytes inside each fence, excluding the fence itself. In the Markdown fixture, replace `{{OPEN}}` with a literal opening parenthesis to reconstruct the pinned example link. Both blocks are UTF-8 with LF line endings and one final LF. The `phases/` locators are fictional; no target files or network access are needed.

`usage.md` · SHA-256 `15a8da298621805c6074eb5f1852693bf0a9338c50f0105e538f7595e6710077`

```markdown
# Lantern protocol routing
Route: lantern-calibration

[Phase instructions]{{OPEN}}phases/lantern-old.md#setup)
```

`route.json` · SHA-256 `9f3a9bb9d0b355736ba5bab1abb8a11e2f5726b4531d24c2f751a1b6d633501c`

```json
{"route":"lantern-calibration","currentLocator":"phases/lantern-calibration.md#setup","accountableRole":"Protocol routing maintainer"}
```

### Run the check

From an ES module with access to the skill directory and the two fixture files, adjust the paths in this example as needed. Pass the independently recorded pins; do not recompute them from suspect inputs and treat the result as verification.

```js
import { readFileSync } from 'node:fs';
import { checkWorkflowDocumentStewardship } from './skills/research-package-release-review/scripts/check-workflow-document-stewardship.mjs';

console.log(checkWorkflowDocumentStewardship({
  usageBytes: readFileSync('usage.md'),
  usageSha256: '15a8da298621805c6074eb5f1852693bf0a9338c50f0105e538f7595e6710077',
  routeBytes: readFileSync('route.json'),
  routeSha256: '9f3a9bb9d0b355736ba5bab1abb8a11e2f5726b4531d24c2f751a1b6d633501c',
}));
```

The checker accepts up to 4 KiB per buffer. The page must use the profile above; to represent a recorded owner, insert an `Owner: <name or role>` line immediately after `Route:`. Wrong pins, unsupported page formats, and incomplete or mismatched route records produce errors, not recommendations. This is not a general Markdown link checker or proof that a destination exists.

### Review handoff

- **Link:** Line 4 points to `phases/lantern-old.md#setup`, which differs from the pinned record. Proposed replacement: `phases/lantern-calibration.md#setup`.
- **Ownership:** No owner is recorded in the page. Proposed accountable role: **Protocol routing maintainer**. This is not an assignment.
- **Status:** `pending-review`; `documentChanged: false`; `archived: false`. A reviewer still needs to confirm the role and the replacement before deciding whether to change the page.
