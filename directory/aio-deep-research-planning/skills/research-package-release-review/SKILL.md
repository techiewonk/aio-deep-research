---
name: research-package-release-review
description: Review the exact package before npm or host release. Return a traceable artifact, not a completion claim without evidence.
---

# Review the exact package before npm or host release

## Required inputs

Candidate tarball, source revision, CI evidence, notices and release authority. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Inspect file list and version consistency.
2. test offline install and both supported local plugin formats.
3. check notice and data exclusions.
4. require explicit owner authorization for any public release.

- [Review offline configuration precedence](references.md#redacted-config-precedence-replay): report located findings without capturing setting values or claiming activation.
- [Check workflow-document stewardship](references.md#workflow-document-stewardship): retain outdated links and missing owners as review findings, not reasons to archive silently.
- [Rehearse local recovery and waiver checks](references.md#local-recovery-waiver-evidence): hold an unowned step or unapproved waiver; a rehearsal does not perform a rollback.

## Handoff

Release readiness verdict and exact archive fingerprint. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A successful local build cannot authorize publishing, change Git history or stand in for live CI. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
