---
name: research-theory-mapping
description: Map a theory, mechanism or contribution model. Return a traceable artifact, not a completion claim without evidence.
---

# Map a theory, mechanism or contribution model

## Required inputs

Question, relevant theories, assumptions and known counterexamples. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Define each construct, its scope, and how it relates to an observable or proof obligation. Leave unresolved constructs open for theory or measurement work.
2. State each account's mechanism or premises and its assumptions. Compare rival predictions for the same observable under the same conditions, not predictions for different measures or windows.
3. If both accounts predict the observed result, mark that result **non-discriminating** between them. Do not select a winner or call either theory validated. Record the source revision, exact locator, and what the evidence cannot establish.
4. Propose a contrast under which the accounts predict different outcomes for a shared observable. State what would count against each account under its assumptions. If no contrast can be specified, mark the accounts as not yet distinguishable rather than inventing a prediction.

Use the [necessity and sufficiency toy contrast](references.md#necessity-sufficiency-contrast) to separate removal from isolated addition. If a comparison changes another factor, leave the conclusion unknown.

## Handoff to R13 (`research-hypothesis-formulation`)

Pass the theory or argument map, each rival's assumptions and predictions, the observed result and its disposition, and the limits of the evidence. Separate observations from proposed contrasts. R13 uses those contrasts to formulate hypotheses, propositions, or proof obligations; the handoff neither validates a theory nor approves or executes a study.

## Local worked example

[`assets/conceptual-model-example.json`](assets/conceptual-model-example.json) is a synthetic card-sorting comparison. Both accounts predict the recorded completion-time category, but they predict different categories when a checklist is unavailable and prior practice is held fixed. To check the record from this skill directory:

```powershell
Get-Content -Raw assets/conceptual-model-example.json | node scripts/check-conceptual-model-handoff.mjs
```

The checker accepts version 1 of this narrow JSON format: two accounts, one matching synthetic observation, and one proposed contrast with distinct coded outcomes. It outputs an R13 handoff tied to the SHA-256 of the stdin bytes. It checks record structure and exact coded agreement, not the meaning of prose, truth of evidence, plausibility of the accounts, or viability of the proposed contrast. Use the method above for cases outside this format.

## Acceptance check

Each rival is linked to its prediction and assumptions; a shared observed outcome is explicitly non-discriminating. The R13 handoff retains both rivals and the evidence limits and labels the contrast as unperformed or not yet specified. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
