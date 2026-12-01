---
name: research-ethics-and-data-governance
description: Record ethics and data governance decisions. Return a traceable artifact, not a completion claim without evidence.
---

# Record ethics and data governance decisions

## Required inputs

Study scope, affected people or records, institutional rules and proposed uses. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Identify responsible authority and exact approval status.
2. bound access, transfers, retention and release.
3. record unanswered consent or licensing questions.
4. block affected activity if required permission is absent.

- [Check a revised agreement](references.md#agreement-revision-sharing-hold): exact internal-analysis permission is distinct from external sharing, which stays blocked on a stale review or missing exhibit.
- [Check declared dataset-use scope](references.md#held-dataset-use-authorization): keep an unresolved source separate from an allowed source and block only affected combinations.
- [Check access review freshness](references.md#held-access-review-freshness): stale export and self-review are not independent current evidence of revocation.

## Review a proposed de-identification handoff

Keep raw records, identifiers, and linkage keys in the approved restricted environment. Give the review workflow only permitted metadata, synthetic examples, and redacted findings; do not paste raw rows into prompts, logs, or tickets. Have the authorized data steward review the exact input, transformation plan, output, permitted recipients and use, and residual risks before transfer.

Check indirect identifiers and combinations, free text, timestamps, and attached metadata in addition to direct identifiers. Treat any separately held linkage key as restricted; never bundle it with an export. Reopen the review if the input, rules, recipients, or output revision changes. A removed ID column or passing script does not establish de-identification or confer permission to share. See the [synthetic handoff case](references.md#deidentification-handoff).

## Check declared recipient and use scope locally

Use the [synthetic handoff fixture](assets/data-scope-handoff.json) to exercise the checker from the repository root. In Git Bash, run:

```sh
node skills/research-ethics-and-data-governance/scripts/check-data-scope.mjs < skills/research-ethics-and-data-governance/assets/data-scope-handoff.json
```

The checker accepts one version 1 UTF-8 JSON record on stdin (16 KiB maximum, no duplicate keys or extra fields). Use only synthetic opaque IDs and revision tokens, never names, addresses, raw records, linkage keys, or evidence contents. The proposal must name at least one recipient. Each recipient list holds up to 32 unique IDs. `decision` is either one declared steward decision or `null` if absent; the caller supplies `checkedAt` in UTC (`YYYY-MM-DDTHH:MM:SSZ`). The decision's declared `validFrom` is inclusive and `expiresAt` is exclusive.

The proposed artifact and transformation IDs and revisions, and intended use ID, must match exactly and case-sensitively. Every proposed recipient ID must be among the declared authorized IDs; the proposal need not include all of them. If underlying inputs or rules change, use new revisions and obtain a fresh steward decision. Missing, denied, stale, expired, not-yet-effective, or out-of-scope declarations block the handoff. The receipt gives blocker reasons and, where present, references for the declared decision, owner, evidence, and steward reason. Its SHA-256 identifies the submitted JSON bytes only, not any artifact or evidence.

Exit `0` means `declared-scope-match`, not permission to transfer. Exit `1` means `blocked`, with a receipt; exit `2` means malformed input, with no receipt. The tool neither authorizes nor transfers anything. It does not verify the underlying bytes, real-world identities, authority, consent, revocation, evidence contents, or de-identification. Keep the transfer separate and refer unresolved findings to the steward.

## Handoff

Data-management and approval record. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

The record names who decided what for which revision and does not grant unrecorded permission. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional held-record replays

- [held governance evidence](references.md#held-governance-evidence)

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
