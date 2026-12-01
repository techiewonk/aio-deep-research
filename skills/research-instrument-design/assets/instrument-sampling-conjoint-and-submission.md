# Instrument design: grouped R16 checks

From the repository root, run the bundled checker:

```sh
node skills/research-instrument-design/scripts/check-instrument-sampling-conjoint-and-submission.mjs
```

These are fictional workshop and office cases. They are not evidence of real collection, authorization, psychometric validity, or recruitment readiness. For the related methods and base check see [instrument design](../SKILL.md). No upstream body was consulted or adapted.

## Interview: event probes and coding (`0125c387`)

Reuse the [synthetic interview field kit](interview-field-kit-and-slot-estimator.md): for inventory routing and count reconciliation, it gives a recent event, a counterexample probe and a limit probe. Use only positively and separately permitted, locatable notes when recording is declined. Exclude guesses and future commitments from episode evidence; an account is reported, not independently verified. The field kit's fictional coding sheets exercise the rule but do not satisfy the two-person pilot. Leave that observation open. For a future authorized pilot, give two actual coders the same permitted excerpts without labels, ask each to independently record excerpt ID, objective, label, and reason, then reconcile disagreements without overwriting either sheet. No such pilot is claimed here.

## Survey: scoring, frame and pilot (`2dacfbaf`, `478a2139`, `c9c8c41c`)

On the 1–5 navigation scale, `NAV-2` reverses from 2 to 4; paired with `NAV-1 = 5`, the mean is 4.5. This illustrates scoring, not validity. `workshop-signup@3` omits walk-ins from `workshop-attendance@3`. Morning invites 40 of 50 target units and gets 30 responses (75% of invitations); evening invites 25 of 50 and gets 10 (40%). Distinguish frame undercoverage from differential response within the frame. Report results for respondents within each stratum, not for all listed attendees or all workshop attendees.

The content record neutralizes a leading clarity item and separates ease from confidence. It also fixes reversed anchor order and flags a synthetic EASE shift when the item follows a worked example; the next pilot would reverse that order and recheck. The separate logistics record keeps failed invitation `INV-B` in the denominator: 2 delivered of 3 attempted. This is not the response-rate denominator from the frame example.

## Eligibility and site quota (`8f2093cf`, `d67f2ebd`)

The [existing routing check](scoring-invariance-and-screener-routing.md) already catches stale `chart.activityScore` and the `returning-fast-track` admission of a disqualified case. The grouped check adds linked field, criterion and quota IDs, flags an answer-cueing question, identifies a follow-up criterion that cannot be observed before recruitment, and compares North site's capacity (3) against its requested quota (5). Fixing the branch alone does not resolve the rest. Keep readiness pending and retain owner review as unperformed.

## Conjoint: restriction, estimands and precision (`5f3b2175`, `ad662251`)

The checker uses a seeded, balanced block assignment of one permitted focal profile per fictional respondent. Each respondent has four tasks, twice with each comparator in randomized order, with randomized focal position. For both comparators, the design forbids digital-evening; both seeded violation rows are rejected before scoring. Cell means summarize selection of the focal profile on the resulting support.

- New users: paper marginal mean is 0.375, digital is 0.75; the day-only digital-relative-to-paper contrast is +0.50.
- Returning users: paper marginal mean is 0.625, digital is 0.25; the day-only digital-relative-to-paper contrast is −0.25.

The mode-specific marginal means average over the time levels actually supported for each mode. Subtracting them is not the AMCE: only day is common support for digital versus paper, averaged equally over both comparators. Changing the reference reverses this day contrast. No evening mode contrast or time-by-mode AMIE is identified; do not extrapolate or fit the missing cell. For the digital mean, the precision comparison contrasts 16 tasks with 4 respondent averages per subgroup. The response is constant within each respondent in this fixture, so a task-level independent standard error looks too small. This comparison illustrates the unit of analysis, not a blocked-design variance estimate or a power calculation.

## Local submission, feasibility and learning (`d3c54c97`, `ae0516d1`, `1a5e7b14`, `4255d39b`)

- **Submission:** Reject an empty `format`; correct it and retry twice using the same fixture ID. The allowed in-process tray has one immutable version-bound receipt, the denied tray none. A changed retry conflicts; a different instrument version is not accepted. The error identifies the field and permitted values. This is not a live form, accessibility audit or transfer.
- **Ranking:** Setup ease and simplicity both score the same steps. Merge by averaging rather than awarding two independent weights. The portable counter wins the initial sum, but needs four slots where the shared counter has two; after that binding constraint, only the wall shelf is feasible.
- **Learning:** The lesson teaches card sorting, not merging. Logins are not learning outcomes; the unauthorized log is not read. The answer visible in the caption and 6/6 fixture ceiling make that endpoint uninformative for sorting. The novel sort retains only 4/6 correct on the task, not evidence of improvement, transfer or a causal lesson effect.
