# Requirement-based phase routing

The [seven-stage loop](research-loop.md) supplies the common vocabulary. Start with the requested outcome and the current artifact state. The [granular phase map](../docs/research-subphases.md) identifies the usual route and a return condition for each of the 45 phases.

## Select an entry route

| Entry route | Start with | Continue through | Return if |
|---|---|---|---|
| Create | Goal, available inputs and acceptance checks | Plan and Test as needed, then Implement, Review and Verify the result | A readiness check fails or requested evidence is missing |
| Review or reproduce | Existing artifact and exact input revisions | Review the claim or rerun the work, then record reproducibility or limitations | The source, input or method version cannot be resolved |
| Revise | Finding, source and affected version | Implement the scoped change, rerun affected checks and verify closure | The finding points to an upstream assumption or result |
| Resume | Last verified checkpoint and unresolved work | Validate what changed, retain earlier decisions and continue at the affected step | Inputs, permissions or criteria changed since the checkpoint |

Take the shortest route that meets the requested evidence standard. Apply study approval, data access and publication requirements when the project calls for them. Missing inputs and access limitations stay visible in the output. Use Remember for decisions, checkpoints and unresolved findings. Use Improve for reusable changes, then test them on a separate case.

## Reusable card format

| Field | Contents |
|---|---|
| Route and conditions | Task type, method and current artifact state |
| Inputs and outputs | Required source versions, deliverable and what can be verified if inputs are incomplete |
| Steps and return paths | Applicable loop stages, triggers for branching and affected upstream phases |
| Checks and roles | Observable acceptance checks, producer and reviewer functions |
| Checkpoint | Verified revision, outcome, unresolved findings and next action |

## Pilot and expansion

| Phase | Route based on requirement | Verification and handoff | Delivery status |
|---|---|---|---|
| R08 Paper retrieval | Resolve identifier, fetch a permitted copy or verify an existing PDF | Checked identity and version, access outcome, local provenance and checksum when retrieved | Starter skill and card |
| R22 Dataset collection | Acquire an already authorized local file, or stop when permissions or revision are unresolved. | Version, access terms, split, digest and exact copied bytes | [Local acquisition helper](../skills/research-dataset-collection/SKILL.md); provider downloads and semantic checks planned |
| R23 Experimentation | Plan, smoke-test, execute or inspect a recorded run. A failed readiness check reopens the setup. | Reviewed inputs and baseline, run manifest, deviations and retained null or failed results | [Execution skill](../skills/research-experiment-execution/SKILL.md) and local synthetic fixture; general run automation planned |
| R25 Statistics | Plan estimates, compute from prepared data or audit existing results. Suspect data returns to R24. | Method, units, uncertainty and structured results linked to a reproducible run | Starter skill and card |
| R33 Figures | Choose a plot, flow, schematic or conceptual image based on the source artifact. For a presentation from reviewed materials, use [deck assembly](../skills/research-deck-assembly/SKILL.md) (R33.09). Upstream value issues reopen R25 or R29. | Provenance and checked output for the selected route; review the assembled deck before sharing | Starter figure planning and individually selectable [R33 bundles](../docs/skill-roadmap.md#implementation-and-packaging-boundaries) |
| R27 Computational evaluation | For a code change, demonstrate an expected failure with a frozen fixture before fixing it; characterize baseline behavior first for a refactor. | Test record with exact code and fixture revisions, commands, outcomes and tolerances | Research-engineering testing skill |
| R29 Reproduction review | Verify a recorded computational result in a fresh pass; use an evidence-only audit when execution is unavailable. | Verification receipt linked to the exact result and inputs, including discrepancies and checks not performed | Research-engineering verification skill; other methods planned |

If R23 or R27 needs a new tool, dependency or baseline implementation, start with [software selection](../skills/research-software-selection/SKILL.md). The [research software engineer](../agents/research-software-engineer.md) prepares the run instructions and tested fixture; the [reproducibility verifier](../agents/reproducibility-verifier.md) checks the exact handoff in a separate pass when warranted.

See the [pilot workflow cards](pilot-workflows.md) for the three packaged starter skills and the [planned experiment-to-claim pilot](pilot-workflows.md#experiment-to-claim-pilot). The [skill roadmap](../docs/skill-roadmap.md) maps the R23, R25 and R33 subphases to standalone skills, modes and checks. Figures and supplementary files that fail verification return to the generator or to the phase that owns the source value. Keep production and independent verification separate when the pilot or study requires it.
