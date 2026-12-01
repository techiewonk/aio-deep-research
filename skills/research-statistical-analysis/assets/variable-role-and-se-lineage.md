# Variable roles and standard-error lineage

Keep the variable register, the model declaration, and the fitted result distinct. For each variable, record the source and field, measurement scale (including units or coding), analysis role, and reason for that role. For an unavailable construct, retain its intended role and state why it is unavailable. Do not impute it, silently replace it with a proxy, or list it as a fitted variable.

For each fit, record the plan revision and the locator of the saved output that shows the clustering unit and standard-error (SE) convention. Copy the observed settings from that output, not from the plan or the intended command. If the output cannot establish a setting, mark the lineage unresolved. A changed setting needs a reason that refers to that result; an explanation records a deviation, not its validity.

## Fictional example

An analysis of workshop readings models `finish_score` against `calibration_mode`, adjusting for `prior_cycles`. `operator_familiarity` is a possible confounder, but it was not measured and is not in the fit. The model is descriptive; the example does not establish that adjustment is sufficient. All records below are invented. The `source` and `evidence` strings stand in for exact artifact-and-field locators. The three fitted-result records stand in for saved settings; they do not come from a numerical refit.

```variable-role-and-se-lineage-v1
{
  "variables": [
    {"id":"finish_score","source":"finishing-log@1#score","scale":"continuous (points)","role":"outcome","status":"observed","reason":"Score recorded after the calibration run."},
    {"id":"calibration_mode","source":"setup-log@2#mode","scale":"binary nominal (manual, assisted)","role":"exposure","status":"observed","reason":"Operating mode whose association with finish score is estimated."},
    {"id":"prior_cycles","source":"maintenance-log@1#prior_cycles","scale":"discrete count (cycles)","role":"confounder","status":"observed","reason":"Pre-run wear may affect both mode choice and finish score."},
    {"id":"operator_familiarity","source":null,"scale":"unavailable (not measured)","role":"potential confounder","status":"unavailable","reason":"Familiarity may affect both mode choice and finish score, but no operator familiarity measure was recorded."}
  ],
  "plan": {"id":"plan@1","variables":["finish_score","calibration_mode","prior_cycles"],"convention":{"cluster":"workshop_id","se":"CR1"}},
  "fits": [
    {"id":"fit-as-declared@1","plan":"plan@1","evidence":"fit-as-declared@1#covariance","convention":{"cluster":"workshop_id","se":"CR1"}},
    {"id":"fit-cluster-drift@1","plan":"plan@1","evidence":"fit-cluster-drift@1#covariance","convention":{"cluster":"machine_id","se":"CR1"}},
    {"id":"fit-se-drift@1","plan":"plan@1","evidence":"fit-se-drift@1#covariance","convention":{"cluster":"workshop_id","se":"CR2"}}
  ]
}
```

The first fit matches the declaration. The second has an unexplained clustering-unit change; the third has an unexplained SE change. Retain both the declaration and the observed settings and flag the affected fits before reporting them. A matching convention is not proof of adequate clustering, valid inference, or correct software output. An unexplained change is a reporting flag, not a verdict about which convention is appropriate. In a real fit, also capture the software, its version, and any correction, reference distribution, or degrees-of-freedom rule that affects the reported uncertainty.

Run the bounded record check with Node.js from the skill directory:

```sh
node scripts/check-variable-role-and-se-lineage.mjs assets/variable-role-and-se-lineage.md
```

The check reads one small local fixture, rejects missing or misbound covariance evidence, and reports convention differences by fit. It compares recorded labels; it does not open source locators or calculate standard errors. For fit-specific diagnostics, residual covariance choices, eligible-ID parity across nested fits, and fingerprint-bound table/figure exports, see the [fit diagnostics and export audit](fit-diagnostics-and-export-audit.md).
