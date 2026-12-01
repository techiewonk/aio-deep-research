---
name: research-post-publication-monitoring
description: Triage post-publication reports against exact source revisions. Keep unconfirmed issues open and hand off confirmed numeric discrepancies as proposed corrections, not posted notices.
---

# Monitor a publication and its research artifacts

## Required inputs

Start with a dated monitoring ledger, the exact publication revision and claim locator, and the prior and current evidence snapshots. Record the sources covered and the review window. If a report lacks confirmation, leave it open; do not treat absence of confirmation as evidence that the report is false.

## Method

1. Pin the prior evidence to the published revision and record the lineage to the current evidence. Keep both snapshots unchanged so a later reviewer can reconstruct the comparison.
2. Bind each confirmed observation to the exact current evidence digest and locator. Check that the published claim and source count refer to the same metric and unit. Hold mismatched, stale, or out-of-window records open.
3. Propose a correction only if the recorded confirmation passes those checks and the two comparable numeric values differ. Carry the report ID, publication ID and revision, claim ID and locator, both evidence revision IDs, digests and locators, and the two values into correction assessment. Do not treat the proposal as a finding closure, an approval, or a notice.

## Local synthetic exercise

From the repository root, run this with Node.js 22+ in a shell supporting input redirection (for example, `cmd.exe` or Bash):

```sh
node skills/research-post-publication-monitoring/scripts/check-correction-handoff.mjs < skills/research-post-publication-monitoring/assets/synthetic-monitoring-ledger.json
```

Use the [bundled ledger](assets/synthetic-monitoring-ledger.json) as the input contract. The two embedded evidence strings are the exact UTF-8 snapshots; hash the strings without parsing and reserializing them. The ledger pins the prior digest, the current snapshot names the prior digest it replaces, and a confirmation names the current digest and exact source locator. Locators name positions in the synthetic claim and source records; the checker matches them against the snapshots rather than resolving a live document. This exercise accepts canonical decimal strings for nonnegative integer counts of up to 15 digits; it does not compare rates, rounded decimals or changed metrics or units.

The [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-post-publication-monitoring/scripts/check-correction-handoff.mjs) sends comparable counts from confirmed reports to the existing `research-claim-audit` reported-values checker. In this fixture `C1` changes from 40 to 38 and yields one proposed-only correction. `C2` also has different counts but lacks a recorded confirmation, so it stays open and yields no correction. Save the ledger with the handoff: the handoff records the ledger digest and both revision pointers, while the ledger retains the exact evidence bytes. Exit zero means a handoff was generated, not that its open reports were cleared; invalid inputs yield no handoff.

## Acceptance and limits

Verify that each proposal resolves to one exact published claim and both evidence revisions, and that unconfirmed reports are retained without a proposal. If a record fails a linkage or comparability check, keep the report open and return it to the source owner. The exercise checks supplied synthetic records only; it does not authenticate sources, establish that a snapshot is the latest available, imply exhaustive coverage, perform live monitoring, assess publication permission, or post notices.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
