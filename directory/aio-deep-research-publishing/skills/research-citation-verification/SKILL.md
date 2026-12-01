---
name: research-citation-verification
description: Check citation identity and passage support. Return a traceable artifact, not a completion claim without evidence.
---

# Check citation identity and passage support

## Required inputs

Manuscript revision, reference list, exact source copies or permitted excerpts. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Resolve identifiers, versions and editorial notices.
2. check what the actual passage supports.
3. distinguish existence from entailment.
4. mark inaccessible evidence and narrow unsupported claims.

## Reconcile recorded editorial-notice lookups

Before relying on a citation, check the exact version against the required sources. Record the lookup date and evidence digest; preserve previous notices and review their implications even if a later source is silent. Do not treat failed, ambiguous, or unavailable lookups as findings of no notice.

Pipe a local UTF-8 JSON worklist into `node scripts/check-editorial-notices.mjs` from this bundle. Use `kind: "editorial-notice-worklist"`, `schemaVersion: 1`, `bibliographySha256`, `notBefore` and `asOf` (inclusive ISO dates), and distinct `requiredSources` IDs. Each `references` row has `id`, `revisionSha256`, and `checks`. A check records `source`, `checkedOn`, `matchedRevisionSha256`, `evidenceSha256` (use `null` for unavailable digests), and `result`: `no-notice-recorded`, `retraction`, `correction`, `expression-of-concern`, `failed`, or `ambiguous`.

`recorded-checks-clear` only means the required declared checks are current and report no notice. Review recorded notices and unresolved lookups before clearing affected citations. This helper does not search providers, prove notice absence, or verify passage support.

The [held jurisdiction replay](references.md#held-jurisdiction-identity) keeps similarly cited fictional opinions separate by jurisdiction and binds the related docket to its exact held evidence. It does not provide legal advice.

## Handoff

Citation audit with exact locators and support dispositions. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A real identifier cannot pass if the cited passage does not support the claim. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
