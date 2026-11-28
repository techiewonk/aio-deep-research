# Pilot workflow cards

Use the [research loop](research-loop.md) to decide how much planning, review and verification the task needs. Each card names the source skill, available entry points, branching conditions and completion evidence.

| Card | Entry routes | Branch and return conditions | Completion evidence |
|---|---|---|---|
| **R08 Paper retrieval** · [skill](../skills/research-paper-retrieval/SKILL.md) | Resolve an identifier, retrieve full text, or audit a held copy | Use an existing copy when supplied. Otherwise resolve identity and look for a permitted version. An identity mismatch returns to resolution. An inaccessible item stays in the ledger. | One retrieval outcome per requested paper, with identity, version, source and checksum when downloaded |
| **R25 Statistics** · [skill](../skills/research-statistical-analysis/SKILL.md) | Plan analysis, estimate from prepared data, or audit existing results | Choose a method based on design, assumptions and the question. Failed data-quality checks return to data preparation. A design issue reopens the analysis plan. Retain valid null findings. | Results, uncertainty and diagnostics linked to the exact input and run |
| **R33 Figures** · [planning skill](../skills/research-figure-planning/SKILL.md) | Plan, review, or revise the visual brief; dispatch creation only if the corresponding generator is implemented | Route structured statistics to tables and plots, participant or screening counts to a flow, a reviewed method to a schematic, and a brief to conceptual illustration. A source-value error returns to R25, not to manual editing of the export. | A planning task closes with a visual type, required source revision, checks and export requirements. A creation task additionally needs reproducible or editable source, provenance and a checked export. |

## Experiment-to-claim pilot

The [bundled synthetic pilot](../examples/synthetic-experiment/README.md) runs locally and rechecks all five artifacts. It recalculates the exact R23 fixture into an R25 ledger, renders a CSV table and SVG plot, and audits a constrained descriptive claim. The fixture tests the handoff and failure behavior, not independent scientific judgment or general-purpose analysis. For real work, freeze a reviewed protocol and baseline before execution, keep operator and verifier separate, and choose review or resume routes from [phase routing](phase-routing.md).

| Step | Input → output | Acceptance and return path |
|---|---|---|
| R23.01–05 run | Reviewed protocol, baseline, frozen data/code/environment → versioned manifest, outputs and deviations | Smoke-test setup. Record conditions, failed runs and valid null results separately. A missing or wrong input returns to setup; do not run unapproved inputs. |
| R25.01–05 estimate | Analysis-ready dataset, run manifest and analysis plan → structured estimates, intervals, tests where appropriate, diagnostics and sensitivity notes | Recalculate primary values. Invalid dataset returns to R24; an unsupported comparison reopens the analysis plan. |
| R33.02 and R33.03 render | Exact results ledger → reproducible statistical table **and** plot | Both agree with estimates, uncertainty, denominators or units and reporting labels. A rendering defect returns to the relevant generator; a data defect returns to R25. |
| R30/R32/R34 claim and evidence review | Verified results and rendered outputs → manuscript claim and finding records | Claim points to exact result and visual locators; direction, scope, uncertainty and units are preserved. A problem with interpretation returns to the claim or analysis owner. |
| R29/R36 verify and close | Frozen inputs, code, exports and revised claim → independent rerun and verification receipt | Reproduce material outputs within recorded tolerances. Record discrepancies or limitations. Close each serious finding only against the checked revision; keep unresolved findings visible. |

Seed a stale input revision, a mismatched figure value or unit, and a claim that overstates what the result supports. A valid null must remain a valid result. Save the last verified checkpoint with unresolved findings and reopen affected checks when an input, approval or acceptance criterion changes.

Outside the statistics chain, R33.04–08 now have bounded helpers: a [serial flow](../skills/research-flow-diagrams/SKILL.md) from reconciled counts, a [directed schematic](../skills/research-scientific-schematics/SKILL.md) from an exact method record, a [labeled conceptual SVG](../skills/research-conceptual-illustrations/SKILL.md) from a brief, an [exact-file audit](../skills/research-figure-audit/SKILL.md), and [local supplement staging](../skills/research-supplement-packaging/SKILL.md). None is interchangeable with a statistical plot. Multi-arm and procedural flows, general illustration, and semantic/accessibility and submission decisions are not automated by these helpers.

Specialist roles are in [agents](../agents/research-planner.md). Use the [evidence reviewer](../agents/evidence-reviewer.md), [reproducibility verifier](../agents/reproducibility-verifier.md), or [visualization reviewer](../agents/visualization-reviewer.md) when a task merits a separate review pass.
