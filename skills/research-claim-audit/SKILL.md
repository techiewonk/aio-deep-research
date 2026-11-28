---
name: research-claim-audit
description: Check a manuscript claim against exact source locators, result values, uncertainty, and permitted scope; use before clearing a claim or revising its supporting evidence.
---

# Audit a research claim

Record the exact claim text and document revision, then locate the cited passage or result row. Check direction, magnitude, units, comparison, sample and limits. Classify statements as supported, overstated, contradicted or not verifiable. Keep each finding open until the revised claim has been checked against exact source evidence.

For the paired synthetic pilot only, `node scripts/paired-claim.mjs RESULTS-LEDGER` emits a canonical descriptive claim record. Recheck an existing record with `node scripts/paired-claim.mjs RESULTS-LEDGER CLAIM-RECORD`. This check verifies a constrained record, not semantic entailment of arbitrary prose or approval of scientific conclusions.
