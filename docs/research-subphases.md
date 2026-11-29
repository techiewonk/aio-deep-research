# Granular phase workflows

Use these subphases with the [45-phase map](research-phases.md) and the [branching workflow](../workflows/phase-routing.md). Each row describes the common path and an example of when to return to an earlier task. A study can use the applicable methods and repeat steps as its evidence changes.

| Phase | Subphases | Branch or return condition |
|---|---|---|
| R00 | Inventory existing materials; choose the research track; identify the next deliverable | Missing goal → scope the request before selecting a method |
| R01 | Record program milestones; assign owners; schedule checkpoints; record supervisor decisions | Changed requirement → reopen the milestone and dependency record |
| R02 | Map the field; generate topics; locate useful evidence; shortlist directions | Limited evidence → broaden discovery or narrow the claim |
| R03 | Check time, cost, access and expertise; compare options; choose topic and fallback | Blocked access → test an alternative data source or topic |
| R04 | Define question and contribution; set scope and exclusions; check answerability | Unanswerable question → return to scope or feasibility |
| R05 | Choose review type; define eligibility; plan search, extraction and synthesis; record amendments | Study selection needs change → revise protocol and document affected work |
| R06 | Build and pilot queries; search and export; chase citations; document coverage | Low recall for known relevant sources → revise queries and repeat affected searches |
| R07 | Normalize and deduplicate; pilot eligibility; screen; adjudicate; reconcile counts | Disagreement → adjudicate using the recorded evidence and eligibility version |
| R08 | Resolve identifiers and versions; choose an authorized source; download or register a provided copy; verify identity and hash | Mismatch → resolve identity. Restricted access → record outcome and a permitted next route |
| R09 | Pilot evidence fields; extract findings with locators; appraise methods; resolve conflicts | Unsupported extraction → recheck source and retain uncertainty when needed |
| R10 | Group comparable studies; map convergence and disagreement; choose synthesis; test sensitivity | Incompatible studies → preserve narrative or stratified synthesis |
| R11 | Find closest work; classify the gap; challenge novelty; narrow the contribution | Counterexample → update the gap, repeat search or rescope the question |
| R12 | Define constructs; map mechanisms and assumptions; compare rival accounts | Unclear construct → return to theory or measurement |
| R13 | Select confirmatory, exploratory, interpretive or formal route; specify predictions or proof obligations; link evidence | Criteria changed after outcomes → record timing and classify the affected work |
| R14 | Compare design options; identify units and controls; document inference assumptions and threats | Design cannot answer question → reopen R04 or R14 |
| R15 | Define sampling frame or case selection; justify size and precision; test attrition or power assumptions | Weak feasibility → revisit sample assumptions or design |
| R16 | Define measures; select instruments and scoring; test wording, calibration or routing; version instrument | Measurement failure → revise instrument and rerun affected checks |
| R17 | Identify applicable approvals; document consent and access; set retention, processing and release conditions | Unclear authority or access → seek the applicable decision before the affected activity |
| R18 | Map proposal or sponsor criteria; draft aims and methods; prepare budget and timeline; review | Infeasible plan → return to design, feasibility or budget |
| R19 | Freeze eligible decisions; record registration or Registered Report version; track amendments | Outcome already observed → document what was known and the appropriate status |
| R20 | Review design, analysis, approvals and feasibility; assign and verify findings | Unresolved readiness issue → return to the affected protocol section |
| R21 | Define pilot criteria; dry-run procedures; record errors and changes; retest readiness | Pilot fails → return to relevant instrument or protocol step |
| R22 | Confirm data access; recruit where applicable or acquire versioned data; record metadata; freeze raw inputs | Dataset changes → preserve the prior version and evaluate downstream effects |
| R23 | Pin baseline and controls; freeze inputs and environment; smoke-test; run; record deviations and all relevant outcomes | Smoke test fails → fix setup. Material protocol issue → reopen relevant readiness check |
| R24 | Build data dictionary; check missingness, units, duplicates and leakage; version transformations | QC fails → repair lineage or processing and revalidate data |
| R25 | Set estimand and comparisons; produce descriptives; estimate effects; calculate uncertainty; check diagnostics; export | Assumption failure → use the specified fallback or document an analysis amendment |
| R26 | Prepare permitted material; code or interpret; record reflexivity and negative cases; integrate evidence | Conflicting strands → preserve disagreement and justify joint interpretation |
| R27 | Select algorithm or formal method; set baseline or assumptions; implement or derive; test; benchmark or check proof | Invalid baseline, numerical instability or counterexample → revisit design, implementation or inference |
| R28 | Differentiate planned and exploratory work; test alternative assumptions; audit deviations | Material change in conclusion → narrow or reopen the affected claim |
| R29 | Trace results to exact inputs; rerun or retrace; compare tolerances; log discrepancies | Disagreement → classify input, implementation, inference or reporting issue and verify again |
| R30 | Map claims to evidence; compare rivals; calibrate causal language and generalizability; state limitations | Claim exceeds support → narrow claim or obtain additional evidence |
| R31 | Choose audience and article type; map venue requirements and disclosures; assemble checklist | Venue changes → reevaluate only venue-specific checks |
| R32 | Outline contribution; link claims; draft sections from study records; check consistency | Source claim missing or wrong → return to evidence or results |
| R33 | Plan figures; generate tables and plots; make flow diagrams and schematics; create conceptual imagery when useful; audit and package | Wrong source value → reopen R25 or R29. Figure-only issue → rerender and check |
| R34 | Resolve references; check passage-level support; cross-check numbers, corrections and disclosures | Unsupported or mismatched citation → amend claim or replace source with verified support |
| R35 | Freeze draft and criteria; review contribution, methods and reporting; retain dissent; assign fixes | Confirmed material issue → route to R36 and the responsible research phase |
| R36 | Map findings to changes; revise; rerun affected checks; verify closure | Revised artifact retains a material issue → carry forward the finding |
| R37 | Assemble manuscript, supplements and declarations; verify formatting and exact package; obtain appropriate authorization | Package contents change → recheck the affected files before handoff |
| R38 | Parse reviewer requests; agree on changes; revise and rebut; verify resubmission | Reviewer request changes the study claims → return to evidence or analysis |
| R39 | Compare proofs with accepted draft; verify bylines, tables and figures; record corrections and final metadata | Typesetting changes a value or interpretation → correct and recheck before approval |
| R40 | Select thesis format; map chapter contributions; synthesize across studies; track committee reviews | Cross-chapter inconsistency → reopen the relevant source chapter or analysis |
| R41 | Prepare evidence-linked questions; rehearse; track examiner requests; verify accepted corrections | Correction affects results → revisit the underlying evidence or run first |
| R42 | Assemble permitted artifacts; record versions and restrictions; deposit and confirm identifiers | Restricted material → publish an appropriate metadata or access record where allowed |
| R43 | Watch updates and citations; assess effects on claims; track corrections, responses or replication | New evidence materially changes a published result → document and route for correction |
| R44 | Save verified decisions; identify reusable failures; propose improvements; evaluate; version accepted changes | Held-out case regresses → revise or retain the earlier method |

## Experiment, statistics and figure skill boundaries

These detailed IDs are stable references for task records, findings and proposed skill bundles. Use a standalone npm skill when the work has distinct inputs, a useful deliverable and its own verification method. Closely related methods and checks can live in a parent skill.

| Subphase | Task | Inputs | Output check |
|---|---|---|---|
| R23.01 | Set baseline and controls | Protocol, outcomes and comparison | Chosen baseline and control conditions are explicit. |
| R23.02 | Freeze inputs and environment | Dataset version, code, parameters and environment | Verify input versions, seeds where applicable, and configuration. |
| R23.03 | Smoke-test the run | Frozen configuration and controlled inputs | Check dependencies, expected outputs and failure behavior before the main run. |
| R23.04 | Execute and log | Reviewed protocol and readiness evidence | Record each run ID, conditions, status, outputs and resource use. |
| R23.05 | Record deviations and retain outcomes | Run log and protocol | Keep deviations, failures, null outcomes and follow-up actions traceable. |
| R25.01 | Define analysis and comparisons | Study design, estimand or question, analysis plan | Link the planned outcome, unit and comparison to the recorded design. |
| R25.02 | Verify analysis inputs | Versioned dataset and codebook | Check units, denominators, exclusions, missingness and leakage where applicable. |
| R25.03 | Generate descriptive statistics and estimates | Verified inputs and method | Record method, effects, uncertainty and tests where appropriate. |
| R25.04 | Check diagnostics and sensitivity | Primary analysis output and assumptions | Record affected results, uncertainty and material deviations. |
| R25.05 | Export the structured results ledger | Checked estimates, analysis code and run record | Recalculate material values from the recorded inputs and method. |
| R33.01 | Plan a figure or table | Venue needs, intended claim and source artifacts | Choose the route and locate the source version. |
| R33.02 | Generate statistical tables | Structured results ledger | Values, denominators, intervals and labels match the ledger. |
| R33.03 | Generate statistical plots | Structured results and presentation requirements | Values, uncertainty, units and scales match the analysis. Preserve the plot source. |
| R33.04 | Generate research flow diagrams | Screening records, participant counts or a documented procedure | Preserve editable source. Reconcile counts or match workflow steps. |
| R33.05 | Generate scientific schematics | Reviewed methods or conceptual model | Components, relationships and labels match the source description. |
| R33.06 | Generate illustrative images | Illustration brief and permitted references | Record generation provenance and disclosure where applicable. Empirical images trace to documented observations or datasets. |
| R33.07 | Audit figures and tables | Visuals, captions and source outputs | Check figures against source values and verify labels, captions and accessibility. |
| R33.08 | Prepare supplements and exports | Audited assets and venue requirements | Cross-references, file formats and source versions match the exact submitted package. |
| R33.09 | Assemble a research deck | Reviewed slide content and versioned research artifacts | Slide claims and visuals trace to reviewed inputs. Check the assembled deck for readability before sharing. |

The [first full pilot](../workflows/pilot-workflows.md#experiment-to-claim-pilot) preserves this chain across artifacts:

`reviewed protocol → experiment manifest → structured statistics → table and plot → manuscript claim → evidence review → independent verification`

See the [skill roadmap](skill-roadmap.md#implementation-and-packaging-boundaries) for proposed npm bundle IDs and current implementation status.

Use the reviewed screening or study record for flow diagrams, reviewed methods for schematics and an illustration brief with a provenance record for conceptual figures. Verification failures return to the phase that owns the affected artifact.
