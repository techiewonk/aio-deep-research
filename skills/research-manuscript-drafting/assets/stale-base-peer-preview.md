# Stale-base peer preview

Compare an unchanged local base, a local working snapshot derived from that base, and a supplied peer export. The checker reports conflicts and comment-only changes without producing a draft, editing the inputs, or transferring files. It does not fetch or authenticate the peer export. Use snapshots already supplied through your approved process.

## Prepare three pinned snapshots

Use generated JSON: `JSON.stringify(value, null, 2)` followed by one LF, encoded as UTF-8 without a BOM. Each file must be a regular file of at most 65,536 bytes. Use trusted local storage, including the parent directories; the checker cannot establish whether a mount or parent points elsewhere.

```json
{
  "schemaVersion": 1,
  "sections": [
    {
      "id": "total",
      "prose": "Report the adjusted tile count.",
      "formula": "total = n + 2",
      "comment": ""
    }
  ]
}
```

Keep the same 1–32 unique section IDs in the same order in all three files. Additions, deletions, and reordering require separate review. Each section has three explicit string fields; use an empty string for absent material. Put only non-publishing annotations in `comment`. Represent each section's formula content as one opaque string; the checker does not infer comments from manuscript markup or evaluate formula equivalence. IDs and the formula review owner's ID start with an ASCII letter or digit, use only ASCII letters, digits, dots, underscores, or hyphens, and are at most 64 characters long. Supply the ID of the person or role responsible for the formula review, not a person inferred from document metadata.

Retain each file's lowercase SHA-256 separately at capture time. Use those pins in the comparison; do not replace a mismatched pin with one calculated from an unexpectedly changed file. Exact bytes count, including line endings and whitespace.

## Inspect and review

From the repository checkout root, with Node.js 22 or later and retained pins in the three environment variables (Bash syntax):

```sh
node skills/research-manuscript-drafting/scripts/check-stale-base-peer-preview.mjs \
  base.json "$BASE_SHA" local.json "$LOCAL_SHA" peer.json "$PEER_SHA" methods-reviewer
```

The checker emits one JSON report on stdout, never manuscript or draft bytes. A valid report echoes the three verified pins. Exit `0` means inspected, not approved; exit `1` means open conflicts; exit `2` means invalid arguments or unverified inputs.

- `baseStatus` compares the frozen base to the peer's exact bytes. Any difference makes the base stale relative to that export, even if the only change is a comment.
- `commentOnly` lists each section and side whose comment changed without that side changing prose or formula in the same section. A comment accompanying a substantive edit on that side is not classified as comment-only.
- `sectionConflicts` blocks divergent substantive changes by both sides in the same section, even if one side touched only prose and the other only the formula. Identical substantive results do not conflict. `formulaConflicts` separately lists divergent formula edits to the same section, with the supplied owner and status `open`. The checker never selects a winner.
- `buildReceipt` is always `withheld`. Preserve the old receipt as evidence for its original bytes only. A current build needs new evidence for the reviewed revision's exact inputs; editing only the manifest cannot rebind an earlier build log and review.

Keep all three originals unchanged. After conflicts have been adjudicated, use the frozen-edit preview workflow for explicit selections against a separately pinned revision and the manuscript build preflight to verify newly recorded build evidence. The peer preview does not replace either check.

## Verify in a checkout

```sh
node --test test/research-manuscript-drafting/scripts/check-stale-base-peer-preview.test.mjs test/research-manuscript-drafting/frozen-edit-preview.test.mjs test/research-submission-packaging/scripts/check-manuscript-build.test.mjs
```

The stale-base test uses bounded synthetic records and exercises the existing build preflight with an opaque output fixture. It checks that a receipt valid for the old bytes is rejected against the peer bytes. It does not compile TeX or verify a rendered PDF.
