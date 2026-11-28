---
name: research-data-preparation
description: Prepare an analysis-ready dataset with exact lineage. Return a traceable artifact, not a completion claim without evidence.
---

# Prepare an analysis-ready dataset with exact lineage

## Required inputs

Raw input revision, data dictionary, transformation code and approved exclusions. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Keep raw data unchanged.
2. apply versioned transformations.
3. record units, missingness and exclusions.
4. check row counts and joins.
5. bind prepared outputs to raw input digests.

## Handoff

Prepared dataset, dictionary and transformation record. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Rerun preserves row identity and transformations; every exclusion is accounted for. If the check fails, return to the stage that owns the source artifact and keep the finding open.
