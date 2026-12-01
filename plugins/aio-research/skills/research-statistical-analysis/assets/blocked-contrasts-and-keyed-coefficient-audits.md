# Fictional numeric metadata replay

From the checkout root, run the offline acceptance checks with Node.js:

```sh
node --test test/research-statistical-analysis/scripts/check-blocked-contrasts-and-keyed-coefficient-audits.test.mjs
```

The replay uses short integer arrays and invented `toy-*` labels. It does not read source data, call a provider, or write results. Each frozen criterion has separate original and consolidated checks; a passing toy check does not satisfy a requirement for data or methods outside the fixture.

| Check | What the fixture verifies | What it does not verify |
| --- | --- | --- |
| Contrast replay | Join sample labels by ID, reject unlabeled columns and a design with group and block aliased, and reverse the sign of a nonzero contrast when its direction changes. Compare raw group means with equal-weighted within-block differences, then match the reordered tables by feature ID. Both plot-data payloads carry the exact run digest and adjusted rows; old-run payloads and altered points are rejected. | The original criteria requiring benign plant data or a plant count workflow remain open. The two payloads are not rendered plots. The block adjustment is descriptive, not a count-model fit or a multiplicity adjustment. |
| Association and trait alignment | Reject duplicate feature IDs, retain an inferred pooled association as uncertain and noncausal when the within-block summaries do not support it, align reordered trait labels by ID, and block missing samples. Summaries retain their declared module IDs and are explicitly exploratory and noncausal. | No network fitting or module discovery. The fixture checks interpretation and ID integrity only. |
| Coefficient orientation | Orient signed toy coefficient pairs and report descriptive ratios both including and excluding the declared discordant row. Identical retained ratios produce a quiet diagnostic without clearing validity. | The original criterion calling for human-trait coefficients remains open. No trait-specific estimates, instrumental-variable validation, or causal conclusions are provided. |

The sample/trait join reuses `alignScores` from `scripts/check-causal-receipts-and-measurement-handoffs.mjs`. The new fixture sets its own local revision labels for that call. The contrast digest is a check against stale or mismatched local payloads, not proof of source or provider authority.
