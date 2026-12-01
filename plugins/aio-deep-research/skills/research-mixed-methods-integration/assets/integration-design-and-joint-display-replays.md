# Integration design and joint-display replays

Use this companion to the [mixed-methods skill](../SKILL.md) before collection, when you decide how the strands will meet, and after analysis, when you build a joint display without erasing disagreements. The local helpers work from supplied records. They do not recruit anyone, establish consent, validate a finding, or substitute a joint display for causal identification.

## Write the design memo

1. Record the decision question and the role of each strand. Supply each strand's local `id`, `locator`, `revision`, `construct`, `population`, `role`, collection `window`, and analysis `unit`. Use `null` for an absent strand, not a row reporting zero. Label a missing record separately from a scope difference. Matching labels permit a side-by-side comparison for review; they do not establish a matched sample, comparable instruments, or exchangeability.
2. Choose the objective based on what the study must decide. For `explain-survey-pattern`, give quantitative analysis priority and connect after survey analysis by proposing follow-up recruitment. Retain unresolved survey case references as targets rather than attributing an explanation to an interview collected for another role or period. For `develop-survey-measure`, give qualitative analysis priority and connect after interview analysis by building survey items from interview themes. For `compare-perspectives`, compare side by side only when the declared scopes line up; otherwise use labeled contextual juxtaposition. Record the rejected sequence and why it does not answer the question.
3. Set up the eventual joint display with separate survey and interview findings and scopes, a case or proposition key, a link basis, and an interpretation with limits. For explanatory follow-up, mark the interview cell pending until there is actual linked evidence. Do not fill it with contextual interviews just because they concern the same topic. Keep pooled inference unset; a future inference would require documented resolution of role, timing, and other scope differences plus a justified linkage and analysis plan.

For example, fictional providers describe signage at a reception desk in week 1 and fictional patients answer a survey in week 2. The survey has two unresolved responses. Choose survey-first follow-up if the question is why those responses differ. Keep the week-1 provider interviews as context, not as matched records. If the question instead asks what to include in a future questionnaire, choose interview-first instrument building.

## Before collection

For each question, name the data source, instrument, measure and analysis. Stop if any part of the mapping is missing. Choose the design by **how** the second strand will use the first, not just by dates. In an explanatory sequential design, the quantitative pilot has priority for sampling: bind the rule before selection and interviewing, wait for pilot results, record which results triggered each selection, and then start interviews. In a concurrent design, sample independently under a declared frame; do not describe coincidental overlap in dates as pilot-guided selection.

Declare a `compare-strands` checkpoint after both strands are ready. If interviews start before the declared selection evidence is available, record the deviation and withdraw the pilot-guided sampling claim. The example's fallback compares early interviews as independent contextual material at a separately declared, later checkpoint; it does not pool them with a discrepancy-selected sample or retroactively relabel the design concurrent. With no valid revised checkpoint, keep integration blocked.

## Record disagreement by proposition

Use one row per proposition, with a stable ID and two independently sourced assessments. Supply each assessment's local anchor, outcome definition, comparison scope, stance (`supports` or `opposes`), and explanation. Use explicit `null` for a missing second source. Harmonize definitions or scopes only with a documented rationale; the helper never silently normalizes them.

An absent source, conflicting definitions, or different scopes makes a pair ineligible for counting. For comparable pairs, retain both explanations even when they disagree. Compute agreement as agreeing comparable pairs divided by all comparable pairs, and report both counts alongside the total registered. For one agreement, one substantive disagreement, one definition mismatch, and one missing second source, report `1/2` (50%) with four registered rows and the dissenting explanation intact. With no comparable pairs, report no rate, not 0%. The rate describes the registered pairs only.

## At review

The statistical-analysis skill's causal-blocker example already covers the standalone pre-period diagnostic. This route adds the handoff from that diagnostic to an integrated interpretation.

For the synthetic panel, compare the treated and untreated groups' changes between the two pre-periods. The planted gap is +4 points; the post-period contrast from the last pre-period is +6 points and remains descriptive. Show the score contrast, failed pretrend and conflicting interview finding together with their locators. The interviews describe perceived change, not the score measure, so compare direction without assuming that the measures, units or samples are interchangeable. Withhold the seeded claim that the schedule caused the increase. The toy check is not a calibrated inference procedure, and a zero gap would not establish identification.

## Local replay

Run each replay from the checkout root.

### Wayfinding design and disagreement

```sh
node --test test/research-mixed-methods-integration/scripts/check-integration-design-and-disagreement.test.mjs
```

The fixture uses only fictional wayfinding records. It checks design selection, the blocked merge, the display handoff, and the agreement denominator. It is not evidence of an observed interview, actual recruitment, consent, or a pooled finding.

### Panel review and prospective sampling

```sh
node --test test/research-mixed-methods-integration/scripts/check-joint-display-panel-and-sampling-plan.test.mjs
```

The test reads one [annotated input fixture](panel-and-prospective-sampling-fixture.md#panel-and-prospective-sampling-fixture), kept at the filename it expects. All identifiers, observations and time steps are fictional. Locators are JSON Pointers into the fixture being evaluated (after applying any scenario overrides). The receipt describes only this local model, not observed people, permission, or completed real-world fieldwork.
