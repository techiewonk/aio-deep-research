# Evidence synthesis: coverage, certainty, and interpretation

Use this supplement with the synthesis handoff for already-held records. Preserve the original definition, measure, unit and window with the handoff; the checks here add narrower decisions rather than replacing the pooling or outcome-applicability checks. The examples and all their review labels are fictional classroom records. Nothing here runs a search, verifies source bytes, grants approval, reviews a person or establishes scientific support.

From the source checkout root, replay the shared fixture with `node --test test/research-evidence-synthesis/scripts/check-evidence-interpretation-and-disclosure.test.mjs`. The sibling module `scripts/check-evidence-interpretation-and-disclosure.mjs` exports functions over parsed records; it is not a command-line program. An anchor is a unique record `id`, exact `locator` and `revision` within that ledger. Keep private source provenance separately from these publishable example labels.

## Outcome certainty and disclosure

`outcomeProfile(outcomes)` records two independent checks: is there an outcome-specific certainty rationale, and is its denominator permitted for release? Use `denominator.status` of `reported` (with `value`), `suppressed`, or `missing`. Supply only permitted aggregates; do not put confidential counts into the worklist. A suppressed or missing denominator yields no count, event count or estimate. Do not reverse-calculate hidden counts from other totals or scores. A study appraisal score supplies neither a rationale nor a grade.

For a sparse subgroup, report the permitted eligible and event counts separately from the supplied grade (`certaintyGrade`, `certaintyRationale`). Include a supplied estimate only with an explicit release decision (`releaseEstimate`), an ordered interval that contains it, and an `estimateLimitation` such as wide uncertainty or incomplete follow-up; otherwise record withholding. The example uses puzzle follow-up, not patients. `reviewStatus` is a supplied status, not proof anyone reviewed the result. The helper does not compute grades, estimates or recommendations. Use the existing outcome crosswalk for tracing result- and gap-specific downgrade proposals.

## Qualitative translation and evidence roles

`translateConstruct({ theme, reviewerInference, excerpts })` keeps each anchored excerpt's `studyId`, participant `account`, `authorDefinition`, and `authorInterpretation` distinct from the reviewer's `mappingReason` and higher-order inference. A mapping can be contested; label its relationship `supports` or `challenges` and retain the challenge under the same theme. Do not normalize differing uses of a construct into a single author definition. If a needed negative-case review is missing, keep the interpretation open; do not invent a contradiction to pass the check.

`annotateRoles(rows)` records a reviewer-assigned `role` and anchored `reason`. Compare scope and question for a `rival`, a transferable procedure for a `method analogue`, and background contribution for a `contextual citation`. Use `provisional` when overlap cannot be resolved from the accessible passage. The checker does not infer relevance from venue or assign the role.

## Streams and reporting gaps

`compareStreams(rows)` separates `observation`, `simulation`, and `decision` streams. Supply a common `scope` (including unit and window) before comparing numeric `value`s. Mark each stream `reviewed` or `unreviewed`; an unreviewed stream remains in the handoff but is not compared or counted as a reviewed observation record. A difference between held observation-role and simulation-role values is descriptive. Mock entries never become real observations, and a decision entry does not show a decision was implemented.

`reportingBiasAudit({ studies, diagnostic })` retains eligible unavailable entries, using `availability` (`available` or `unavailable`) and exactly one audit disposition per eligible row: `assessed` (a supplied assessment exists), `plausible` (reason to investigate without an assessment), or `unassessed` (insufficient coverage). Record a `reason` for each; the three counts sum to the declared eligible list, not the unknown universe. The `diagnostic` carries `status` (`withheld` or `supplied`), `reason` and distinct `pointIds` referencing available rows. Use the same supplied assessment or withholding wording in the caption, companion table, and narrative; points retain their anchors. The helper does not compute a diagnostic. An asymmetry signal or lack of a test does not establish the cause or absence of bias.

## Coverage, comparison connectivity, and population fit

`synthesisMode({ channels, comparisons, populations, target, stopReason })` keeps incomplete `channels` visible and does not infer exhaustive coverage even if all held channels are labeled complete. Supply the reviewed comparison pairs as `comparisons`; disconnected sets stop a network conclusion, and connectivity alone is not sufficient for pooling. This is a descriptive-only handoff with an explicit stopping reason, not a network analysis.

Assess population fit separately from channel coverage. Supply the declared `target` and anchored `populations` with each entry's actual `scope` and `fit` (`direct`, `mismatch`, or `unreviewed`). Hold rollup if fit still needs review or no direct entry is available. Retain confirmed mismatches in a separate waypoint as indirect context; never silently pool them into the target. The fictional register and guidance in the fixture cover first-year and returning workshop leaders, respectively. Similar names are not evidence of population equivalence.

## Scope left open

The five domain-specific biological interaction graph units remain open. This supplement does not reconstruct, enrich, or map biological networks, and the descriptive comparison connectivity check is not evidence for those graph units. No clinical report, clinical applicability decision, or actual expert review is demonstrated by the educational replays.
