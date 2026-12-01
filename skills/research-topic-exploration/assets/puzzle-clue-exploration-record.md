# Puzzle clue exploration record

This is a first-party synthetic R02 example, not a literature claim, study result, or approval. Read it alongside the [frozen pool](frozen-ideation-pool-and-dissent.md) and [toy choice](selected-pilot-direction-trace.md) for the same paper-puzzle problem. The dossier below adds the pre-shortlist case, concept, constraint and evidence records. Treat the toy choice as a trace to a candidate, not authorization to implement it.

- **Exceptions:** Retain a case only when a comparison and observed outcome support it. Ask about the shared enabling condition, without inferring causality from the cases.
- **Concept fan:** Move from the goal up to purposes and back down to methods. Keep an orphan method visible and out of the method set for those purposes.
- **Divergence:** Freeze the candidates before criticism. Keep fit and provisional novelty separate from identification and testability. Attach failed identification arguments to the exclusions they justify. A discussion hold or toy choice never satisfies the requirement for a separately authorized selection before implementation.
- **Constraints:** Keep fixed ethics requirements. Preserve a changeable-assumption reframe with its candidate and detection plan; the plan is unrun.
- **Evidence:** Preserve exact excerpt wording and locator from each synthetic paper snapshot. Normalize only the shared task context and contrast. Keep different uptake endpoints and their results in separate rows. Apparent disagreement under different endpoints is a signal, not a contradiction on a common measure. Record the missing matched comparison and link each direction to a signal, a small probe and a possible falsifier. No probe was run.

```json
{
  "exceptions": {
    "cases": [
      {"id":"dead-end-a","condition":"clue repeated at dead end","comparison":"start-only clue: 5 moves","outcome":"3 recovery moves"},
      {"id":"dead-end-b","condition":"clue repeated at dead end","comparison":"start-only clue: 4 moves","outcome":"2 recovery moves"},
      {"id":"dead-end-story","condition":"clue repeated at dead end","comparison":null,"outcome":null}
    ],
    "supports":["dead-end-a","dead-end-b"],
    "question":{"option":"after-error","condition":"clue repeated at dead end","scope":"first wrong turn on one matched paper puzzle","mechanism":"local repeat avoids searching back to the start","measure":"Moves to return to a valid path after a wrong turn","comparison":"Clue repeated at the dead end versus shown only at the start","prediction":"Fewer recovery moves with the local repeat"}
  },
  "fan": {
    "goal":{"id":"clue-use","label":"Improve access to relevant clues"},
    "purposes":[{"id":"lookup","parent":"clue-use","label":"Reduce lookup burden"},{"id":"navigation","parent":"clue-use","label":"Reduce navigation errors"}],
    "methods":[{"option":"ink","parent":"lookup"},{"option":"returns","parent":"lookup"},{"option":"turn-shape","parent":"navigation"}],
    "orphan":{"label":"Number the copies for inventory","parent":null,"serves":[],"reason":"Inventory numbers change neither clue lookup nor route guidance."}
  },
  "review": {
    "criteria":[{"key":"noveltyEstimate","meaning":"Departure from the conventional blue-ink idea"},{"key":"fit","meaning":"Usefulness for investigating clue use within one paper puzzle"},{"key":"identification","meaning":"Whether a declared contrast can distinguish the proposed mechanism from a rival"}],
    "failedIdentification":{"option":"felt-echo","argument":"Faster completion would identify the proposed mental echo.","rival":"Faster completion could instead reflect easier lookup.","missing":"No observable that could distinguish the proposed echo.","outcome":"untestable"},
    "implementationGate":{"requires":"separately-authorized-selection","toyChoiceSatisfies":false,"status":"blocked"}
  },
  "constraints":[
    {"id":"consent","kind":"ethics-fixed","assumption":"Record observations only with consent.","challenge":"Record observations without consent to avoid interrupting play.","decision":"reject","reason":"Consent remains required for observations.","option":null,"detection":null},
    {"id":"ink-only","kind":"changeable","seed":"mono-rule","assumption":"Assume the ink must change for clue use to improve.","challenge":"Keep ink fixed; group clues by step rather than interleaving them.","decision":"retain","reason":"Clue order can change while the wording and ink stay fixed.","option":"grouping","detection":{"measure":"Irrelevant clues opened before the next correct clue","comparison":"Step-grouped clues versus an interleaved list with identical text","prediction":"Fewer irrelevant clues opened with grouping"}}
  ],
  "papers":[
    {"id":"toy-paper-a","lines":["Synthetic note on blue clue inserts.","Uptake means opening the clue before a wrong turn. Blue inserts increased uptake versus black inserts."]},
    {"id":"toy-paper-b","lines":["Synthetic note on blue clue inserts.","Uptake means taking the correct branch after opening the clue. Blue inserts did not increase uptake versus black inserts."]}
  ],
  "crosswalk":[
    {"paper":"toy-paper-a","locator":"line:2","quote":"Uptake means opening the clue before a wrong turn. Blue inserts increased uptake versus black inserts.","comparable":{"task":"paper-puzzle","contrast":"blue-vs-black-inserts"},"definition":"opening the clue before a wrong turn","result":"Blue inserts increased uptake versus black inserts."},
    {"paper":"toy-paper-b","locator":"line:2","quote":"Uptake means taking the correct branch after opening the clue. Blue inserts did not increase uptake versus black inserts.","comparable":{"task":"paper-puzzle","contrast":"blue-vs-black-inserts"},"definition":"taking the correct branch after opening the clue","result":"Blue inserts did not increase uptake versus black inserts."}
  ],
  "definitionStatus":"disputed-not-pooled",
  "signals":[
    {"id":"endpoint-tension","kind":"disputed-effect","papers":["toy-paper-a","toy-paper-b"],"detail":"An increase in early opening does not establish an increase in correct branching after opening."},
    {"id":"matched-endpoints","kind":"absent-comparison","papers":["toy-paper-a","toy-paper-b"],"detail":"Neither excerpt supplies both endpoints for the same matched blue and black inserts with identical clue text and layout.","missingComparator":{"contrast":"blue-vs-black-inserts","heldFixed":["clue-text","layout"],"endpoints":["opening the clue before a wrong turn","taking the correct branch after opening the clue"]}}
  ],
  "directions":[
    {"id":"measure-both","signal":"endpoint-tension","design":"paired-endpoint-measurement","probe":"On one matched blue/black puzzle pair, tally both early openings and correct branches after opening.","prediction":"Only early opening improves with blue inserts.","falsifier":"Both endpoints improve with blue inserts under the matched contrast."},
    {"id":"arrange-by-step","signal":"matched-endpoints","design":"layout-intervention","option":"grouping","rationale":"The missing color comparison must hold layout fixed; vary layout separately to test a rival search explanation for divergence between the endpoints.","probe":"Hold ink fixed on one puzzle pair and vary grouping; tally early openings, correct branches and irrelevant opens separately.","prediction":"Grouping reduces irrelevant opens by narrowing the search.","falsifier":"Grouped clues produce at least as many irrelevant opens as interleaved clues with the same text and ink."}
  ]
}
```
