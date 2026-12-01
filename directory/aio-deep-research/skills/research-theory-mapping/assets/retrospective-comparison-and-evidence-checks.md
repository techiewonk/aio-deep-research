# Theory-mapping checks for synthetic records

Use these examples when an R12 theory map needs provenance, a comparison gate, or a clear next evidence request. From the repository root, run:

```sh
node --test test/research-theory-mapping/scripts/check-retrospective-comparison-and-evidence.test.mjs
```

The tested functions live in `scripts/check-retrospective-comparison-and-evidence.mjs` within this skill. Fixtures are embedded in the focused test. The module consumes small, caller-prepared synthetic records; it does not retrieve sources or infer that declared metadata is true. Cite a source ID, revision, pinpoint and excerpt. Missing records cannot support a finding, and a proposed contrast is not an observation.

## F-12296da1db51eb67

| Criterion | Original fixture observation | Consolidated check |
| --- | --- | --- |
| `5010af7c…` | One notebook states that a cue comes before sorting; another says the cue might reduce rechecks. Neither states that it causes sorting. | The graph emits separate explicit and speculative typed edges, each with a locator and uncertainty, and rejects the unsupported causal edge. |
| `0a397a98…` | Lab queue turnaround falls from 12 to 8 hours alongside a staffing change and a proposed triage explanation. Another April period records 8 hours without those changes. Hold the procedure revision until matched contrasts separate triage from staffing. | Retain the cited concurrent change and countercase. A window mismatch blocks comparison; aligned records support review only, and wider transfer is unsupported. |
| `586e80ef…` | Five-week counts of 18 and 32 use 7- and 30-day attribution windows, respectively. A separately cited recount aligns the second window to 7 days without replacing the countercase. | Block the original comparison; retain the concurrent change and April countercase, and leave wider transfer unsupported even after alignment. |
| `994efbe9…` | Two April records use different protocol revisions and sample mix changed. A common revision or evidence of equivalence, plus matched sample mix, would be needed before considering transfer. | Do not pool across revisions; cite the concurrent change and matched April countercase, also block a window mismatch, and leave wider transfer unsupported. |

For the retrospective, look for a matched comparison where triage changes but staffing and intake mix do not. A complementary contrast would vary staffing while holding triage fixed. A same-season countercase may show that the improvement was not unique to the focal period; it does not identify its cause. Retain dated records and the decision revision separately from any proposals.

## F-82ffa2c7392acf29

| Criterion | Original fixture observation | Consolidated check |
| --- | --- | --- |
| `87067821…` | The fictitious North Reed majority and dissent have the same decision date but different pinpoints; later South Fen commentary is outside the focal jurisdiction. | Retain authority roles, dates and pinpoints without implying that any authority is currently valid or advising a party. |
| `abc12c21…` | A toy proof uses nondecreasing order to guarantee the first item is a minimum; `[1, 4, 2]` violates that premise. An exact-input replacement record lets the checker verify both first-versus-rest comparisons. | Withhold the guarantee before replacement evidence. Revalidate the property for that finite input only, not for unordered lists generally. |
| `d2008972…` | In a simulated learning task, remove the prompt while holding practice fixed: the prompt-dependent account predicts more rechecks; the practice-only account predicts no change. | Rank that proposed independent comparator ahead of a toy subgroup extension. The plan is unperformed and cannot support transfer to classrooms. |
| `3819affc…` | Two approved passages refer to the same card as “Cue” and “Reminder”; “Tab” could mean the card or a workspace tab. | Resolve only verified aliases, reject the ambiguous endpoint, and retain the exact passage excerpt and pinpoint for each typed edge. |

The graph checks reviewed annotations against approved passages. Approval means inclusion in this local synthetic fixture, not permission to collect data or run a study. The matrix classifies supplied fictitious materials without checking a legal database. The evidence register ranks declared plans, not observed effects or verified independence.
