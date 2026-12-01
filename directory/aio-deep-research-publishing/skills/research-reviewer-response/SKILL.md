---
name: research-reviewer-response
description: Respond to external peer-review findings. Return a traceable artifact, not a completion claim without evidence.
---

# Respond to external peer-review findings

## Required inputs

Use only explicitly supplied, permitted reviewer records, the reviewed draft, the current candidate, author decisions and verification evidence. Do not retrieve private reviews. If an input or permission is missing, say what is blocked and what can still be checked safely.

## Method

1. Assign a stable ID to each material request. Keep those IDs across revisions; do not derive them from row order. Preserve disagreements as separate requests even when one edit addresses several.
2. Record an accepted change only when the candidate contains it. For a decline, preserve the request and record the reason and its supporting evidence. A decline is not a reviewer concession or an editorial decision. Route requests that change study claims back to evidence or analysis.
3. Verify the response matrix against the exact current candidate. Reverify if the candidate or the matrix changes, including changes to a decline rationale. Verify package contents separately and keep any open issues visible.

## Run the local handoff check

From this bundle, run `node scripts/check-reviewer-response-handoff.mjs PRIOR CANDIDATE COMMENT-LEDGER RESPONSE-MATRIX VERIFICATION` with five explicit regular files. `PRIOR` and `CANDIDATE` are distinct UTF-8 text revisions, at most 8 MiB each. Supply the following UTF-8 JSON records (at most 1 MiB each, all with `schemaVersion: 1` and the specified `kind`). Hash the exact file bytes, including line endings, using lowercase SHA-256 hex. Do not recompute a stale receipt's fields as a substitute for reverification.

| `kind` | Fields besides `schemaVersion` and `kind` |
| --- | --- |
| `reviewer-comment-ledger` | `priorSha256` and `comments`: rows with `id` and nonempty `request`. IDs use lowercase ASCII letters or digits followed by up to 95 letters, digits, dots, underscores, colons or hyphens. |
| `reviewer-response-matrix` | `ledgerSha256`, `candidateSha256` and `decisions`: one row per comment. An `accepted` row has `id`, `disposition`, `before`, `after`, `reply` and `evidenceSha256`. A `declined` row has `id`, `disposition`, `reason` and `evidenceSha256`. Replies and reasons must be nonempty. |
| `reviewer-response-verification` | `candidateSha256`, `responseSha256` (the matrix file digest), `result` (`passed`, `failed` or `incomplete`) and `evidenceSha256`. |

For an accepted edit, `before` and `after` are different, nonblank, exact whole lines. The old line must occur once in the prior draft and not in the candidate; the new line must occur once in the candidate and not in the prior draft. Use manual verification when that narrow check cannot express the edit. An `evidenceSha256` of `null` means evidence was not recorded and blocks the handoff. A non-null digest is only a declaration. Keep evidence and the author’s rationale in the authorized local workspace; the checker reads no evidence files and does not print the request or response prose.

## Handoff and acceptance check

Keep the ledger, response matrix (including declined requests), exact revisions, verification receipt and unresolved issues together. `handoff-records-current` means the supplied revision links, literal edits and declared receipt agree. It does not establish evidence quality, meaning or location of the edit, reviewer identity, ledger completeness or package readiness. A stale response pointing to the superseded draft, an unaddressed comment or a missing current receipt blocks this check; return it to the stage that owns the relevant artifact. Submission permission is not assessed, and this helper cannot submit or publish anything.

## Additional local fixture replays

See [revision intake and venue packet replays](references.md#revision-intake-and-venue-packet-replays) for the base lifecycle checks, the separate two-round packet, and their limits.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
