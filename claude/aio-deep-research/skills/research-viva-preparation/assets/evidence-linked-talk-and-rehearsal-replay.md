# Evidence-linked talk and rehearsal checks

Use this follow-on to the owner’s timed defense brief when a talk has multiple exports, a short spoken script needs to preserve a caveat, or a rehearsal needs a passage-specific retest. Freeze the source registers, artifact revisions, and rehearsal observations before comparing them. The shared replay uses fictional archive records only.

## Held deck review

1. Reuse `scripts/check-defense-brief.mjs` for the evidence-linked defense brief and its declared timings. Use the timed Beamer backup exercise for the distinction between the main slot and Q&A. Do not add appendix speech time to the main total.
2. Give `reviewDeck` the ordered `source` manifest and the separately transcribed `exported` manifest. Rows identify a slide by `id`, `revision`, and `locator`; source rows also give `section`, `budgetSeconds`, and an optional `figureId`. Export rows supply `notes` with their own source triple and declared `seconds`, and a `figure` source triple when required. `expectedFigures` supplies the current revision and exact paper page/figure locator. Checking notes independently catches a current slide with stale notes. Checking the figure triple catches a stale figure or a declaration of the wrong crop page; it does not inspect image bytes.
3. Pass the exported PDF's digest as `pdfSha256` and, optionally, a report with `render.pdfSha256` and `render.findings` (`id`, `code`). Findings tied to another digest cannot be carried across. The helper prefixes imported issues with `reported-`. It always returns `held`, even for a manifest with no other issues. It does not read the PDF, confirm the reported issue, infer readability or accessibility, establish authorization, or mutate the submitted records.
4. For actual deck evidence, extract page order from the exact PDF, inspect the same revision at the intended size, and compare the rendered figure, title, caption and units with the source and notes. Keep observations tied to the PDF digest and slide ID. Check the editable source and the PDF separately; never infer one from the other. The toy declaration audit here does not complete any native deck or render requirement. The existing offline footer and clipped-equation proofs below exercise different fixed fixtures, not this deck.

## Short script and storyboard

For `checkScript`, prepare a ledger of audience-specific candidate lines. Each row carries `id`, `revision`, `locator`, `audience`, `measured`, an exact `interval` and `caveat`, and a full proposed `line`. The caller supplies `audience`, `limitSeconds`, `wordsPerMinute`, `safeArea` (a title character-count budget, not visual geometry), and ordered `beats` with `source`, `seconds`, `voice`, and `screen`. Choose an alternate opening, not both, for a single short cut. Longer poster variants can use different evidence beats; each must retain the restriction. This is a check on prewritten variants, not a generator of scientific prose.

The helper returns distinct voice and screen tracks. Voice lines must exactly match a current measured ledger row for the audience and contain the recorded interval and caveat; an unmeasured or rewritten line is withheld. `hold` blocks handoff, even when some valid voice lines are retained for repair. Timing checks look for both planned slot overrun and an estimate from the declared speaking rate. At 45 seconds a declared 58-second cut is held; a timed read-through remains separate. The character budget is a preflight prompt to inspect the real frame, not evidence of clipping. Ledger agreement does not establish scientific support.

## Rehearsal record

Rehearse with the owner’s evidence-linked questions. Give `recordRehearsal` a recorded `opening` (`passage`, `observedSeconds`, `limitSeconds`, `observationRef`), `answers` (`passage`, `quote`, `observedSeconds`, `observationRef`, `feedback`, `finding`) and `inferredInterests` (prompt text). Each passage has its own revision and locator. Copy the opening time from the timer record; do not substitute the planned time. For `finding: "overclaim"`, queue the exact passage revision and quote for retest and keep the corrections ledger separate. The supplied interests are always `speculative`, not evidence of examiner views. The replay checks handling of fictional recorded observations, not performance of a human rehearsal.

## Checkout replay

Run the shared packet acceptance from the checkout root:

```sh
node --test test/research-viva-preparation/evidence-linked-talk-and-rehearsal.test.mjs
```

For the existing offline proofs, use only explicitly selected preinstalled tools and fixed checkout fixtures. Run the sourced-footer proof with `AIO_SOURCED_SLIDE_PDFTOTEXT`, `AIO_SOURCED_SLIDE_PDFTOPPM`, and `AIO_SOURCED_SLIDE_SCRATCH` set to trusted absolute local paths. The Beamer clipped-equation proof uses `AIO_BEAMER_KPSEWHICH`, `AIO_BEAMER_PDFLATEX`, `AIO_BEAMER_BIBTEX`, `AIO_BEAMER_PDFTOTEXT`, and `AIO_BEAMER_PDFTOPPM` for its offline native stages.

```sh
node --test test/research-viva-preparation/assets/sourced-slide-footer-proof.test.mjs
node --test test/beamer-clipped-equation-proof.test.mjs
```

Unselected renderer stages are skipped, not passed. Do not substitute the declared findings in this packet for an observed native render or export, a human review, or approval to deliver.
