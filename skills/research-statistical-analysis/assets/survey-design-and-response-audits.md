# Survey design and response audits

Keep the eligible sample, design variables and construct fixed before comparing survey results. A design-weighted point estimate, its sampling variance, a response denominator and a measurement screen answer different questions. These checks use fictional records only.

## Taylor with-replacement variance

Use the declared inverse-inclusion weights, two strata, and two distinct primary sampling units (PSUs) per stratum. Each PSU in this example contributes the four cells of a binary-by-binary comparison. The mean is a weighted ratio, and the saturated interaction is `mean11 − mean10 − mean01 + mean00` from the four weighted cell means. For each ratio use the linearized row contribution `w × (y−mean)/sum(w)` in its domain. Sum contributions by PSU, combine signed cell influences before variance calculation for the interaction, then sum `m/(m−1)` times the squared deviations of PSU scores from their stratum mean for each stratum of `m` PSUs. This is the with-replacement Taylor convention and applies no finite-population correction.

Exact reference values are `49/4` for the overall mean and `5` for the interaction, with standard errors `sqrt(50)/24` and `sqrt(50)/6`. Carry the exact row weights, design variables and model revision into the output. Missing design fields, frequency-weight substitution, an IID variance claim, or a different model revision block inference and export. Two PSUs per stratum are useful for arithmetic verification, not for evaluating real inference quality.

## Pooled-cycle eligibility and construct

The [pooled-cycle receipt](causal-receipts-and-measurement-handoffs.md) checks that each eligible cycle has the weight required for its sample and identifies the matching strata and primary sampling units. Report the design/weight failure separately from construct incompatibility: practice completion and registration intent are not the same construct. This is an eligibility check, not population inference or a Taylor-variance calculation.

## Response mode and attrition

Reconcile each mode's full frame into response, refusal, noncontact or ineligible. Use eligible cases as the response and refusal denominator, and initial respondents as the later attrition denominator. Retain a flagged straight-line response in both point estimates (`14/3` unweighted and `6` weighted). Key the reversed item as `6 − raw` against the mean of the two anchor items. Its toy correlation is `−1/7`, below the declared `0.3` threshold, so the item issue remains unresolved. The small correlation screen is not psychometric validation; weighting does not establish that nonresponse bias is gone.
