# research-mixed-methods-integration references

Worked examples and method guides for the research-mixed-methods-integration skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="integration-design-and-joint-display-replays"></a>

## Integration design and joint-display replays

Use this companion to the [mixed-methods skill](SKILL.md) before collection, when you decide how the strands will meet, and after analysis, when you build a joint display without erasing disagreements. The local helpers work from supplied records. They do not recruit anyone, establish consent, validate a finding, or substitute a joint display for causal identification.

### Write the design memo

1. Record the decision question and the role of each strand. Supply each strand's local `id`, `locator`, `revision`, `construct`, `population`, `role`, collection `window`, and analysis `unit`. Use `null` for an absent strand, not a row reporting zero. Label a missing record separately from a scope difference. Matching labels permit a side-by-side comparison for review; they do not establish a matched sample, comparable instruments, or exchangeability.
2. Choose the objective based on what the study must decide. For `explain-survey-pattern`, give quantitative analysis priority and connect after survey analysis by proposing follow-up recruitment. Retain unresolved survey case references as targets rather than attributing an explanation to an interview collected for another role or period. For `develop-survey-measure`, give qualitative analysis priority and connect after interview analysis by building survey items from interview themes. For `compare-perspectives`, compare side by side only when the declared scopes line up; otherwise use labeled contextual juxtaposition. Record the rejected sequence and why it does not answer the question.
3. Set up the eventual joint display with separate survey and interview findings and scopes, a case or proposition key, a link basis, and an interpretation with limits. For explanatory follow-up, mark the interview cell pending until there is actual linked evidence. Do not fill it with contextual interviews just because they concern the same topic. Keep pooled inference unset; a future inference would require documented resolution of role, timing, and other scope differences plus a justified linkage and analysis plan.

For example, fictional providers describe signage at a reception desk in week 1 and fictional patients answer a survey in week 2. The survey has two unresolved responses. Choose survey-first follow-up if the question is why those responses differ. Keep the week-1 provider interviews as context, not as matched records. If the question instead asks what to include in a future questionnaire, choose interview-first instrument building.

### Before collection

For each question, name the data source, instrument, measure and analysis. Stop if any part of the mapping is missing. Choose the design by **how** the second strand will use the first, not just by dates. In an explanatory sequential design, the quantitative pilot has priority for sampling: bind the rule before selection and interviewing, wait for pilot results, record which results triggered each selection, and then start interviews. In a concurrent design, sample independently under a declared frame; do not describe coincidental overlap in dates as pilot-guided selection.

Declare a `compare-strands` checkpoint after both strands are ready. If interviews start before the declared selection evidence is available, record the deviation and withdraw the pilot-guided sampling claim. The example's fallback compares early interviews as independent contextual material at a separately declared, later checkpoint; it does not pool them with a discrepancy-selected sample or retroactively relabel the design concurrent. With no valid revised checkpoint, keep integration blocked.

### Record disagreement by proposition

Use one row per proposition, with a stable ID and two independently sourced assessments. Supply each assessment's local anchor, outcome definition, comparison scope, stance (`supports` or `opposes`), and explanation. Use explicit `null` for a missing second source. Harmonize definitions or scopes only with a documented rationale; the helper never silently normalizes them.

An absent source, conflicting definitions, or different scopes makes a pair ineligible for counting. For comparable pairs, retain both explanations even when they disagree. Compute agreement as agreeing comparable pairs divided by all comparable pairs, and report both counts alongside the total registered. For one agreement, one substantive disagreement, one definition mismatch, and one missing second source, report `1/2` (50%) with four registered rows and the dissenting explanation intact. With no comparable pairs, report no rate, not 0%. The rate describes the registered pairs only.

### At review

The statistical-analysis skill's causal-blocker example already covers the standalone pre-period diagnostic. This route adds the handoff from that diagnostic to an integrated interpretation.

For the synthetic panel, compare the treated and untreated groups' changes between the two pre-periods. The planted gap is +4 points; the post-period contrast from the last pre-period is +6 points and remains descriptive. Show the score contrast, failed pretrend and conflicting interview finding together with their locators. The interviews describe perceived change, not the score measure, so compare direction without assuming that the measures, units or samples are interchangeable. Withhold the seeded claim that the schedule caused the increase. The toy check is not a calibrated inference procedure, and a zero gap would not establish identification.

### Local replay

Run each replay from the checkout root.

#### Wayfinding design and disagreement

```sh
node --test test/research-mixed-methods-integration/scripts/check-integration-design-and-disagreement.test.mjs
```

The fixture uses only fictional wayfinding records. It checks design selection, the blocked merge, the display handoff, and the agreement denominator. It is not evidence of an observed interview, actual recruitment, consent, or a pooled finding.

#### Panel review and prospective sampling

```sh
node --test test/research-mixed-methods-integration/scripts/check-joint-display-panel-and-sampling-plan.test.mjs
```

The test reads one [annotated input fixture](#panel-and-prospective-sampling-fixture), kept at the filename it expects. All identifiers, observations and time steps are fictional. Locators are JSON Pointers into the fixture being evaluated (after applying any scenario overrides). The receipt describes only this local model, not observed people, permission, or completed real-world fieldwork.

<a id="panel-and-prospective-sampling-fixture"></a>

## Panel and prospective sampling fixture

See the [canonical panel and prospective sampling replay](#panel-review-and-prospective-sampling) for the method, limits, and test command. The checker test reads the annotated block at this path.

```mixed-methods-integration-v1
{
  "panel": {
    "question": "Q1",
    "treated": {"adoption": 2, "scores": [6, 12, 20]},
    "comparison": {"adoption": null, "scores": [20, 22, 24]},
    "interview": {"question": "Q1", "direction": "down", "finding": "The interview record describes perceived worsening after the schedule changed."},
    "seededClaim": "The schedule caused the score increase."
  },
  "plan": {
    "design": "explanatory-sequential",
    "priority": "quantitative",
    "questions": [
      {"id": "Q1", "source": "pilot scorecards", "instrument": "paired scorecard", "measure": "score change in points", "analysis": "paired contrast and discrepancy screen"},
      {"id": "Q2", "source": "fictional interview notes", "instrument": "structured prompts", "measure": "coded change in perceived ease", "analysis": "direction coding and comparison with Q1 where linked"}
    ],
    "pilot": {
      "question": "Q1", "referenceChange": 6, "readyAt": 3,
      "results": [{"id": "station-a", "change": 6}, {"id": "station-b", "change": -1}, {"id": "station-c", "change": 1}]
    },
    "sampling": {"kind": "pilot-discrepancy", "ruleId": "gap-v1", "boundAt": 1, "minGap": 5, "selectedAt": 4, "selected": ["station-b", "station-c"]},
    "interviews": {"startAt": 5, "readyAt": 7, "finding": {"question": "Q2", "direction": "down", "finding": "The selected interview records describe less ease after the schedule changed."}},
    "integration": {"kind": "compare-strands", "at": 8, "quantitativeQuestion": "Q1", "qualitativeQuestion": "Q2"},
    "fallback": {"kind": "contextual-only", "at": 10}
  },
  "variants": {
    "earlyInterviews": {"startAt": 2, "readyAt": 6, "finding": {"question": "Q2", "direction": "down", "finding": "The early interview record describes less ease; it is not from a pilot-selected sample."}},
    "missingMeasureQuestion": "Q2",
    "concurrentSampling": {"kind": "independent-frame", "frame": ["station-a", "station-c"], "selectedAt": 1, "selected": ["station-a"]}
  }
}
```

<a id="qualitative-discovery-decision-brief"></a>

## Qualitative discovery decision brief

Use this handoff when a qualitative theme informs a decision but the reports disagree. Keep the joint display's construct and group boundaries: show supporting and contrary spans for each group, including exceptions within a group, without turning coded reports into outcome rates. Resolve every span against its exact source revision. Codes are supplied by the analyst; a resolved locator does not validate the code or the interpretation.

In this fictional setup exercise, the candidate theme is “The arrow helps people find the first setup step.” Group A has both a favorable account and an exception; Group B has an unfavorable account. The brief gives low decision confidence: finding the first step is not measured, and both cue placement and prior practice could explain the difference in reports. Keep both explanations tied to the same evidence rather than treating either as established.

Before choosing rollout or redesign, ask whether finding the first step follows arrow placement or prior practice. In a future toy comparison, cross current versus relocated arrows with prior practice versus no practice in each group. Hold the task, wording and observation window fixed, and compare the share of eligible first attempts that find the first correct step without a hint. An improvement after relocation within both practice levels would count against a practice-only explanation. No relocation advantage at either level, but an advantage with practice at both placements, would count against the placement explanation. A mixed or indeterminate result leaves the decision unresolved. This check is proposed, not performed.

Keep three options in the handoff: **rollout** is not supported by a favorable report alone; **redesign** is a candidate to test, not an endorsed fix; **defer** is recommended while the rival explanations remain unresolved. Cite the exact spans behind the reason for each option. Even dropping a contrary row would not turn this interview-only slice into decision-grade evidence for rollout.

### Fictional records

Span offsets are zero-based, end exclusive. The uncited opening of `note-a1` is context, not part of the supporting span.

```json
{
  "sources": [
    {"id":"note-a1","revision":"toy-v1","text":"Setup: The arrow helped."},
    {"id":"note-a2","revision":"toy-v1","text":"I missed the arrow."},
    {"id":"note-b1","revision":"toy-v2","text":"The arrow confused me."}
  ],
  "reports": [
    {"id":"a-helped","group":"group-a","stance":"support","span":{"id":"note-a1","revision":"toy-v1","start":7,"end":24}},
    {"id":"a-missed","group":"group-a","stance":"contrary","span":{"id":"note-a2","revision":"toy-v1","start":0,"end":19}},
    {"id":"b-confused","group":"group-b","stance":"contrary","span":{"id":"note-b1","revision":"toy-v2","start":0,"end":22}}
  ]
}
```

From the checkout root: `node --test test/research-mixed-methods-integration/scripts/check-qualitative-discovery-decision-brief.test.mjs`.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Wayfinding design and disagreement](#wayfinding-design-and-disagreement)
- [Panel review and prospective sampling](#panel-review-and-prospective-sampling)
- [Qualitative discovery decision brief](#qualitative-discovery-decision-brief)
