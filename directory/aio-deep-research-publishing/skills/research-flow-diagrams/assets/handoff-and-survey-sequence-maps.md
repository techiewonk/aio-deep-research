# Map handoffs and mock survey messages

Use the existing serial-flow helper for counts. This companion applies the same reviewed-record and documented-order rule to a different input: ordered events and messages. It does not use event counts as a proxy for delay or route a multi-lane process through the serial count checker.

Import `mapHandoffs`, `mapSurvey`, or `checkSurveyRows` from `skills/research-flow-diagrams/scripts/check-handoff-and-survey-sequence-maps.mjs`. These functions operate on supplied objects and throw on invalid input. Keep the unchanged input alongside derived rows; use the rows as an editable lane map without dropping source steps.

## Handoffs and wait ranking

Supply `{ schemaVersion: 1, cases }` with up to 24 uniquely named `{ id, events }` cases and up to 120 events per case. Each event has a `type` and a nonnegative integer `minute` on the same fixture clock. Preserve input order, even at equal minutes; do not sort a broken log into apparent validity.

- `start` begins active work. `handoff` ends work and opens a wait in the destination lane until `receive`. Supply `stage` and `owner` at `start` and `handoff`; use `null` for unknown ownership.
- `rework` begins repeated work from active work; `resume` returns to active work. Either work state can end at `finish` or `handoff`.
- Use `lanes` for spans and disjoint per-case totals. Review `flags` for unknown owners before interpreting `rankedWaits`. That list ranks individual destination-lane waits by duration, not active review or rework; ties keep input order. A wait with an unknown owner remains a measured delay, not an assignment of responsibility. Invalid or unfinished sequences produce no ranking.

## Mock consent and survey sequence

Supply `{ schemaVersion: 1, messages }`. Give each message a `type` and `certainty` (`known` or `uncertain`). The supported mock order is `ask-consent`, `give-consent`, optional `clarify`, `prompt`, `response`, `transfer`, and `record`. Only `clarify` and `transfer` can be uncertain. `transfer` also needs an explicit `owner` (use `null` if unknown) and `impact` (`none noted`, `possible follow-up delay`, or `unknown`). The row's destination is not a substitute for its owner.

Use `rows` to show sender, receiver, lane, visibility, and certainty in order. Show `participantImpacts` separately from internal lane rows, keyed by step; an owner flag does not establish actual participant impact. `checkSurveyRows(trace, submittedRows)` rejects omitted steps and altered, reordered, or certainty-upgraded rows against the original trace. A response or record before the mock consent message is rejected.

The shared fixture uses fictional administrative handoffs and survey messages. Its minutes and consent are data for local logic checks, not observed timing, human consent, or authorization. Replay from the checkout root:

```sh
node --test test/research-flow-diagrams/scripts/check-handoff-and-survey-sequence-maps.test.mjs
```
