# Frozen edit preview

Use this local CLI to compare two edited UTF-8 copies against one frozen base, inspect competing proposals, and preview only edits you explicitly select. It never modifies the inputs or writes to a remote service. It does not infer edits, relocate stale anchors, authenticate collaborators, or parse TeX or Quarto.

## Prepare the inputs

Keep four regular files in a trusted local directory: the frozen base, the edited local copy, the edited collaborator copy, and a UTF-8 JSON proposal plan. Record the SHA-256 hex digest of each **exact file** at review time and keep the four pins separately in a trusted review record. Pass those retained pins to the CLI. Do not refresh a mismatched pin from the current file to bypass the check. Line endings, BOMs, and JSON whitespace count toward the pins. Use a plan without a BOM.

In the plan, label each proposal `local` or `collaborator`. Give it a unique ID, a nonempty half-open `[start, end)` range of **zero-based UTF-8 byte offsets into the base**, the exact text `before`, and its replacement `after`. Offsets must be nonnegative safe integers written as integer tokens. IDs use up to 64 ASCII letters, digits, dots, underscores, or hyphens and start with a letter or digit. Duplicate JSON keys (including escaped spellings of the same key), duplicate IDs, extra fields, and empty or no-op anchors are rejected. Use `after: ""` for a deletion. To insert text into a nonempty base, replace adjacent anchor text with itself plus the new text; an insertion into an empty base is not supported.

For example, with base `moss slate` (no trailing newline), local copy `soft moss slate`, and collaborator copy `moss blue slate`:

```json
{
  "schemaVersion": 1,
  "proposals": [
    {"id":"soft-moss","origin":"local","start":0,"end":5,"before":"moss ","after":"soft moss "},
    {"id":"blue-slate","origin":"collaborator","start":5,"end":10,"before":"slate","after":"blue slate"}
  ]
}
```

An anchor that does not match at its stated offsets is reported as `unmatched`, even if the same text occurs elsewhere. For each origin, its matched proposals must be disjoint and must reconstruct the supplied edited copy byte for byte. Unmatched proposals do not contribute to reconstruction; a branch change left unexplained by the matched proposals blocks the preview. Cross-origin spans that intersect are reported as `overlaps`; adjacent spans are not overlaps.

## Inspect, then select

Run from the repository root with Node.js 22 or later. In this example, the four environment variables hold the independently retained lowercase SHA-256 pins:

```sh
script=skills/research-manuscript-drafting/scripts/check-frozen-edit-preview.mjs
node "$script" base.txt "$BASE_SHA" local.txt "$LOCAL_SHA" collaborator.txt "$COLLABORATOR_SHA" plan.json "$PLAN_SHA" --inspect

# If saving the preview, use fresh output names, never any of the input paths.
# Bash example; stdout is raw bytes, so avoid shells that re-encode native output.
(set -o noclobber; node "$script" base.txt "$BASE_SHA" local.txt "$LOCAL_SHA" collaborator.txt "$COLLABORATOR_SHA" plan.json "$PLAN_SHA" --preview soft-moss blue-slate > preview.txt)
```

`--inspect` writes a JSON report to stderr and nothing to stdout. `--preview` takes only the listed proposal IDs; no IDs explicitly previews an unchanged copy of the base. Leave both competitors unselected to keep the base span, or select one after review. If you select both, or select an unknown or unmatched ID, the entire selection is blocked: no draft bytes are written, even for otherwise valid selections. Duplicate selected IDs also block the preview. Overlaps and unmatched proposals remain visible even if they are not selected. A successful preview writes just the exact preview bytes to stdout; stderr holds the report and the preview SHA-256. Check the exit status: on failure the shell may still have created an empty output file.

Inputs and the combined preview are limited to 1 MiB each. The plan accepts at most 128 proposals and at most eight levels of JSON nesting. Paths must refer to trusted local storage; the checker does not establish whether a mounted filesystem or a parent directory resolves to remote storage.
