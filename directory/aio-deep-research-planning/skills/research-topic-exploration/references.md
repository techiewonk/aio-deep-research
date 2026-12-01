# research-topic-exploration references

Worked examples and method guides for the research-topic-exploration skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="bounded-exploration-dossier"></a>

## Bounded exploration dossier

Use this R02 companion when the shortlist alone cannot explain what was compared, where evidence is missing, or which questions are ready for idea development. Work only from permitted, held records and already recorded decisions; this guide does not run queries, retrieve papers, or approve work. Reuse the [shortlist source pins](SKILL.md), the [held search receipt](../research-scholarly-search/references.md#concept-grid-discovery-and-channel-signal-replay), and the [retrieval ledger](../research-paper-retrieval/SKILL.md). The dossier adds planning joins and decisions, not another search, extraction, or ranking system. The examples below are synthetic.

### Link possible writing angles to evidence

For each angle record `angleId`, a bounded claim, question ID, evidence pointers, remaining checks, and status. For a supported angle, take an exact passage from a checked local copy of the primary record; preserve its source ID, revision, locator, quotation, and a sentence explaining what the passage supports and what it does not. Compare the quotation to the pinned text before assigning `supported-in-dossier`. An angle's claim must differ substantively from the other angles; new phrasing on the same claim does not count. When all you have is a snippet, record it as a lead, link the separate attempt and its failure reason, and keep the angle `provisional`; an unattempted retrieval remains unattempted. Never use a snippet as primary support or fill a missing passage from memory.

For example, in a held paper-puzzle inventory, local record `H1@r1`, line 2, reads “The large-print set was replenished twice.” It supports a queue-maintenance angle, not a claim that large print improved accuracy. Held layout card `H2@r1`, line 4, reads “The map version used symbols at each turning point.” It supports a cue-placement angle, not a claim about performance. The catalogue snippet for `H3@r1` mentions large margins; keep that third angle provisional, linked to attempt `R3` (copy unavailable in the held set), with no primary passage. In an actual dossier use exact snapshot digests rather than the toy revision labels.

### Compare fields and freeze the next worklist

Use the same definitions and bounded decision rule for each candidate. Record **opportunity** as the plausible contribution, **barrier** as an entry obstacle, **maturity** as the development stage, **activity** as observed work within a named scope/window (not a global competition rating), and **tractability** as the ability to do the proposed work under current limits. Every non-unknown cell needs a held pointer and a rationale; `unknown` requires the missing evidence and never becomes a zero, low score, or tacit disadvantage. Do not silently rank an unknown. Keep the candidate rows and decision separate.

Example with each `L` reference pointing to a separate held planning note (line locators in parentheses):

| Field | Opportunity | Barrier | Maturity | Activity | Tractability |
| --- | --- | --- | --- | --- | --- |
| Print cues | Compare cue placements (L1:1) | One-color stock (L1:2) | Prototypes held (L1:3) | Two revisions this month (L1:4) | Matched sheets held (L1:5) |
| Route cards | Compare symbol placement (L2:1) | Permission pending (L2:2) | Draft only (L2:3) | One revision this month (L2:4) | Unknown: no matched cards recorded |
| Foldouts | Compare fold order (L3:1) | Large sheet required (L3:2) | One prototype (L3:3) | Three revisions this month (L3:4) | Required sheet unavailable (L3:5) |

Before review, set a query cap and decision rule. For this local replay, choose what can enter a matched comparison with materials held today. Of three query slots, two prior attempts were recorded; leave the third unused because another catalogue query could clarify route-card maturity but cannot supply matched copies or change the inventory and permissions in this decision snapshot. Record the spent and remaining budget, contemplated query, expected information, and why it cannot change the bounded choice. If it could change the decision but the budget is exhausted, record the uncertainty or defer instead of claiming saturation.

Keep two versioned records. Freeze each revision in the dossier and pin exact bytes in a real handoff:

- **Field register:** Rows have a stable field ID, definition, category, evidence pointers and review status (`proposed`, `approved`, `merged`, or `unresolved`). Keep a decision history with reviewer, decision, reason and exact register revision. A merged row retains the original definition and points to the surviving field; only merge after review of the meanings. An uncertain category retains its note and is not promoted by default.
- **Search worklist:** Each row names the approved subtopic (ID and reviewed revision), pinned field-register revision, canonical field IDs, planned search scope, and depth target. Before handoff resolve every field against that exact revision; reject missing, merged, unresolved or proposed references and preserve their reasons in the register. Re-review changed definitions before rebinding; do not edit an older worklist in place.

For example, `register@2` preserves `cue-location` (approved), `placement` (merged into `cue-location` after a reviewer found both measured physical location), and `cue-timing` (unresolved: could mean position in a sequence or elapsed time). The newly proposed subtopic `margin-cues@1` stays outside the worklist until separately approved. After approval, `worklist@3` points to `margin-cues@1`, `register@2` and `[cue-location]` only. It does not erase the alias or resolve the timing question.

### Record depth and coverage separately

For each approved subtopic pin the target in its worklist revision before interpreting results. Add one ledger row with subtopic revision, criterion and numeric target, distinct qualifying records, held search-attempt IDs and states, observed depth, stop reason, and remaining scope. Count against the declared eligibility and identity rules, not raw hits. Reaching a target records sufficient depth for this plan, not exhaustive coverage; ending below target with incomplete coverage is different from ending after all authorized branches in the plan were tried.

| Subtopic | Target and observed | Stop | Remaining scope |
| --- | --- | --- | --- |
| Placement | Two checked distinct records; P1 and P2 | Target met (Q1 held) | Outside sources not assessed |
| Lookup | Three checked distinct records; K1 | Partial (Q2 partial; archive export cut short) | Missing segment and two qualifying records |
| Folding | Two checked distinct records; F1 | Recorded plan spent (Q3–Q4 complete, no further eligible records) | One record short; other indexes out of scope |

For a coverage map, declare the axes, exact allowed values, eligibility/compatibility rules, finite search plan per compatible cell (including relevant aliases), and evidence-quality rules. Keep one row per coordinate, including excluded coordinates, and attach the pointers that justify its state. Use `occupied` with one or more eligible records (assign a quality grade, even if weak); `excluded` with a named compatibility rule; `unsearched` with a reason and no recorded attempt; `incomplete` if the plan was only partly completed and there is no eligible occupant; and `searched-empty` only if every planned check for the cell is recorded complete with no eligible occupant. An occupied cell may still have incomplete search coverage; keep attempt status separately. A bounded empty cell is not evidence of a literature-wide gap.

For a two-method/two-setting example, a placement cue in a booklet is occupied by `P1`; a fold cue on a flat card is excluded by the no-fold rule; booklet fold cues remain unsearched because their checks were queued; placement cues on flat cards are searched-empty once the recorded placement and alias checks there are complete with no qualifying record. Do not count an exclusion as an eligible cell.

In a six-eligible-cell replay, three initially have eligible records. The fourth, `layout × leaflet`, looks empty until the held alias check for “panel arrangement” identifies an eligible occupant; update the map revision and remove this cell from the gap list. In the new map four cells are occupied (including one graded weak), one remains empty after its full plan, and another has no completed search. Give two reports of the same study one reviewed identity in their cell; record both report IDs and mark the dependence. Report four occupied out of six eligible, not four strong studies or six completed searches. Carry forward only the bounded searched-empty cell as a gap candidate. For instance, the retained empty cell `fold-order × take-home` used a single-sheet eligibility rule. Relax that one rule to permit a booklet and replay the separately held check `Q-relaxed`: it returns one eligible fold-order booklet (`F2`, line 3, describes the fold sequence). Record `searched-empty → occupied` in the relaxed map, keep the single-sheet map unchanged, and do not carry the relaxed cell forward as a gap. Without a separate held check, mark the retest pending rather than reusing the old empty result. Do not relax access, ethics or other fixed constraints.

### Interpret activity within coverage

For a time comparison, fix the held index scope, eligibility rules, deduplication unit and comparable windows. Record the matching and all eligible distinct document counts for each observed window, with representative record pins and reasons those records illustrate the topic. Report both count and share (`matches / eligible`); a zero denominator or missing window gives unknown share, not zero. Keep expected-but-absent indexes in the coverage note rather than including them in the denominator. If index, eligibility or deduplication changes between windows, show the separate observations without calling the difference a trend.

Example: a held puzzle bulletin has 2 of 10 matching records in May and 4 of 40 in June: two more records, but share falls from 20% to 10% (−10 percentage points). Pin representative May record `B7@r1`, which describes a turn symbol, and June record `B21@r2`, which describes a clue layout. The second planned index is unobserved; the comparison covers only the bulletin, not the field as a whole.

### Confirm scope before idea development

Keep one revisioned brief with motivation, proposed direction, distinct primary and secondary question rows, key works and access outcomes, current constraint-card revisions, depth checkpoint references, and the approved local retrieval worklist revision or a note that none is approved. Maintain direction and per-question confirmations separately; record who confirmed the exact row revision, evidence/worklist scope and applicable constraint revisions. Evidence access is not permission. Present provisional and blocked questions alongside confirmed ones, with reasons and next checks. Use the declared project language for the brief and decisions; keep stable IDs and quotations as held.

When a constraint changes, append a card revision with the decision and reason. Follow exact dependency links from that card to directions, questions, key works, depth checkpoints and worklist rows. Reopen affected confirmations only and retain the previous decisions in history. Do not advance an item if the current direction or item revision lacks its own explicit confirmation, applicable constraints have changed, or a required access/evidence prerequisite still blocks it. Give the idea-development handoff only the eligible question IDs and revisions. Keep all excluded rows and their reasons in the brief.

For a Spanish-language synthetic project, record `dir@1` as confirmed: «Mejorar las pistas de un rompecabezas en papel». `p@1`, «¿Dónde se busca la primera pista?», is confirmed separately and relies on the held inventory. `s@1`, «¿Qué cambia tras un giro incorrecto?», remains provisional: its follow-up notes were not supplied. The inventory key work is held; the follow-up key work has a recorded access limit and no checked text. If the follow-up access card changes, reopen the secondary row and only the worklist/checkpoint rows that depend on it. Keep the primary's confirmation if its evidence and constraints did not change. Hand off `p@1` only; retain `s@1` with «Pendiente: no se han facilitado las notas de seguimiento ni se ha confirmado esta pregunta». Confirming the direction or changing the access card does not confirm `s@1`.

### Replay a bounded exploration plan

Use `buildExplorationPlan(input)` from [`check-bounded-exploration-plan.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-topic-exploration/scripts/check-bounded-exploration-plan.mjs) to turn held R02 inputs into planning records. Use the decisions above as inputs. The read-only operation adds no external actions: it reads only its arguments and does not write files. See the shared acceptance fixtures in the source checkout (`node --test test/research-topic-exploration/scripts/check-bounded-exploration-plan.test.mjs`) for complete fictional inputs.

Pass `records` plus any of the sections below. The result has the same section names. `depth` also needs `review`. Pass reviewed judgments as data: the operation checks record bindings and computes the resulting state, not whether the judgments are scientifically correct.

- **`angles: { angles, retrievals }`** — Each supported angle carries a distinct claim, a rationale, and passage pins `{ id, revision, line, quote }` into held `records`. Lines are one-indexed and the whole line must match. A snippet lead uses `{ id, revision }` and `retrievalId`; the recorded failed attempt must refer to that same source revision and give a reason. The lead remains provisional.
- **`landscape: { reports, budget, grid, attempts, nextQuery }`** — Give each field an `assessments` entry for opportunity, barrier, maturity, activity, and tractability. Each entry needs a reason; without a passage citation its value is unknown. The decision selects a unique field with evidenced `ready-now` tractability, not the highest numerical score. The next-query record supplies its query, expected information, dimensions it `mayUpdate`, and a reason. The choice is invariant only if one field is selected and the proposed query cannot update tractability; the result also reports used and remaining query slots.
- **`review: { register, worklist, subtopics }`** — Pin the worklist to the exact register revision. Keep field definitions and their review records, including merge targets and unresolved reasons. Bind only approved canonical field IDs to approved subtopic revisions. Each worklist item carries the planned scope, eligibility criterion, and positive depth quota.
- **`depth: [{ itemId, grid, attempts, qualifications, remainingScope }]`** — Supply one held search replay per approved worklist item. A qualification pins a returned record by `index` and `nativeId` and supplies its reviewed `studyId` and reason. Multiple reports of one qualifying study count once. The ledger distinguishes a met quota, a partial search below quota, and a completed recorded plan below quota. None implies an exhaustive landscape.
- **`confirmation: { revision, language, motivation, direction, questions, constraints, evidence, confirmations }`** — Supply project text in its language; it is returned unchanged. The direction and each question pin their own `constraintIds` and `requiredEvidence`. Supply the current cards, marking an explicit access prohibition with `blocksAdvancement: true`; `previousRevision` can flag a change even on a provisional row. List recorded confirmations oldest first, binding each to the scope ID and revision plus its exact constraint and evidence pins. Reopening follows those scope links. Old decisions remain in history; the handoff includes only separately confirmed questions under a confirmed direction with no blocking dependencies.
- **`coverage: { base, aliasReplay?, retest? }`** — Supply a method-by-setting grid with one row per coordinate. Each eligible row declares a finite plan and any held, partial, or failed attempts. Each hit has an exact passage pin, a reviewed study identity, a quality grade and any attributes used by the eligibility assumptions. Only eligible coordinates count in the denominator. The map counts an occupied weak cell as occupied and preserves dependent reports without counting them as independent studies. A held alias check creates a new map revision; a separate retest relaxes one allowed attribute on a retained searched-empty cell, with new check IDs, without changing the prior maps.
- **`activity: { windows, expectedIndexes, index }`** — Provide two equal-duration, non-overlapping windows over the same held index, with denominators, counts, eligibility/deduplication labels, and exact representative passage pins. The brief reports count and percentage-point changes only for comparable windows. Missing indexes are reported as unobserved and are not included in the denominator.

The replay checks exact revisions and local consistency. It cannot establish that a paraphrased claim is substantively different, a search universe is complete, a supplied access decision is authorized, or a confirmation actually came from a reviewer. Those remain human or native-system checks.

<a id="frozen-ideation-pool-and-dissent"></a>

## Frozen ideation pool and dissent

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

<a id="puzzle-clue-exploration-record"></a>

## Puzzle clue exploration record

This is a first-party synthetic R02 example, not a literature claim, study result, or approval. Read it alongside the [frozen pool](#frozen-ideation-pool-and-dissent) and [toy choice](#selected-pilot-direction-trace) for the same paper-puzzle problem. The dossier below adds the pre-shortlist case, concept, constraint and evidence records. Treat the toy choice as a trace to a candidate, not authorization to implement it.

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

<a id="selected-pilot-direction-trace"></a>

## Selected pilot direction trace

Toy question: What changes clue use on the same paper puzzle? In the [frozen pool example](#frozen-ideation-pool-and-dissent), `ink` changes the intervention, `returns` changes the measurement, and `turn-shape` transfers a cue convention. Register all three, together with the other candidates, before any assessment. Keep the conventional baseline and both distinct alternatives in the history even after a choice.

1. Replay the whole frozen pool. Keep `ocean-lettering` and `extra-glances` as renamed duplicates, not untestable ideas. Keep `felt-echo` as untestable because it has no observation plan, not because it repeats a mechanism. Keep the `mono-spacing` veto separately from its assessment.
2. Record the toy choice separately from the assessment and discussion hold. In this example it names `returns` because it adds a separate endpoint without replacing total task time. The original hold remains a hold; neither a score nor the hold creates a selection. Bind the choice to the exact replay and exact variant, not its label or category alone.
3. Carry the selected variant's observation plan and both input records (`color-second` and `lookup-trace`) into the receipt. Keep the unresolved dissent: returns might reflect confusion as well as difficulty finding the clue. Selection does not resolve that objection.

```json
{
  "kind": "toy-pilot-choice",
  "replaySha256": "5e9b36f2b5d22475e314c2ac6dfa6695c0285056e88c69a4862d888c066619fe",
  "optionId": "returns",
  "optionSha256": "f4e8e0d83e7484d6e1551330a6702dcab6adbbdf1a3a63f27ba5655c6fb61c7c",
  "reason": "Keep total task time and add clue returns as a separate endpoint."
}
```

Import `checkSelectedPilotDirectionTrace(pool, choice)` from `scripts/check-selected-pilot-direction-trace.mjs` and pass the parsed JSON blocks from the frozen pool example and this page, respectively. This bounded checker requires the pinned first-party replay. The SHA-256 values cover the parsed objects serialized with `JSON.stringify` in field order, not the Markdown bytes. The receipt contains the full history, review and explicit selection, or the checker throws. The pins detect changes against this fixture; they do not authenticate a person or an approval. This is a synthetic trace only: no real direction is chosen, no authorization is granted, and no pilot is scheduled. It does not establish novelty or test whether the measure works.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Puzzle clue exploration record](#puzzle-clue-exploration-record)
- [Replay a bounded exploration plan](#replay-a-bounded-exploration-plan)
