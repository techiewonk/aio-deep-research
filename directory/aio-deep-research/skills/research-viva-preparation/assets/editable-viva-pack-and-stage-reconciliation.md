# Offline viva slide pack

Use this exercise after freezing the thesis and preparing the evidence-linked defense brief. Start with the checkout commands below. The only built-in source is a fictional three-page paper record about sorting cards; its `reviewed` rows are exercise inputs, not evidence of any human review. No PDF extraction or conversion takes place.

```sh
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs deck > viva-deck.html
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs handout > viva-handout.html
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs notes > viva-private-notes.json
node skills/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.mjs > viva-seven-minute.tex
node --test test/research-viva-preparation/editable-viva-pack-and-stage-reconciliation.test.mjs
```

The first command returns a build receipt and a slide-to-page/locator/figure/caption index. The two HTML outputs are standalone editable text files, with no remote dependencies. Keep the speaker cue JSON separate from viewing files. Keep the editable plan as the source of truth: after changing it, rebuild the outputs and obtain a new receipt. The separate fixed seven-minute Beamer example remains useful for its thesis-linked cue and backup conventions; emitting TeX is not compiling it.

For the ordinary single-result, reviewed PNG deck path, reuse the checkout's build and verify commands instead. Run these in a writable exercise checkout with an unused output directory name:

```sh
node skills/research-deck-assembly/scripts/deck.mjs build skills/research-deck-assembly/assets/synthetic outline.json notes.json example-deck
node skills/research-deck-assembly/scripts/deck.mjs verify skills/research-deck-assembly/assets/synthetic outline.json notes.json example-deck
```

## Author and reconcile

1. Select claims by their exact page locator. Keep an unreviewed or unmapped claim out of the built deck and report its omission. Keep the result label, interval and unit intact. Compare a slide's selected figure revision with the figure in the fixed register and hash the supplied bytes before use. The figure may be reused, but an unlinked caption or missing figure bytes cannot clear preflight. On a block the CLI emits a receipt in `receipt` mode, exits nonzero, and emits no deck, handout or notes in those output modes. This is a failed preflight, not a failed render.
2. Keep the main route first, and keep unbudgeted Q&A slides in the backup section. Compare the total of main-route note durations to the target, not the number of slides or the duration of the appendix. These are planned seconds, not measured speech.
3. Reconcile a candidate receipt with the exact source, ordered IDs, evidence rows, note records, and generated files. For the staged slide, the handout must name the final stage and map it to the same caption. A current slide does not make a separately versioned note or an earlier export current.
4. Keep presentation readiness held. An emitted file is not an observed preview. Open the exact files offline to check stage controls with a keyboard, a narrow window and the final-stage fallback. For any PDF or PPTX deliverable, separately observe actual page/frame order, units, notes on reopen, and clipping at the intended size. Record observations against the exact files rather than carrying them forward from a prior export. This exercise performs no render, accessibility assessment, authorization check, upload or delivery.

## Fictional packet

`assetText` is inline, inert fixture content, not a file path. The six main slides plus one backup share the same page register. A future edit that adds an unsupported claim, removes figure bytes, or changes an interval should not silently pass. JSON page records are the input boundary; actual PDF ingest, PPTX round trip, and rendered layout review remain outside this exercise.

```json
{
  "revision": "paper-r2",
  "pages": [1, 2, 3],
  "claims": [
    {"id":"C1","page":1,"locator":"Scope paragraph 1","text":"The mock run uses index cards.","status":"reviewed","interval":null,"unit":null},
    {"id":"C2","page":2,"locator":"Table 1 row A","text":"Median sorting time: 12","status":"reviewed","interval":"10 to 14","unit":"seconds"},
    {"id":"C3","page":3,"locator":"Limitations paragraph 1","text":"The mock run excludes waiting time.","status":"reviewed","interval":null,"unit":null},
    {"id":"C4","page":3,"locator":"Discussion paragraph 2","text":"All future sorting runs are faster.","status":"unreviewed","interval":null,"unit":null}
  ],
  "captions": [
    {"id":"K1","page":2,"figure":"F1","text":"Card positions in the mock run."},
    {"id":"K2","page":3,"figure":"F2","text":"Unused reserve slot."}
  ],
  "figures": [
    {"id":"F1","revision":"r2","caption":"K1","assetText":"Slots: A occupied, B occupied."},
    {"id":"F2","revision":"r1","caption":"K2","assetText":"Reserve slot: empty."}
  ],
  "budgetSeconds": 480,
  "slides": [
    {"id":"S01","track":"main","title":"Scope","claim":"C1","seconds":60},
    {"id":"S02","track":"main","title":"Run result","claim":"C2","interval":"10 to 14","unit":"seconds","figure":{"id":"F1","revision":"r2"},"seconds":100},
    {"id":"S03","track":"main","title":"Card placement","claim":"C2","interval":"10 to 14","unit":"seconds","figure":{"id":"F1","revision":"r2"},"seconds":100,"stages":["No cards placed.","Card A placed.","Cards A and B placed."]},
    {"id":"S04","track":"main","title":"Reserve slot","claim":"C3","figure":{"id":"F2","revision":"r1"},"seconds":60},
    {"id":"S05","track":"main","title":"Scope limits","claim":"C3","seconds":90},
    {"id":"S06","track":"main","title":"Recap","claim":"C1","seconds":70},
    {"id":"B01","track":"backup","title":"Limits for Q and A","claim":"C3","seconds":null}
  ]
}
```
