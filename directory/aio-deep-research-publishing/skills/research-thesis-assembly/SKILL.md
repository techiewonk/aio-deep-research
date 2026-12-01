---
name: research-thesis-assembly
description: Assemble a coherent thesis from versioned work. Return a traceable artifact, not a completion claim without evidence.
---

# Assemble a coherent thesis from versioned work

## Required inputs

Program requirements, chapter drafts, study records and confirmed decisions. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Map each chapter to the overall argument and identify its source revisions and program requirements.
2. Freeze the submitted draft and evidence. For each shared result, compare the declared chapter occurrences to the same reviewed ledger entry; record the chapter locator, source locator, observed and expected values, and both revisions.
3. Distinguish original and reused material. Route discrepancies to the owner of the affected chapter or result; do not silently rewrite either source.
4. Bind each recorded committee finding to the exact submitted draft and source revisions. If either changes, preserve the prior finding as history and require fresh review before closure. A matching count after correction is not committee closure.

## Handoff

Thesis map, versioned draft and committee record. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Cross-chapter conclusions agree with reviewed evidence and open questions remain explicit. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Synthetic local handoff

| Chapter and locator | Role | Stated count |
| --- | --- | --- |
| [Chapter 1](assets/synthetic-inventory-chapter.md#L5), line 5 | Describes the inventory | 12 |
| [Chapter 2](assets/synthetic-synthesis-chapter.md#L5), line 5 | Reuses the inventory in the synthesis | 14 |

The [shared result ledger](assets/synthetic-result-ledger.json) records 12 at `/results/inventory-count/count`. Chapter 1's declared count matches. Return Chapter 2 to its author with the exact discrepancy (`14` versus `12`). The [synthetic committee record](assets/synthetic-committee-record.json) records `contradicts` against Chapter 2's count on the submitted snapshot. The draft revision hashes the JSON-encoded ordered pairs of chapter filename and SHA-256 of raw chapter bytes; the source revision hashes the raw ledger bytes. A change to either revision makes the original review stale, not resolved.

From the repository root, run `node --test test/research-thesis-assembly/thesis-assembly-handoff.test.mjs`. This example links two existing claim-audit checks: `check-reported-values.mjs` for the explicitly mapped lines and `claim-coverage.mjs` for the version-bound review. The checks compare declared values and recorded judgments only. They do not recalculate results, discover other claims, assess the full thesis or program requirements, authenticate committee authority, submit a draft, or generate or compile a thesis.

## Additional local fixture replays

See the [synthetic fixture index](assets/verified-fragment-fixtures.md) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
