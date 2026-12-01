# Neutral task usability evidence

Use these fictional records to separate task behavior, facilitator evidence, and reported satisfaction. They do not establish live usability, accessibility or approval.

## Neutral task replay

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

## Blocker order and retest

Use the frozen goal “Find where to leave a reading kit after hours.” Keep the two step-level observations separate:

| Observation | Locator | Effect |
| --- | --- | --- |
| `obs-overview` | `task-replay-v1#/observations/0` | Reopens the overview once and continues; recoverable. |
| `obs-location` | `task-replay-v1#/observations/1` | Ends without finding the after-hours return location; unrecoverable. |

Order the blocker first by recoverability, not by a weighted ranking or satisfaction. The proposed single change labels the return location by its opening hours. Retest the same neutral goal and require the correct location unaided; log help and abandonment separately. The retest is `not-run`, and no actual browser, native interface or participant behavior is established.
