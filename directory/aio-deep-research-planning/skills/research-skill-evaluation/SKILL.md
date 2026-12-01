---
name: research-skill-evaluation
description: Evaluate a proposed skill change against a baseline. Return a traceable artifact, not a completion claim without evidence.
---

# Evaluate a proposed skill change against a baseline

## Required inputs

Pin versions, model or runtime, fixtures, budget and grading rubric. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Separate intended and unwanted activation from task quality.
2. compare matched tasks against a no-skill or prior baseline.
3. report misses, false positives, cost and variance.

## Check graders before relying on their scores

Extract failure categories from permitted, redacted traces or synthetic cases. Prefer deterministic checks when the required artifact or calculation can be verified directly. For interpretive grades, request independent human labels and retain disagreements; do not use the proposed judge to label its own validation set.

Separate rubric development cases from a held-out set. Freeze the rubric, judge, inputs, and grading settings before scoring held-out cases. Report missed failures and false alarms by category; aggregate agreement can hide a critical blind spot. Keep unsupported categories with the human reviewer or mark them unverified. If the rubric or judge changes after validation, use fresh held-out cases before relying on its scores. See the [synthetic grader review](references.md#grader-calibration).

## Handoff

Versioned evaluation record and promotion recommendation. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A claimed improvement is supported at matched quality, and untested hosts are not implied. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
