# research-claim-interpretation references

Worked examples and method guides for the research-claim-interpretation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="claim-disposition-and-evidence-dependency-trace"></a>

## Claim interpretation decision records

These records extend the claim-to-evidence handoff when an observed result alone is not enough to decide what to say next. Keep the baseline check for the result, limitations, links, and rivals; none of the records below replaces it.

| Decision | Record | If evidence is missing or fails |
| --- | --- | --- |
| Intervention fidelity | List intended components with delivery status and observation locator. Preserve separate traces for the outcome and any observations of the proposed mechanism, linked to the relevant component. | Keep undelivered components visible. Do not let an effect fill an empty mechanism trace or prove a mechanism. |
| Limitations and follow-up | Rank limitations by impact on interpretation, not ease of fixing them. For each proposed follow-up, name the limitation and evidence locator, the proposed design, why it addresses the limitation, and the feasibility status. | Keep the proposal pending until feasibility is established; do not turn a minor reporting issue into a study by default. |
| Result-to-claim review | Record run integrity, then separately pin the independent semantic review to the exact run, claim revision, and sentence. Record the disposition and exact eligible wording, if any. | Failed integrity goes to supplement or pivot. Missing, stale, or mismatched review goes to re-review. A narrowing verdict covers only its recorded replacement sentence, not the original or neighboring claims. |
| Applicability | Identify the last supported milestone and a distinct applicability bridge from the observed measure to the intended endpoint. Pin any independent applicability review to that bridge revision. | An unsupported bridge or missing current review leaves the earlier milestone intact; withhold the clinical-use inference. |
| Intervention disposition | Retain the apparent lift, observed exposure against its threshold, and guardrail outcome with their locators. | Low exposure or a non-passing guardrail withholds efficacy language. Route the recorded disposition to human review without claiming any review happened. |
| Change decomposition | Reconcile observed change against the difference in totals and the sum of arithmetic terms. State the ordering convention, residual, and any shared driver spanning terms. | Flag overlap instead of counting the shared driver twice. Leave causal or counterfactual attribution untested. |
| Claim repair | Compare each candidate to the original on population, relationship, contrast, and outcome. Record what stays and what changes. | Subgroup narrowing drops universal scope; associational wording drops causality. Neither licenses the original universal causal claim, and the comparison does not validate either candidate. |
| Design dependency | Pin claim-to-result and result-to-input dependencies. Preserve warning history with the affected revision and reason. | Revoke downstream checks and block advancement for the affected branch only. Preserve an independent descriptive branch and retain the earlier warning when a protocol is revised. |

From the checkout root, run `node --test test/research-claim-interpretation/scripts/check-claim-disposition-and-evidence-dependency-trace.test.mjs`. The shared fixture uses only small, fictional records. The companion module evaluates those records in memory; review verdicts and all evidence states are fixture inputs. The fixture does not establish scientific support, human review, approval, or readiness for actual use.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Claim interpretation decision records](#claim-disposition-and-evidence-dependency-trace)
