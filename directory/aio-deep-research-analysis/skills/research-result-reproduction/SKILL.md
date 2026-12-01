---
name: research-result-reproduction
description: Reproduce a recorded research result independently. Return a traceable artifact, not a completion claim without evidence.
---

# Reproduce a recorded research result independently

## Required inputs

Exact result revision, approved inputs, procedures or command, and comparison criteria. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Plan a fresh pass and fix metric definitions, roles, units, and tolerances before seeing the rerun results.
2. Compare the recorded code, input set, procedure (including command and configuration), environment, and evaluation identities. For each changed identity, record the exact substitution and why it was necessary. Unknown identities are not matches. Evidence-only review is not a rerun.
3. Compare every required metric. Retain missing measurements, context mismatches, and failures alongside passing checks.
4. When two run records are available, use `node scripts/check-reproduction.mjs WORKLIST.json` from this bundle to generate a local comparison receipt. Read the receipt status, not just the exit code: both exact and substituted matches return zero.

### Worklist format

Use `kind: "reproduction-worklist"` and `schemaVersion: 1`. Supply `reference` and `rerun` objects, each with a distinct `id`, an `identities` object, and a `metrics` array. The identities object has exactly five keys: `code`, `inputs`, `procedure`, `environment`, and `evaluation`. Each value is a SHA-256 digest of the corresponding frozen record or `null` if unknown. Use the same manifest format for both runs in each dimension.

Each metric row has `id`, `definitionRevision`, `unit`, `role` (`proxy`, `downstream`, or `descriptive`), and a finite numeric `value`. The nonempty `criteria` array uses the same fields except `absoluteTolerance` replaces `value`. Use `substitutions: []` if none occurred; otherwise include one row per changed dimension with `dimension`, `referenceSha256`, `rerunSha256`, and `reason`.

A `recorded-exact-match` means the declared identities match and all specified metrics are within tolerance; it does not mean byte-identical results, verified record authorship, or independent execution. Keep evidence-only reviews separate from this worklist.

## Handoff

Per-result reproduction receipt with provenance and limitations. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Unverified access or a successful process exit alone cannot establish reproduction. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
