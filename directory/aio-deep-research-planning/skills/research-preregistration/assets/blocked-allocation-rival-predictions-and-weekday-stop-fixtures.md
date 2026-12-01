# Offline preregistration examples

These fictional puzzle-workflow fixtures are for checking a proposed protocol, not for assigning participants or authorizing a study. From the source checkout, run `node --test test/research-preregistration/assets/blocked-allocation-rival-predictions-and-weekday-stop-fixtures.test.mjs`. This is fixture-specific evidence, not a production validator or a preregistration receipt.

## Freeze a blocked allocation and separate the reviewer copy

Freeze the roster, seed, order and expected assignments before looking at scores. The ordering below is part of the fixture: two rooms, four tables per room, two puzzle cards per table. Shuffle each room with Fisher–Yates (descending indices); carry the state between rooms, updating it with `state = (16807 * state) % 2147483647` and swapping with index `state % (i + 1)`. Use the first half for A; record assignments in original roster order. The toy PRNG is for replay only, not secret or suitable for operational randomization.

```allocation-v1
{
  "seed": 1,
  "blocks": [{"id":"north","units":["T01","T02","T03","T04"]},{"id":"south","units":["T05","T06","T07","T08"]}],
  "cardsPerTable": 2,
  "assignmentUnit": "table",
  "analysisUnit": "table",
  "frozenArms": ["A","B","A","B","A","B","B","A"],
  "handoff": {"keeperRole":"allocation keeper","recipientRole":"blinded outcome reviewer","columns":["cardId","score"],"unmaskAfter":"scores locked"}
}
```

Keep the allocation, seed, and card-to-table crosswalk with the allocation keeper; send only opaque card IDs and scores to the blinded outcome reviewer before score lock. Do not disclose labels in the reviewer copy or accompanying report. Check actual access, identifiers, metadata and other possible side channels separately. A clean toy copy demonstrates a narrow projection, not real concealment. A change from the frozen sequence must be recorded separately as a deviation, not silently substituted. For an additive intercept + room + arm design, arm is estimable precisely when at least one room has both arms represented; balance is stricter and requires a 2:2 split in each room.

Average the two card scores per table. The fixture's precision rationale assumes independent tables and a common table-mean SD of 4 points; the balanced room-adjusted difference has assumed SE `4 * sqrt(1/4 + 1/4)` using four tables per arm. Treating the 16 cards as independent at the same nominal SD would instead yield a misleading SE of 2 points. This is an assumed precision illustration, not a power claim or empirical SD estimate.

## Compare two rival predictions on equal terms

Use the same contrast (variant minus control in puzzle score) and scoring rules for both rivals in each regime, with an equivalence band of ±1 point. For the toy result, call equality only if the entire interval falls inside that band; call direction only if the entire interval is strictly above or below it; otherwise call the result inconclusive, including an interval centered at zero that is too wide. An equal result under shared predictions cannot distinguish the rivals. Equality under divergent predictions favors neither; an inconclusive result names no winner either. Count each cohort once per regime for this same outcome and contrast; retain report IDs separately and flag inconsistent duplicates for reconciliation rather than choosing one.

```rivals-v1
{
  "rivals": ["layout-cue","ordering-cue"],
  "contrast": "variant-minus-control puzzle score",
  "equivalenceBand": [-1,1],
  "regimes": [
    {"id":"shared","condition":"cards already sorted","predictions":{"layout-cue":"equal","ordering-cue":"equal"}},
    {"id":"divergent","condition":"cards presented out of order","predictions":{"layout-cue":"positive","ordering-cue":"negative"}}
  ],
  "reports": [
    {"id":"summary","cohort":"toy-cohort-1","regime":"shared","interval":[-0.5,0.5]},
    {"id":"appendix","cohort":"toy-cohort-1","regime":"shared","interval":[-0.5,0.5]},
    {"id":"wide-result","cohort":"toy-cohort-2","regime":"divergent","interval":[-3,3]}
  ]
}
```

## Freeze a weekday-blocked comparison

For the fictional puzzle workflow, schedule separate sessions in the same morning window over two complete Monday-to-Friday cycles. Make each date a block of two session slots and randomize which slot receives each arm with the same toy replay algorithm. The only treatment change is the card layout. The primary denominator is all assigned sessions; a session without a solved puzzle by ten minutes contributes zero. Count a session with repeated help requests once toward the guardrail. Allow a guardrail hold at the end of a completed date block, but no early stop for apparent primary benefit. Evaluate the planned primary comparison only when all ten blocks are complete. Retain both outcome definitions even after a guardrail hold; the hold is not a primary finding. Changed factors, outcomes, timing or stop rules would require a separate deviation record, not a replacement of this plan.

```weekday-v1
{
  "firstMonday":"2030-04-01",
  "weeks":2,
  "windowUtc":"09:00–11:00",
  "seed":17,
  "factor":"layout",
  "arms":{"A":{"layout":"list","instructions":"fixed"},"B":{"layout":"grid","instructions":"fixed"}},
  "outcomes":{
    "primary":{"id":"solve-10m","measure":"Fraction of all assigned sessions solving within ten minutes"},
    "guardrail":{"id":"repeat-help","measure":"Cumulative number of assigned sessions requesting help at least twice"}
  },
  "earlyStop":{"reason":"guardrail","outcomeId":"repeat-help","atOrAbove":3,"look":"completed-date-block"}
}
```

For a separate independent-unit replay control, substitute standalone session IDs S01–S08 for the table IDs, with one row per session and the same two-block seed and ordering. The split-cluster counterexample remains specific to the table fixture. No participant, timing, access, or outcome observations are supplied by either example.
