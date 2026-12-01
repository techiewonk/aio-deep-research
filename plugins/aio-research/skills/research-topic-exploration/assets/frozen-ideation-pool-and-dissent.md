# Frozen ideation pool and dissent

Freeze the exact generation record before recording any fit or novelty estimates. In the toy example, three contributions all suggest adding color to a paper puzzle clue. The stalled premise is that changing the ink is the only way to improve clue use. The alternatives vary an intervention, a measurement, or a transfer assumption. They are hypothetical, not findings.

1. Give each contribution an ID. For each alternative, record a distinct label, a declared mechanism pair (operation and pathway), and the generation move and its input IDs. For a detection plan, state what you would measure, what you would compare, and the predicted result. Use `null` if no detection plan is available. Record the old and replacement assumptions on an inversion.
2. Freeze the ordered `seed` and `option` events, including options expected to be excluded. Use `poolDigest(events)` from `scripts/check-frozen-ideation-pool-and-dissent.mjs` to generate the freeze event's SHA-256. Keep the original snapshot or pin the digest independently; a recomputed digest alone cannot authenticate when a freeze happened. Do not edit or reorder the generation fields when replaying an existing pin.
3. Record assessments after the freeze. An exact match of the declared mechanism pair is a duplicate, even across rounds or labels; give it a reason, not a new score. Score fit and *provisional* novelty separately (0–3) for other options. A high novelty estimate does not override a missing detection plan.
4. Retain the scope owner's veto and the reviewer's unresolved dissent as separate records. The recorder can hold an eligible, non-vetoed option for discussion and show its lineage, not approve or schedule a pilot. The checker returns the objections and actor limits; a hold does not settle them.

Use Node.js to import `checkFrozenIdeationPool(record)` from `scripts/check-frozen-ideation-pool-and-dissent.mjs`. Pass the parsed example below. It returns a replay receipt or throws on inconsistent records. The checker verifies exact declared identity and event order only, not semantic mechanism equivalence, validity of an experiment, genuine novelty, or the truth of timestamps or roles outside the toy record. There is no ranking or scheduling action.

```json
{
  "actors": [
    {"id":"alex","role":"contributor"}, {"id":"beck","role":"contributor"}, {"id":"casey","role":"contributor"},
    {"id":"dev","role":"facilitator"}, {"id":"ellis","role":"reviewer"}, {"id":"finn","role":"scope-owner"}, {"id":"gray","role":"recorder"}
  ],
  "events": [
    {"kind":"seed","actor":"alex","id":"color-first","idea":"Print clues in blue ink.","field":"print-layout"},
    {"kind":"seed","actor":"beck","id":"color-second","idea":"Use blue lettering for clues.","field":"print-layout"},
    {"kind":"seed","actor":"casey","id":"color-third","idea":"Make the cue text blue.","field":"print-layout"},
    {"kind":"seed","actor":"alex","id":"lookup-trace","idea":"Count returns to a clue to separate noticing from using it.","field":"process-measurement"},
    {"kind":"seed","actor":"beck","id":"route-shape","idea":"A neighborhood map can mark a turn by shape rather than color.","field":"wayfinding"},
    {"kind":"seed","actor":"casey","id":"mono-rule","idea":"Assume the ink must change for clue use to improve.","field":"print-layout"},
    {"kind":"option","actor":"alex","id":"ink","label":"Blue clue text","category":"intervention","mechanism":["add-blue-ink","visual-salience"],"lineage":{"move":"baseline","inputs":["color-first","color-second","color-third"]},"round":1,"observable":{"measure":"Clue lookup time","comparison":"Blue versus black ink on matched sheets","prediction":"Faster clue lookup with blue ink"}},
    {"kind":"option","actor":"beck","id":"returns","label":"Clue returns as a separate endpoint","category":"measurement","mechanism":["count-revisits","lookup-burden"],"lineage":{"move":"recombine","inputs":["color-second","lookup-trace"]},"round":1,"observable":{"measure":"Number of returns after first reading","comparison":"Blue versus black ink with total task time recorded separately","prediction":"Fewer returns with blue ink even when total task time is unchanged"}},
    {"kind":"option","actor":"casey","id":"turn-shape","label":"Transfer turn shapes to puzzle clues","category":"transfer","mechanism":["mark-clue-with-turn-shape","route-guidance"],"lineage":{"move":"recombine","inputs":["color-third","route-shape"]},"round":1,"observable":{"measure":"Wrong branching choices","comparison":"Turn-shaped indicators versus plain bullets","prediction":"Fewer wrong branches with turn shapes"}},
    {"kind":"option","actor":"casey","id":"mono-spacing","label":"Fixed ink, adjustable spacing","category":"intervention","mechanism":["change-clue-spacing","visual-separation"],"lineage":{"move":"invert-constraint","inputs":["mono-rule"]},"round":1,"observable":{"measure":"Skipped clues","comparison":"Wide versus narrow spacing with black ink in both","prediction":"Fewer skipped clues with wider spacing"},"inversion":{"assumption":"Ink must change for clue use to improve","replacement":"Hold ink fixed and let spacing change"}},
    {"kind":"option","actor":"beck","id":"after-error","label":"Reframe as recovery after a wrong move","category":"intervention","mechanism":["repeat-clue-at-dead-end","error-recovery"],"lineage":{"move":"reframe","inputs":["mono-rule","lookup-trace"]},"round":2,"observable":{"measure":"Moves to return to a valid path after a wrong turn","comparison":"Clue repeated at the dead end versus shown only at the start","prediction":"Fewer recovery moves with the local repeat"}},
    {"kind":"option","actor":"casey","id":"grouping","label":"Reframe as finding the next relevant clue","category":"intervention","mechanism":["group-clues-by-step","search-narrowing"],"lineage":{"move":"reframe","inputs":["mono-rule","route-shape"]},"round":2,"observable":{"measure":"Irrelevant clues opened before the next correct clue","comparison":"Step-grouped clues versus an interleaved list with identical text","prediction":"Fewer irrelevant clues opened with grouping"}},
    {"kind":"option","actor":"alex","id":"ocean-lettering","label":"Ocean-colored cue lettering","category":"intervention","mechanism":["add-blue-ink","visual-salience"],"lineage":{"move":"restate","inputs":["color-third"]},"round":2,"observable":{"measure":"Clue lookup time","comparison":"Blue versus black ink on matched sheets","prediction":"Faster clue lookup with blue ink"}},
    {"kind":"option","actor":"beck","id":"extra-glances","label":"Extra glances index","category":"measurement","mechanism":["count-revisits","lookup-burden"],"lineage":{"move":"restate","inputs":["lookup-trace","color-first"]},"round":2,"observable":{"measure":"Number of returns after first reading","comparison":"Blue versus black ink with total task time recorded separately","prediction":"Fewer returns with blue ink even when total task time is unchanged"}},
    {"kind":"option","actor":"casey","id":"felt-echo","label":"Clue recognition via an undetectable mental echo","category":"transfer","mechanism":["invoke-echo","unobservable-recognition"],"lineage":{"move":"recombine","inputs":["mono-rule","lookup-trace"]},"round":2,"observable":null},
    {"kind":"freeze","actor":"dev","sha256":"3ced3abc011652fb1c5d6c37dc54ff52c3311251c3bd7ee07947b7d8bb02dc59"},
    {"kind":"assess","actor":"ellis","option":"ink","reason":"Usable baseline, little departure from the seeds.","noveltyEstimate":0,"fit":3,"outcome":"eligible"},
    {"kind":"assess","actor":"ellis","option":"returns","reason":"Provides a separate endpoint for the same question.","noveltyEstimate":2,"fit":3,"outcome":"eligible"},
    {"kind":"assess","actor":"ellis","option":"turn-shape","reason":"Different declared pathway, but branch errors need an extra tally.","noveltyEstimate":2,"fit":2,"outcome":"eligible"},
    {"kind":"assess","actor":"ellis","option":"mono-spacing","reason":"Has a direct comparison with ink held fixed.","noveltyEstimate":1,"fit":2,"outcome":"eligible"},
    {"kind":"assess","actor":"ellis","option":"after-error","reason":"Can measure recovery, but only after a wrong turn.","noveltyEstimate":1,"fit":2,"outcome":"eligible"},
    {"kind":"assess","actor":"ellis","option":"grouping","reason":"Can tally irrelevant opens, but grouping changes the layout.","noveltyEstimate":1,"fit":2,"outcome":"eligible"},
    {"kind":"assess","actor":"ellis","option":"ocean-lettering","reason":"Same blue ink and salience pathway as ink.","noveltyEstimate":null,"fit":null,"outcome":"duplicate"},
    {"kind":"assess","actor":"ellis","option":"extra-glances","reason":"Same revisit count and lookup pathway as returns.","noveltyEstimate":null,"fit":null,"outcome":"duplicate"},
    {"kind":"assess","actor":"ellis","option":"felt-echo","reason":"No observable that could distinguish the proposed echo.","noveltyEstimate":3,"fit":1,"outcome":"untestable"},
    {"kind":"veto","actor":"finn","option":"mono-spacing","reason":"The existing toy sheet size is locked for this review."},
    {"kind":"dissent","actor":"ellis","option":"returns","reason":"Returns might reflect confusion as well as difficulty finding the clue."},
    {"kind":"hold","actor":"gray","option":"returns","reason":"Keep the separate endpoint for discussion; the confusion objection remains open."}
  ]
}
```
