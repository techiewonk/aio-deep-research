# Change summary evidence scope

First-party synthetic example for `research-code-review`. The diff is inert text: inspect it without applying the patch or running the code. The receipt records the static read separately from a manual receipt import that was not run. Neither the receipt nor its checker validates runtime behavior.

The evidence consists of two sources: the single-file diff and the review receipt. The original draft and consolidated summary are two separate snapshots, not additional evidence. Each pin below is the SHA-256 of its UTF-8 block contents with LF line endings, including the final LF and excluding the fences.

| Block | Bytes | SHA-256 |
| --- | ---: | --- |
| Diff | 179 | `a972870d79bd437eecfcaa3aa9b75439f947519e0d3797c0ebffac0f6e009c04` |
| Receipt | 744 | `2bc28b8e86628a5f672289a30bfaffab706a27921611f3212049a51d141eb500` |
| Original draft | 148 | `62ce98211d4db43073ecf242fd56b86f220f92be4575e739c5736a0e324d671b` |
| Consolidated summary | 104 | `d3cb3135a819700a47bd0991e19aeef83d1cc46a3b4a99ea201cd4844e6e104b` |

## Diff

```diff
--- a/src/receipt.mjs
+++ b/src/receipt.mjs
@@ -1,3 +1,3 @@
 export function parseReceipt(text) {
-  return JSON.parse(text.trim());
+  return JSON.parse(text.trim() || "{}");
 }
```

## Receipt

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

## Original draft

```text
Summary: Receipt parsing falls back to an empty object for blank input.
Summary: Updated the receipt documentation.
Manual receipt import: not run.
```

## Consolidated summary

```text
Summary: Receipt parsing falls back to an empty object for blank input.
Manual receipt import: not run.
```

The hunk shows one change to the parser: after trimming, blank input takes the `"{}"` fallback. No documentation change is evidenced by these sources, so omit that claim rather than asserting that no documentation changed elsewhere. Preserve the manual check's `not-run` status. Running `node scripts/check-review-receipt.mjs DIFF RECEIPT` from the skill directory on the extracted blocks reports `not-ready` with `required-check-unfinished`; it does not perform the manual check.
