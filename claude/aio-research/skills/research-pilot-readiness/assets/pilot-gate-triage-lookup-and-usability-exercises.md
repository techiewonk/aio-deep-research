# Offline pilot readiness exercises

All records here are fictional, revisioned fixtures. A pass queues another fixture for review; it never authorizes live work, eligibility decisions or participant contact. From the source checkout root run:

```sh
node --test test/research-pilot-readiness/scripts/check-evidence-linked-pilot-transition.test.mjs test/research-pilot-readiness/duplicate-triage-pilot-contract.test.mjs
```

## Evidence-linked gate (fragment 1)

The plan and each stage-1 result occupy one JSON line. Retain the result's exact line bytes (without Markdown fences or newline) in the transition receipt along with its SHA-256. The result ID includes the revision, and the field locator identifies the measurement used. Plan 1 applies to each result independently; stage 2 needs 1 additional compute-second in every example. This is fixture compute, not time observed in a live environment.

```json
{"id":"toy:gate-plan@1","coverage":{"unit":"percent","direction":"min","limit":90,"treatment":"veto","rationale":"A fixture missing more than one case in ten is too sparse for stage 2."},"error":{"unit":"ratio","direction":"max","limit":0.05,"treatment":"repair","rationale":"Above one wrong check in twenty, repair the fixture and rerun it."},"compute":{"unit":"compute-second","direction":"max","limit":12,"treatment":"veto","rationale":"Reserve enough of the fixed total allowance for the next fixture stage."}}
```

Coverage uses 0–100 percent points; error uses a 0–1 proportion. Do not auto-convert mislabeled values. The floor and ceilings are inclusive.

```json
{"id":"toy:floor@1","stage":1,"coverage":{"unit":"percent","value":89},"error":{"unit":"ratio","value":0.01},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:repair@1","stage":1,"coverage":{"unit":"percent","value":95},"error":{"unit":"ratio","value":0.06},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:missing@1","stage":1,"coverage":{"unit":"percent","value":95},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:edge@1","stage":1,"coverage":{"unit":"percent","value":90},"error":{"unit":"ratio","value":0.05},"compute":{"unit":"compute-second","value":11}}
```

```json
{"id":"toy:spent@1","stage":1,"coverage":{"unit":"percent","value":98},"error":{"unit":"ratio","value":0.02},"compute":{"unit":"compute-second","value":12}}
```

Original checks: floor failure blocks even with good error results; four seeds route to stop, repair/retest, collect missing evidence, and queue for review respectively. The separate spent result passes both quality checks, but the stage-2 request would take cumulative usage to 13/12; block on `compute` and retain `toy:spent@1` verbatim. The consolidated replay checks the four dispositions together and the cumulative overrun independently. If multiple checks block, retain all findings; the next action follows veto, repair, then insufficient evidence in that order.

## Duplicate triage boundary (both fragments)

The existing offline duplicate-triage exercise separately confirms a true duplicate (P1) and corrects a title-only match (P2); P3 remains unresolved. It retains the original suggestion and the mock correction, with no merge path. Use this for the **consolidated** triage criterion only. An observed researcher correcting an eligibility suggestion and a resulting revision or retention decision are still open; a mock screener cannot supply that observation.

## Passage lookup proposal (fragment 2)

Prototype one local interaction: find the exact passage supporting a claim and return its document revision and paragraph. Use plain text and a local fixture rather than integrating with a citation manager. The seeded trace represents a person returning the right document but the wrong paragraph. After appropriate approval, ask researchers to walk through a recent lookup and where it broke down; use those interviews to confirm or revise the goal and threshold before handoff. No interviews have been conducted for this exercise. Automated citation generation and unattended merges are out of scope before prototype review. A correct fixture lookup is not prototype approval.

```json
{"id":"toy:lookup@1","interviewStatus":"unobserved","struggle":{"locator":"toy:lookup@1#/struggle","note":"Mock lookup returned the correct document but the wrong paragraph."},"expected":{"document":"toy:field-notes@1","paragraph":3,"passage":"The markers were counted after the gate closed."},"maxSeconds":60,"nonGoals":["automated citation generation","unattended merges"]}
```

Run the exact lookup within 60 seconds without hints: score the document revision, paragraph and verbatim passage together. A right document with the wrong passage is a failure, even under the time limit. Record observed time and hints separately if this task is later run; this replay only checks seeded values.

## Usability evidence kit (fragment 2)

Use a goal prompt without naming the control or route. Wait for the attempted action; count an offered hint followed by completion as assisted, never unaided. Log each start once, including abandonment. Keep satisfaction on its own response denominator. Never optimize for consent: exiting is a valid choice. The exit spike is an investigation trigger, not evidence that privacy concern can be dismissed.

```json
{"id":"toy:consent@1","entered":10,"exited":6,"facilitatorNote":"Seeded note: the consent explanation text was unreadable.","hypotheses":[{"id":"readability","supports":["entered/exited","facilitatorNote"],"test":"Retest legibility of the same consent wording with larger text; check comprehension and ability to decline."},{"id":"privacy-concern","supports":["entered/exited"],"test":"Keep open; optionally ask why a person stopped without requiring an answer to exit."}]}
```

```json
{"id":"toy:stall@1","prompt":"Find when kit returns close tomorrow.","observations":[{"behavior":"Mock attempt stalled at the overview; no return hours located.","assistance":"Pointed to the schedule section after the stall.","severity":"blocks-required-task"}],"change":"Rename the schedule entry to Return hours."}
```

```json
{"id":"toy:satisfaction@1","prompt":"Find when kit returns close tomorrow.","required":true,"attempts":["unaided","assisted","assisted","assisted","assisted"],"ratings":[5,5,5,4],"observations":[{"behavior":"In four modeled attempts the schedule was found only after a hint.","assistance":"Pointed to the schedule section.","severity":"blocks-required-task"}],"change":"Rename the schedule entry to Return hours."}
```

```json
{"id":"toy:neutral-retest@1","prompt":"Find where to leave a kit after hours.","required":true,"attempts":["unaided","assisted","abandoned","assisted","unaided","abandoned"],"ratings":[5,4,5],"observations":[{"behavior":"The after-hours location was not found without help in four modeled attempts.","assistance":"Pointed two attempts to the drop-off instructions; two stopped without completing.","severity":"blocks-required-task"}],"change":"Rename the entry to After-hours drop-off."}
```

Original replays: rank readability first (direct note plus exit count) and retain privacy concern as an alternative; log the stall, assistance and severity at `toy:stall@1#/observations/0` before proposing one change; prioritize the required-task fix despite 4/4 favorable ratings and 4/5 assisted completions in the satisfaction fixture. Consolidated replay uses a separate neutral task: 2/6 unaided, 2/6 assisted and 2/6 abandoned, despite 3/3 favorable responses. Cite `toy:neutral-retest@1#/observations/0` for the blocker. Retest the single change using the same task and reporting; for these toys, require all starts to complete unaided before fixture readiness. No real usability, accessibility or approval claim follows from these results.
