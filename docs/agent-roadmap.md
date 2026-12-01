# Research agent roadmap

A role owns a decision or handoff, while a skill supplies the method. Use a single role or inline pass for small tasks and separate passes when the study or manuscript benefits from distinct judgments. The table includes both available definitions and proposed roles.

| Agent role | Main skills it can use | Handoff or decision evidence | Suggested scope |
|---|---|---|---|
| Research planner and coordinator | Intake, topic framing, milestone planning, workflow routing | Scoped question, selected phases, dependencies and required review roles | First pilot |
| Literature search specialist | Review protocol, source search, citation chasing | Reproducible search log and evidence coverage notes | First pilot |
| Screening and evidence specialist | Deduplication, screening, extraction, appraisal and synthesis | Inclusion ledger, extraction matrix and flags for adjudication | First pilot |
| Research gap challenger | Closest-work comparison, novelty challenge, rival explanations | Evidence-linked challenge and the strongest claim the evidence supports | First pilot |
| Research methodologist | Study design, sample justification, protocol review | Design findings, assumptions and pre-data readiness issues | First pilot |
| Statistics and inference reviewer | Analysis plan, checks, effects, interpretation and sensitivity | Quantitative findings with assumptions, numerical trace and closure criteria | First pilot |
| Data steward | Access, consent records, dataset lineage, privacy and release metadata | Data management and permissions record for authorized human review | Method pack |
| Survey and qualitative specialist | Instrument design, pilot checks, qualitative and mixed methods | Instrument findings, evidence trail and negative cases | Method pack |
| Experiment operator | Experiment setup, run and deviation logging | Run manifest, failure state and deviations | First pilot |
| Reproducibility verifier | Result audit, clean reruns and provenance | Per-result verified, discrepant or access-limited finding | First pilot |
| Scientific visualization specialist | Tables, plots, flow diagrams, schematics and visual QA | Editable figure assets with provenance and rendering checks | Publication pack |
| Citation and research integrity auditor | Citation checking, numerical consistency, disclosure review | Claim-level findings for evidence, numbers and limitations | First pilot |
| Manuscript editor and venue reviewer | Argument structure, section drafting, fit and reporting | Reviewed draft or submission readiness checklist | Publication pack |
| Peer review adjudicator | Method, evidence and contribution reviews, revisions and re-review | Findings register with disagreement, severity, ownership and closure | Publication pack |
| Publication and release coordinator | Submission preparation, proofs, deposit and corrections | Versioned package for author approval and release record | Publication pack |
| Thesis and viva coach | Thesis composition, mock defense and corrections | Cross-chapter issues and evidence-linked examiner questions | Doctoral pack |
| Project memory steward | Scoped records, handoffs, superseding decisions | Verified decisions, outstanding issues and next actions | First pilot |
| Skill evaluator and maintainer | Compare tools, evaluate fixtures and review skill updates | Regression and comparison results with pinned versions | First pilot |
| Dataset and full-text acquisition specialist | Dataset search, permitted transfers, paper downloads and source identity checks | Acquisition manifests, file provenance and access limitations | Method pack |
| Research software and algorithm engineer | Algorithm design and selection, implementation, fixtures, experiment instrumentation and benchmarking. In the AI/ML track, coordinate model development and training. | Tested code or model artifacts, frozen configurations and rerun instructions for the verifier | Method pack |

## Role boundaries

- The operator records how the research ran. The reproduction verifier uses a fresh pass and checks the recorded inputs and results.
- The peer review adjudicator retains evidence and serious disagreement. The authorized human records consequential decisions, including approval, submission and publication.
- An uncertain citation, inaccessible result or reviewer disagreement remains visible. Record review independence and agreement from how runs were conducted.
- Provider-specific agent files can be generated from a portable role definition after actual host behavior has been tested. Proposed fields are role ID, trigger, permitted inputs and tool scope, eligible skills, expected handoff, escalation criteria and review separation.

Source inventories and role comparisons are maintained separately in the source checkout and are not needed to use these roles.

## Included role definitions

The package contains **21 portable role definitions**, including the repository/npm maintainer described below. Run `aio-deep-research list --agents` for the canonical role-to-skill mapping. The skill installer does not register roles. The [host builder](host-compatibility.md) can include compatible roles only on explicit request. Selected handoffs appear below.

| Role file | Initial responsibility |
|---|---|
| [Research planner](../agents/research-planner.md) | Scope and route the task. |
| [Evidence reviewer](../agents/evidence-reviewer.md) | Check source identity and claim support. |
| [Research software engineer](../agents/research-software-engineer.md) | Select and test research software and hand off a runnable, versioned target. |
| [Experiment operator](../agents/experiment-operator.md) | Freeze inputs, record the run and hand off a reproducible result. |
| [Reproducibility verifier](../agents/reproducibility-verifier.md) | Independently check results against the exact inputs and versions. |
| [Visualization reviewer](../agents/visualization-reviewer.md) | Review rendered figures and their source record. |

## Repository and npm release maintainer

This additional proposed maintenance role is separate from the 20 research roles above and from the coordinator who prepares papers or research artifacts for publication. The maintainer assesses branch and CI readiness, version/lockfile alignment, tarball contents, license notices, and isolated install behavior. Hand off the exact candidate archive and verification receipt to the repository/package owner. The maintainer does not publish, approve a release, modify remotes, or change history without explicit authorization. See the [npm release runbook](npm-release.md).

For the [experiment-to-claim pilot](../workflows/pilot-workflows.md#experiment-to-claim-pilot), have the operator record the run and a separate verifier rerun it. Assign statistics, visualization and evidence review passes as required by the selected stage, rather than requiring every proposed role for every task.
