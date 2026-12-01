# Offline package stewardship

From the checkout root, run the shared synthetic acceptance fixture and the existing recovery fixture:

```sh
node --test test/research-package-release-review/scripts/check-redistribution-readiness-and-patch-review.test.mjs test/research-package-release-review/scripts/check-local-recovery-waiver-evidence.test.mjs
```

The new helper takes in-memory toy records. It does not read machine configuration, contact a host, execute a branch diff, apply a patch, or send a draft. For structured pins, use SHA-256 of the UTF-8 `JSON.stringify` bytes in the fixture's field order. Compare with a separately frozen pin; recomputing a pin from a suspect input cannot verify it. The patch-review pin instead hashes the supplied patch bytes directly.

## Local release evidence checks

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
