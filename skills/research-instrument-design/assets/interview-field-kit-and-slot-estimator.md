# Synthetic interview field kit and estimator

Revision 1.0.0 · R16 instrument design. These examples concern fictional inventory cards and a desk layout, not experimental procedures. The decisions below exercise a synthetic fixture; none authorizes recruitment, recording, data collection or a pilot. Leave unobserved facts open.

## Interview guide: inventory-card handoff

Scope: people who completed an inventory-card handoff in the past seven days. Recruit with a neutral invitation; ask about role and recency before assigning a session. Track ineligible invitations separately, without soliciting interview responses. Include disagreement; do not treat the sample as representative.

| Minutes | Prompt or task | Facilitator cue |
| --- | --- | --- |
| 0–3 | Explain purpose, voluntary participation and right to skip/stop. Ask separately about recording and written notes. | Silence or uncertainty is not permission. If neither is permitted, do not collect evidence. Do not activate recording on a notes-only route. |
| 3–6 | When did you last hand off inventory cards? Where were you and what was your role? | Use the last specific instance, not a description of the usual process. |
| 6–15 | Walk me through that handoff from the first thing you noticed. What did you do next? | Ask for the trigger, action and what happened next. Do not fill gaps or praise an answer. |
| 15–22 | Tell me about a time it went differently. Where would this account not apply? | Keep dissent and limits, including successful cases with the existing workflow. |
| 22–25 | Read back the permitted summary, ask for corrections and close. | Keep allowed notes locatable, with provenance; place predictions and analyst speculation outside episode evidence. |

Do not ask “How much did you like the new card tray?” Replace it with “Think of your most recent inventory-card handoff in the last seven days. What happened from start to finish?” If recording is declined, retain only separately permitted written notes with a locator. If note permission is not affirmative or the locator is missing, the corresponding observation stays open. A proposed next test is not a finding.

## Estimator: nominal desk slots

For a usable straight length from 0 to 10 m inclusive, convert cm by dividing by 100 and report `floor(metres × 4)` nominal 25 cm slots. Width, gaps, edge clearances and fit tolerances are not modeled; use only for ideal equal-width slots. Inputs must be finite numbers with an explicit `m` or `cm` unit. A negative input is not applicable, not zero. No contact details are needed.

## Synthetic fixture, revision 1

```json
{
  "participants": [
    {"id":"P1","eligible":true,"recruited":true,"recording":false,"notes":true},
    {"id":"P2","eligible":true,"recruited":true,"recording":false,"notes":true},
    {"id":"P3","eligible":false,"recruited":false}
  ],
  "notes": [
    {"participant":"P1","medium":"note","locator":"notes@1/P1#1","kind":"episode","trigger":"The card pile mixed two queues at Monday's handoff.","action":"Moved this delivery's cards into a separate tray.","text":"Reported using a separate tray at Monday's handoff."},
    {"participant":"P2","medium":"note","locator":"notes@1/P2#1","kind":"episode","stance":"dissent","trigger":"Only one queue was present at Tuesday's handoff.","action":"Kept the cards in the existing pile.","text":"Reported no need for a second tray with one queue."},
    {"participant":"P1","medium":"note","locator":"notes@1/P1#2","kind":"commitment","text":"Said they would use the tray next week."},
    {"participant":"P2","medium":"note","locator":"notes@1/P2#2","kind":"speculation","text":"Guessed that beginners might prefer trays."}
  ],
  "nextTest":{"question":"In a tabletop replay, does a separate tray help distinguish mixed queues compared with a single pile?","scope":"mixed queues; single-queue comparison retained","evidence":["notes@1/P1#1","notes@1/P2#1"]},
  "lengths":[{"value":2.75,"unit":"m"},{"value":275,"unit":"cm"},{"value":-1,"unit":"m"}],
  "objectives":[
    {"id":"routing","purpose":"Understand how cards are routed by queue.","case":"At your last handoff, how did you tell which queue a card belonged to?","contrary":"Can you recall a handoff where that cue did not help? What did you do?","limits":"Which cues did you see yourself, and what couldn't you tell?"},
    {"id":"reconciliation","purpose":"Understand how card counts are reconciled.","case":"At your last count check, what did you compare?","contrary":"Tell me about a check where the counts did not match. What happened?","limits":"Which count can you verify from that check, and what remains uncertain?"}
  ],
  "codingPilot":{
    "excerpts":[
      {"id":"R1","objective":"routing","locator":"notes@1/P1#1","text":"I moved the cards into another tray on Monday."},
      {"id":"R2","objective":"routing","locator":"notes@1/P2#2","text":"I guess beginners might prefer trays."},
      {"id":"C1","objective":"reconciliation","text":"I compared the two card counts on my last shift."},
      {"id":"C2","objective":"reconciliation","text":"Maybe shifts after mine skip the count."}
    ],
    "sheets":[
      {"coder":"mock-A","labels":{"R1":"reported knowledge","R2":"speculation","C1":"reported knowledge","C2":"speculation"}},
      {"coder":"mock-B","labels":{"C2":"speculation","R2":"speculation","C1":"reported knowledge","R1":"reported knowledge"}}
    ]
  },
  "group":{
    "members":[{"id":"G1","recording":true},{"id":"G2","recording":true}],
    "segments":[
      {"id":"00:01","speaker":"G1","state":"heard","text":"The cards arrived on Friday."},
      {"id":"00:05","state":"inaudible"}
    ],
    "feedback":[{"segment":"00:01","participant":"G1","replacement":"The cards arrived on Thursday.","decision":"use","reason":"Speaker corrected the day in the validation readback."}]
  },
  "switchReview":{
    "timeline":[
      {"order":1,"event":"P1 reported that two queues were mixed before moving the cards.","locator":"notes@1/P1#1"},
      {"order":2,"event":"P1 reported moving one delivery's cards to a separate tray.","locator":"notes@1/P1#1"}
    ],
    "possibleMotivations":[
      {"role":"push","hypothesis":"Mixing queues may have made the pile harder to use."},
      {"role":"pull","hypothesis":"A separate tray may have made the delivery easier to locate."},
      {"role":"competing","hypothesis":"The tray may simply have been the closest free surface."}
    ],
    "questions":[
      {"question":"What did you notice just before moving the cards?","evidence":["notes@1/P1#1"]},
      {"question":"What differed when you left the cards in one pile?","evidence":["notes@1/P2#1"]},
      {"question":"Why do beginners prefer trays?","evidence":["notes@1/P2#2"]},
      {"question":"Why was the tray the closest free surface?","evidence":[]}
    ]
  }
}
```

Expected: both in-scope participants contribute written episode accounts. P2's dissent narrows the follow-up; the future commitment and guess do not support it. The estimator returns 11 slots for each valid length and a negative-length rejection for the third.

## Expert probes, group readback and switch timeline

Use the objective rows as a prompt menu, not a script to read in full. Pilot the coding rule against both objectives: first-person accounts of specific completed actions are *reported knowledge*, not independently verified; guesses are *speculation*; unclear or mixed excerpts stay open until separated or clarified. Two fictional coding sheets illustrate the review procedure, not a human pilot or a reliability estimate. C1 and C2 are constructed rubric examples, not locatable interview records.

For the separate group scenario, check recording permission for every member before using the transcript; otherwise withhold it. Read back audible passages only. Retain the verbatim original and any separately identified correction; log who supplied the correction, whether it was used and why. Use `[inaudible]` for a gap without attempting to recover missing words. The corrected working version does not overwrite the original. A pending or unverified correction is not incorporated.

Keep the reported before/after sequence separate from three motive hypotheses: push away from the earlier workflow, pull toward the new one, and a plausible competing reason. The order of two reported events does not establish why one followed the other. Advance neutral follow-up questions only when they link to permitted episode locators; hold those sourced only to speculation or without a locator. Preserve the contrary case when designing a comparison.

From the repository root, run `node --test test/research-instrument-design/scripts/check-interview-field-kit-and-slot-estimator.test.mjs`.
