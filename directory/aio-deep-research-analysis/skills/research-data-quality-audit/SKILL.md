---
name: research-data-quality-audit
description: Audit dataset quality before inference. Use a bounded local CSV or NDJSON shape probe for missingness and type counts without printing row values, then verify the study-specific constraints separately.
---

# Audit dataset quality before inference

## Required inputs

Prepared data, schema, transformation records and planned evaluation splits. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Check required fields, units, missingness, duplicates and join cardinality.
2. examine group, temporal and split leakage.
3. report effects on denominators.
4. stop affected analyses on material failures.

## Reconcile declared join counts

Identify each input's unit of observation and validate key normalization and missing-key handling before counting. For a simple equality join with nonmissing keys and no post-join filter, collect one group count per key in the union of both inputs. Use opaque IDs, not personal identifiers. Compare the groups with independent input totals and verify the output row count separately. A correct total does not rule out wrong matches.

Pipe a permitted local UTF-8 JSON worklist into `node scripts/check-join-grain.mjs`. Use `kind: "join-grain-worklist"`, `schemaVersion: 1`, `leftSha256`, `rightSha256`, `outputSha256`, `join` (`inner` or `left`), `cardinality` (`one-to-one`, `many-to-one`, or `one-to-many`), `leftRows`, `rightRows`, `outputRows`, and `groups` with distinct `id` and nonnegative integer counts `left` and `right`. A zero group count means verified absence on that side, not an unknown count. The script flags input coverage, fan-out that violates the declared grain, and output count discrepancies without echoing group IDs. It reports predicted counts as decimal strings and does not query data or validate row contents.

## Handoff

Data quality findings with affected outputs and closure checks. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A seeded duplicate, bad unit or leaked row is detected without claiming absent data are clean. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Review ambiguous values without coercion

- [Profile a held delimited file](references.md#delimited-dialect): check delimiter and numeric/date evidence, preserve padded IDs as text, and keep unresolved sentinel tokens separate from blanks.
- [Check a declared numeric review interval](references.md#dataset-review-bounds): flag aggregate out-of-range counts without printing or removing row values. A flag prompts review, not a causal conclusion.

## Probe a bounded local file first

Run `node scripts/probe-data.mjs csv assets/synthetic-rows.csv`. Select `ndjson` for newline-delimited JSON objects. The helper accepts UTF-8 regular files up to 512 KiB, at most 1,000 data rows, and at most 64 fields. CSV requires a header. It rejects malformed or oversized inputs rather than returning a partial report that looks complete.

The JSON report contains row counts, field ordinals, null/blank/absent counts, and type counts. It reports no raw values or numeric ranges. Add `--show-fields` only when field names are safe to disclose; review even aggregate metadata before sharing it. CSV numbers and booleans are counted as number-like or boolean-like text, not valid typed data. Nested NDJSON objects are counted by outer type and are not expanded.

Use the recorded input digest to bind this first check to its exact file. The probe does not test units, duplicate identities, joins, or split leakage. Apply those checks separately before making a data-quality claim.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
