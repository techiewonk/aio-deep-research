---
name: research-study-design
description: Design a study with defensible comparisons. Return a traceable artifact, not a completion claim without evidence.
---

# Design a study with defensible comparisons

## Required inputs

Question, scope, feasible samples, ethical constraints and competing designs. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Compare design alternatives.
2. define unit, measures, comparator and assignment.
3. record threat and identification assumptions.
4. define what the design cannot establish.

## Write a causal identification memo

When the intended claim is causal, record the estimand, target population, observation window, exposure timing, comparator, and exact design and specification revisions. Explain what supplies the comparison and which assumptions turn it into evidence about the stated estimand. Link each material assumption to a diagnostic or falsification check when possible, and identify assumptions that remain untestable with the available data.

For each check, record what would challenge identification, what was observed, and what wording is still defensible. A quiet diagnostic does not prove an assumption. When a material rival remains unresolved (for example, a concurrent change confined to the adopting unit), do not relabel it as a control or isolate the intended exposure by assertion. Block the causal handoff for that claim and record the exact design and limitation revisions and what would have to change before reconsidering it. Preserve the observed comparison separately; release it as descriptive only if the measurements support that comparison.

- [Review comparison eligibility and uncertainty](assets/eligible-comparison-and-uncertainty.md): keep causal wording blocked when no eligible comparator exists at the target time.
- [Check fractional factorial aliasing](assets/fractional-factorial-alias-map.md): record the run fraction and blocks, and withhold a separate effect when two columns are aliased.
- [Check clustered assignment and assent](assets/clustered-assignment-and-assent.md): retain the assignment unit and keep collection blocked when required assent is missing.
- [Review clustered survey spillover](assets/clustered-survey-spillover-proof.md): retain cluster-level comparison and attrition while withholding individual-unit inference under spillover.
- [Compare cost-capped pilot choices](assets/cost-capped-pilot-choice.md): cost does not override inadequate independent units or an unbounded exposure plan.
- [Check adjustment and overlap](assets/adjustment-and-overlap-replay.md): distinguish confounders from colliders and keep no-overlap subgroups unidentified.
- [Replay repository-mining units](assets/repository-mining-units-replay.md): pin refs and windows, distinguish repositories from commits, and do not interpret counts as productivity.
- [Check a prospective decision gate](assets/prospective-experiment-decision-gate.md): freeze the effect threshold, interim schedule, and downstream guardrail. Defer imprecise results and keep post-access follow-up exploratory.
- [Review competing Methods revisions](assets/proposal-method-revision-handoff.md): preserve the approved problem and require current review before moving forward with a changed procedure.
- [Bind a pilot to falsifiers and stop rules](assets/pilot-falsifier-and-stop-plan.md): retain the output and stop rationale for both the feasible pilot and any deferred successor. Do not treat the successor as authorized.
- [Check prospective ablation eligibility](assets/prospective-ablation-eligibility.md): pin the baseline and split, exclude confounded or unaffordable runs, and separate tuning from held-out confirmation.
- [Check pilot scope and outcome rules](assets/pilot-scope-and-outcome-plan.md): freeze denominators and prospective outcomes, record why a comparator is unavailable, and keep a full run blocked under pilot-only permission.

## Handoff

Study design and validity register. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

### Check the synthetic staffing handoff

The [synthetic identification memo](assets/identification-memo.md) records the adopting and comparison desk before/after means, a measurement check, and a concurrent staffing increase that remains an unresolved rival. From this skill directory, pass the reviewed memo's lowercase SHA-256 and pipe the exact bytes to the [bounded checker](scripts/check-identification-handoff.mjs):

```sh
node scripts/check-identification-handoff.mjs "$expected" < assets/identification-memo.md
```

In PowerShell, use `cmd /c "node scripts\check-identification-handoff.mjs $expected < assets\identification-memo.md"` for byte-preserving redirection. For a local demonstration, compute `$expected` from the fixture (for example, with `Get-FileHash` and lowercase the hash); for a reviewed handoff, use the digest recorded at review rather than digesting the candidate again.

The checker accepts up to 16 KiB of UTF-8 and requires exactly one `identification-handoff-v1` decision block with each field present once. A valid receipt exits `0` while explicitly reporting `causalHandoff: blocked`. It carries the recorded means without calculating a contrast or effect, preserves the exact design and limitation revisions and text, and marks the descriptive handoff pending if measurement comparability is unchecked. A stale, malformed, or contradictory decision record exits `1` without a receipt. This checker is limited to the fixture's staffing scenario and structured decision fields; it does not verify sources, assess prose or identification generally, run an estimator, or authorize downstream analysis.

## Acceptance check

The proposed evidence supports the intended type of inference without assuming away major threats. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](assets/verified-fragment-fixtures.md) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
