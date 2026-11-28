---
name: research-study-screening
description: Apply versioned eligibility decisions to unique study records, retain pending decisions and produce reconciled selection counts for review.
---

# Screen a study worklist

Start from the reviewed eligibility protocol. Record duplicates and establish the unit being counted before assigning include, exclude, or pending. The reviewer records each reason and reopens conflicts rather than assigning an automatic verdict. Do not silently turn lack of access into an exclusion unless the reviewed protocol explicitly permits it.

Run `node scripts/screening-ledger.mjs DECISIONS > screening.json` for a normalized, single-stage worklist. The JSON input has `schemaVersion: 1`, `protocolRevision`, and distinct `records` with `id`, `decision`, and `reason`. Pending decisions remain explicit; a flow ledger appears only when all decisions are resolved. The helper checks counts and record consistency, not whether the decision or protocol is scientifically correct.
