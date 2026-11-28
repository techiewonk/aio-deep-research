---
name: research-data-quality-audit
description: Audit dataset quality before inference. Return a traceable artifact, not a completion claim without evidence.
---

# Audit dataset quality before inference

## Required inputs

Prepared data, schema, transformation records and planned evaluation splits. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Check required fields, units, missingness, duplicates and join cardinality.
2. examine group, temporal and split leakage.
3. report effects on denominators.
4. stop affected analyses on material failures.

## Handoff

Data quality findings with affected outputs and closure checks. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A seeded duplicate, bad unit or leaked row is detected without claiming absent data are clean. If the check fails, return to the stage that owns the source artifact and keep the finding open.
