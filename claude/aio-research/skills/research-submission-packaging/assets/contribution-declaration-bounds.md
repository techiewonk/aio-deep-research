# Check contribution and declaration records for a frozen candidate

Use this standalone replay to distinguish a missing declaration, an unconfirmed role, a disputed role, and a stale record. These are separate findings; a reported signature for one author or an earlier revision satisfies neither another author's requirement nor the current requirement. This exercise uses three fictional contributors and a fictional venue. Its `reported-signed` entries are test labels, not signatures.

From the repository root, run `node --test test/research-submission-packaging/scripts/check-contribution-declaration-bounds.test.mjs`. The test uses only Node's standard library and the adjacent checker; it does not run the submission workflow or source tools.

## Local record format

`checkContributionDeclarationBounds({ candidate, checklist, ledger, pins })` accepts three UTF-8 buffers and the separately retained SHA-256 values `pins.candidate`, `pins.checklist`, and `pins.ledger`. Each buffer is `JSON.stringify(record, null, 2)` plus one LF, without a BOM, and at most 64 KiB. Each record uses `schemaVersion: 1` and the corresponding `kind`:

| Kind | Fields |
| --- | --- |
| `contribution-candidate` | `revision`, `manuscriptSha256` and `authors` (`id`, `revision`, `roles` for each author). Roles are supplied, not generated. |
| `contribution-venue-checklist` | `venue`, `revision`, and `requiredDeclarations`. Each listed declaration applies to every listed author in this schema. |
| `contribution-declaration-ledger` | `contributions` and `declarations` arrays. Each row gives `author`, `authorRevision`, `id` (role or declaration), `candidateSha256`, `checklistSha256`, `state`, and `evidenceSha256`. |

Use lowercase ASCII letters, digits and hyphens for identifiers (1–64 characters, starting with a letter or digit). Each array and each expected author-by-item matrix is limited to 64 entries. A supplied row must match one expected author and item, without duplicates. A contribution state is `reported-confirmed`, `unconfirmed` or `disputed`; a declaration state is `reported-signed`, `unconfirmed` or `disputed`. Supply an evidence digest for every row except `unconfirmed`, where it may be `null`. Omit a missing row; don't replace an absence with a passing placeholder.

Freeze the candidate inventory and applicable venue checklist before review, then retain the ledger and all three pins. For a new candidate or checklist, keep the old ledger and pins as historical evidence. Do not edit old bindings or refresh a pin to make a changed record pass. Record fresh observations only after checking the current revision; preserve unresolved disputes and route them to the designated people.

The checker throws on invalid input or pin mismatch. It reports each expected row as missing, stale, or in its supplied current state. A stale row still shows the old reported state and lists the mismatched bindings (`candidate`, `checklist`, `author`). `recorded-current` means only that all expected rows have the right bindings and reported states. The checker does not read the manuscript or underlying evidence bytes, verify a signature or author identity, establish the applicability or completeness of venue rules, decide attribution or author order, or authorize release. `release` is always `withheld`.

## Acceptance comparisons

Compare the declaration with the supplied records at the exact scope and revision: keep the author or subject, item or activity, applicable candidate and policy/checklist revision, and any recorded reviewer and disposition together. For manuscript assistance, use the author-declared activity and exact span; do not infer how text was written. Keep omissions and claims without matching accountable records separate. A recorded reviewer, disposition or reported signature does not certify the declaration or establish author assent.

The replay keeps three distinct failure modes separate:

| Scenario | Observation |
| --- | --- |
| Missing and stale declarations | A has a reported declaration, B lacks the same declaration, and A's older record is stale on the revised candidate. No form is generated. |
| Unconfirmed and disputed roles | The three CRediT role entries preserve the subject and evidence digest or absence; B stays unconfirmed and C stays disputed. No attribution or ordering is decided. |
| Venue checklist revision | The fictional checklist revision alone makes all five prior declaration rows stale; B's omission remains missing. This is not a claim about a real venue. |

On `paper-2`, the newly recorded fictional contribution observations still show B as unconfirmed and C as disputed. A's `paper-1` reported signature is stale, and release remains withheld without any proxy attestation. An otherwise complete fixture also checks that a single stale record prevents `recorded-current`.

The independently retained pins for the synthetic original (`paper-1`, `venue-1`) are literal constants in the focused test. Separate boundary checks cover pin mismatch after a byte edit, noncanonical serialization, a duplicate record, a mismatched author revision, and a record attached to an unexpected author/role pair.
