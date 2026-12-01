# Research skill roadmap

The 45 doctoral and publication phases and the seven-stage research loop describe different things. A phase says what work the researcher is doing. The loop says how to plan, execute and verify that work. The hierarchy below groups reusable methods that may recur across phases. Source inventories and reviewed examples are kept in the source checkout; they do not form part of the package.

| Level | Candidate contents | When to promote |
|---|---|---|
| Broad family | Research direction, study design, statistics, scientific visuals, publication, and related areas | Use for navigation, phase routing and proposed install groups. A family can have multiple standalone skills. |
| Standalone skill | A workflow with a clear request, inputs, deliverable and acceptance check | Make separately discoverable when a scholar can ask for it on its own and its output is useful on its own. |
| Sub-skill or mode | A variant with shared inputs and outputs, such as an uncertainty-interval or survey-weighting mode | Keep in the parent skill's references initially. Promote after repeated standalone requests, a distinct permission boundary or a distinct artifact contract. |
| Sub-sub-skill or check | A specific operation such as reconcile exclusion counts, validate units or align a citation locator | Use a concise checklist, template or deterministic helper. Give it a stable ID where a review finding needs to refer to it. |
| Agent role | A specialist responsible for applying one or more skills and returning an accountable handoff | Add when judgment, independent review or separate permissions materially improve the work. |

## Proposed families, skills and granular work

| Broad family | Main phases | Candidate standalone skills | Sub-skills and granular checks |
|---|---|---|---|
| Research direction and supervision | R00–R04, R11 | Research intake, topic feasibility, question framing, novelty challenge, progress tracking | Intake → inventory artifacts → confirm study boundary. Topic comparison → score access and practical limits → record rejected alternatives. Novelty → nearest work → counterexample search → bounded claim. |
| Literature discovery and source management | R05–R06, R08 | Review protocol, scholarly search, bibliography and source audit | Query design → controlled terms and synonyms → preserve exact executed query. Citation chasing → backward and forward checks → deduplicate source identifiers. Source audit → version and retraction checks → exact locator and access state. |
| Screening, extraction and synthesis | R07, R09–R10 | Screen studies, extract and appraise evidence, synthesize studies | Screening → calibrate eligibility → adjudicate disputes → reconcile counts. Extraction → capture locators and judgments → verify supporting passages. Synthesis → assess comparability → choose narrative or pooling route → sensitivity check. |
| Theory, study design and protocol | R12–R15, R17–R20 | Map theory, design a study, justify sampling, govern research data, prepare a proposal and registration, review protocol | Theory → assumptions and rivals → prediction or proof obligation. Study design → units and comparison → identification assumptions. Sampling → precision or power → scenario checks. Protocol → timeline, rights and approvals → dated amendments. |
| Survey, qualitative and mixed methods | R16, R21, R26 | Design instruments, pilot surveys, qualitative interpretation, mixed-method integration | Instrument → item-to-construct mapping → wording and skip-logic check. Qualitative interpretation → codebook or memos → negative cases. Integration → joint display → explain mixed evidence. |
| Experimentation and research data | R21–R24, R27–R29 | Run experiments, log experiments, audit data, benchmark computation, reproduce results | Experiments → pin controls, inputs and conditions → smoke test → production run → capture deviations. Data QC → duplicates, missingness, units and leakage. Reproduction → exact rerun → compare with tolerance → record substitutions separately. |
| Statistics and interpretation | R15, R24–R25, R28–R30 | Plan and execute analysis, estimate effects, perform sensitivity analysis, interpret findings | Descriptive statistics → sample counts and denominators. Model or test selection → assumptions and diagnostics. Estimation → effect, uncertainty and units. Sensitivity → changes in conclusion. Export → machine-readable result linked to input and run IDs. |
| Scientific tables and figures | R33, R34, R39 | Generate results tables, generate statistical plots, audit publication figures | Table → precision and row labels → consistency check. Plot → mapping and scale → intervals and units. Figure audit → numerical cross-check → accessibility → exact export version. |
| Flow diagrams, schematics and illustration | R33, R39 | Generate research flow diagrams, generate method schematics, create labeled conceptual illustrations | Flows → choose selection, participant or method type → reconcile counts or steps. Schematics → identify components and edges → editable layers and rendered label review. Illustration → permitted references and origin record → disclosure review. |
| Scholarly writing and integrity | R30, R32, R34, R36 | Draft manuscript sections, verify citations, audit claims, revise drafts | Drafting → map claim to section → preserve qualifications. Citation audit → identifier verification → passage-level support. Numeric audit → match text to results and rendered figures. Revision → link changed evidence and exact passages. |
| Publication and peer review | R31, R35–R39 | Select venue, review manuscript, prepare submission, respond to reviewers, check proofs | Venue → article type, checklist and policy record. Peer review → role-specific findings → adjudication → verified closure. Rebuttal → comment-to-change mapping. Proofs → baseline version, values, byline and disclosures. |
| Doctoral completion, open science and follow-up | R40–R43 | Assemble thesis, prepare viva, package release, follow post-publication changes | Thesis → chapter and cross-study contribution map. Viva → question and evidence locator → correction version. Deposit → released versions and access → verify identifiers. Follow-up → assess updates → map correction to affected claims. |
| Coordination, memory and improvement | R00–R01, R44 and shared | Route research tasks, preserve project decisions, compare skills, evaluate changes | Routing → applicability and reviewer selection. Memory → source and status → supersession. Evaluation → fixture and grader → compare against baseline → record failures and review proposed changes. |

## Acquisition, algorithms and engineering additions

The [delivery plan](delivery-plan.md#capability-coverage) covers acquisition, algorithms and engineering without changing the existing 45 phase IDs.

| Capability | Classification in the hierarchy |
|---|---|
| Dataset collector | Standalone in experimentation and research data. Discovery and acquisition can run independently. |
| Research-paper downloader | Standalone in literature and sources. Search, full-text retrieval and extraction have separate handoffs. |
| Algorithms | Shared research family spanning classical and domain-specific algorithms, numerical and statistical methods, optimization, simulation, formal methods, and AI/ML. The AI/ML track includes model development, training, fine-tuning and evaluation. |
| Research code development | Reusable engineering pack for implementation, testing, review and verification. |
| Token and context economy | Shared workflow capability with on-demand retrieval and evaluation of cost versus evidence quality. |
| Skill standards | Shared authoring kit for discovery, boundaries, examples and regressions. |
| Task standards | Shared artifact contracts for plans, inputs, outputs, evidence, status and resumption. |

## The key experiment-to-publication handoff

1. **Experimentation** produces a run manifest and outputs with exact versions, including null and failed attempts.
2. **Statistics** converts frozen results into estimates, diagnostics and a machine-readable results ledger.
3. **Scientific tables and plots** use that ledger as input. A value must trace to the original result.
4. **Flow diagrams and schematics** use a screening ledger, study flow or reviewed procedure as their source of truth.
5. **Conceptual illustration** uses a separate brief and origin record. Document observations with their actual evidence.
6. **Manuscript** links claims to their evidence and visuals. A reviewer can challenge the inputs, interpretation or published representation separately.

This is a boundary proposal for discussion. Detailed implementation and npm unit decisions follow agreement on the hierarchy and roles.

## Implementation and packaging boundaries

The local foundation packages three `starter` skills (paper retrieval, statistical analysis and figure planning) and three opt-in `research-engineering` skills (software selection, code testing and code verification). Both packs retain their three skills. The individually selectable experiment, tables, plots, and claim-audit bundles and the R25 analysis script also support the [synthetic pilot](../examples/synthetic-experiment/README.md). The pilot does not change the default install.

| Phase | Standalone bundle ID | Status and boundary |
|---|---|---|
| R23.01–05 | `research-experiment-execution` | Bundled guidance and runnable synthetic fixture. The local runner records a paired calculation and checks it against exact inputs; general protocol execution and deviation handling stay in the broader pilot plan. |
| R25.01–05 | `research-statistical-analysis` | Existing guidance and a runnable paired synthetic results ledger. General analysis, inference and diagnostics still require an appropriate method and validation. |
| R33.01 | `research-figure-planning` | Existing guidance for selecting a route, source and visual requirements; not a generator. |
| R33.02 | `research-statistical-tables` | Runnable CSV for the paired pilot. Validate metric values, units and the source digest. Other reporting formats and inferential summaries remain planned. |
| R33.03 | `research-statistical-plots` | Runnable one-axis SVG for paired differences in the pilot. General plot families and uncertainty visualizations remain planned. |
| R33.04 | `research-flow-diagrams` | Runnable, editable Mermaid for reconciled serial screening or participant counts. Multi-arm and process-only rendering remain planned. |
| R33.05 | `research-scientific-schematics` | Runnable directed Mermaid from a versioned method record; verify relationships and labels against the reviewed source. |
| R33.06 | `research-conceptual-illustrations` | Runnable labeled three-panel SVG with brief and renderer digests. General image generation and empirical imagery are outside this tool. |
| R33.07 | `research-figure-audit` | Runnable exact-byte audit for exports, source files and captions; semantic, visual and accessibility review remain explicit human checks. |
| R33.08 | `research-supplement-packaging` | Runnable local staging with reviewed file hashes, requirements revision and receipt. Venue assessment and submission are not automated. |
| R33.09 | [`research-deck-assembly`](../skills/research-deck-assembly/SKILL.md) | Individually selectable local assembly from reviewed inputs. Check slide content, source links and readability before sharing; assembly is not independent evidence review. |
| R44 | [`research-evidence-index`](../skills/research-evidence-index/SKILL.md) | Opt-in, read-only linkage of versioned evidence already on hand. Query recorded links within a defined scope at a historical point. The index does not infer relationships, grant approval, or require a graph service. |

The [delivery plan](delivery-plan.md) tracks full capability coverage and the order in which proposed bundles earn release status. The [subphase map](research-subphases.md#experiment-statistics-and-figure-skill-boundaries) owns the detailed IDs.

Use the [requirement-based workflow](../workflows/phase-routing.md) to choose which sub-skills apply. Keep a workflow or check inside its parent bundle when it shares the same inputs, deliverable and acceptance criteria. Promote a separate npm skill when it has a distinct request and output with an observable verification method. Use one canonical set of skills in the repository so the workflow and package stay aligned.
