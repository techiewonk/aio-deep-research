---
name: research-viva-preparation
description: Prepare an evidence-linked defense. Return a traceable artifact, not a completion claim without evidence.
---

# Prepare an evidence-linked defense

## Required inputs

Thesis revision, program expectations, key claims and reviewer concerns. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Create questions against strongest assumptions and alternatives.
2. rehearse answers with evidence locators.
3. distinguish unknowns from weaknesses.
4. record corrections separately.

## Check a timed defense brief

Freeze the thesis, proposed deck, speaker notes, and supporting evidence. Assign speaking time per slide before rehearsal. Treat numerical and empirical slides as evidence slides, and do not script a precise result from an unreviewed image or an uncertain extraction. Verify the original slide at the intended reading size.

Pipe a permitted local UTF-8 JSON worklist into `node scripts/check-defense-brief.mjs`. Use `kind: "defense-brief-worklist"`, `schemaVersion: 1`, `thesisSha256`, `deckSha256`, and `budgetSeconds` for speaking time (exclude Q&A). Each `claims` row records `id`, `thesisSha256`, `evidenceSha256`, and `status` (`verified` or `unresolved`). Each `slides` row records `id`, `kind` (`evidence` or `orientation`), `notesSha256`, integer `speechSeconds`, `references` with `claimId` and `evidenceSha256`, and `visual`. Use `visual: null` for no visual; otherwise supply `exportSha256` and a declared `review` with `status: "checked"`, `exportSha256`, and `deckSha256` once verified.

A passing receipt checks the supplied links and budget, not what the notes actually say or whether the slides render correctly. Rehearse with the exact deck, record fixes or time overruns, and rerun against changed revisions.

Use the [timed Beamer backup exercise](references.md#timed-beamer-backup-evidence) to keep Q&A slides outside the speaking budget and bind result frames to exact thesis passages. The PDF replay checks extracted text, not visual layout or rehearsal.

Use the [sourced slide footer proof](references.md#sourced-slide-footer-proof) to check figure revision and footer clipping separately in the exact local render.

## Handoff

Defense brief and evidence-linked question list. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Answers point to the correct thesis versions and do not make stronger claims under pressure. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
