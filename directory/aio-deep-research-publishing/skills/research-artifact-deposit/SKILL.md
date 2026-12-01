---
name: research-artifact-deposit
description: Reconcile an R42 release inventory, verify exact artifact digests, and record access exclusions before a research deposit. Distinguish a pending local handoff from a completed deposit.
---

# Verify a research release inventory

1. Record the release revision and exact requested filenames. For each inventoried file, record its version, access status, and the decision reference for that version. For real work, have the owner verify the underlying decision, license, and target repository requirements; a declaration alone does not establish permission.
2. Reconcile the request against the inventory before reading payload bytes. Leave restricted or undecided files out of the payload and retain their reason codes in the handoff. An access statement is a separate candidate and needs its own approval.
3. Verify SHA-256 against the pinned digest for every requested allowed file. Keep missing or mismatched files open with the artifact owner. Do not silently swap in another file or repin a mismatch.
4. Report the verified files, exclusions, and unresolved issues separately. Keep deposit pending unless there is independent evidence of an authorized deposit at the exact release version. Never infer an identifier or a completed deposit from a checksum check.

## Local synthetic handoff

The [inventory](assets/release-inventory.json) requests two allowed files and one pretend-restricted placeholder. From this skill directory, use Node.js (Bash example):

```bash
node scripts/check-release-inventory.mjs assets/workspace < assets/release-inventory.json
```

The version 1 input has `kind: synthetic-release-inventory`, `releaseRevision`, `depositStatus: pending`, an `inventory` of file decisions, and a `requestedPayload` list of names. Each row has `name`, `version`, `accessStatus`, and `decisionRef`. `allowed` rows require a lowercase SHA-256 digest; `restricted` and `undecided` rows require a `reasonCode` instead. Request names must match declared names exactly, and case-only aliases and duplicate JSON keys are rejected. Only requested `allowed` files are opened; the workspace is not scanned or packaged. Use a stable, trusted local directory containing only synthetic material. Limits are 32 KiB for the JSON, 32 entries per list, and 1 MiB per regular, single-link file at a flat basename.

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-artifact-deposit/scripts/check-release-inventory.mjs) emits a JSON receipt to stdout with the exact input digest. On exit 0, `local-inventory-verified` means all requested allowed files matched and at least one was verified. The example retains `restricted-placeholder.txt` as an explicit exclusion without reading it. Exit 1 emits a `blocked` receipt if an allowed file failed a check or no file verified; exit 2 rejects invalid input or an unavailable workspace without a receipt. Every receipt leaves deposit `pending`. The checker does not establish access rights, validate licenses or repository requirements, or copy, upload, change permissions, publish, or mint identifiers.

## Additional local fixture replays

See the [synthetic fixture index](references.md#synthetic-fixture-index) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
