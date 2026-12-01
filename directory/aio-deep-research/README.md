# AIO Deep Research

82 research skills for Claude: scoping a project, searching and screening literature, extracting evidence, designing studies, analysing data, planning figures, checking claims against evidence, and preparing submissions. Each skill is a written method with worked examples. Version 1.0.0.

## What it does

Ask for a research task in plain language, for example "screen these abstracts against my inclusion criteria and give me reconciled flow counts", or call a skill by name. Claude follows the matching method and keeps exact sources, locators, and revisions with each result.

## Data it sends

None. This plugin contains only Markdown guides, JSON and YAML examples, and images. It has no code, makes no network requests, and collects nothing. See the [privacy note](https://github.com/techiewonk/aio-deep-research/blob/main/PRIVACY.md).

## Full edition

Some guides mention local scripts that check results, such as reproducibility and claim checks. Those scripts ship in the full aio-deep-research plugin, available from the project's GitHub marketplace and npm; see the [project README](https://github.com/techiewonk/aio-deep-research#readme).

## Skills

### Evidence

- `research-paper-retrieval`: Resolve source identity and retrieve accessible paper versions.
- `research-study-screening`: Validate study decisions and produce reconciled flow counts.
- `research-evidence-extraction`: Pin an excerpt to exact UTF-8 source bytes and locators.
- `research-review-protocol`: Specify a review protocol before screening.
- `research-scholarly-search`: Design and record a replayable scholarly search.
- `research-bibliography-management`: Normalize and maintain research bibliographic records.
- `research-study-appraisal`: Appraise the methods and limitations of a study.
- `research-evidence-synthesis`: Synthesize eligible studies and conflicting evidence.

### Analysis

- `research-statistical-analysis`: Generate reproducible statistical results and uncertainty.
- `research-code-testing`: Test a research-code change against explicit expectations and frozen fixtures.
- `research-code-verification`: Independently rerun research code and verify recorded outputs against a contract.
- `research-model-training`: Fit and evaluate a local model baseline with explicit split checks.
- `research-qualitative-analysis`: Interpret qualitative evidence with an audit trail.
- `research-mixed-methods-integration`: Integrate evidence from distinct research methods.
- `research-result-reproduction`: Reproduce a recorded research result independently.
- `research-sensitivity-analysis`: Check how assumptions and deviations change conclusions.
- `research-claim-interpretation`: Calibrate a research claim to the evidence.
- `research-algorithm-selection`: Choose an algorithm and defensible baseline.
- `research-algorithm-implementation`: Implement a bounded research algorithm.
- `research-algorithm-benchmarking`: Benchmark algorithms against a fixed comparison.
- `research-formal-evaluation`: Check a formal, theoretical or symbolic result.
- `research-model-development`: Design a model and evaluation protocol before training.
- `research-model-evaluation`: Evaluate a frozen model on approved data.
- `research-code-review`: Review a research code change before accepting results.
- `research-run-comparison`: Compare recorded run histories at the same step without promoting proxy results.

### Publication

- `research-figure-planning`: Route statistical figures, flows, schematics, and illustrations.
- `research-statistical-tables`: Render a reproducible statistical table from a versioned results ledger.
- `research-statistical-plots`: Plot paired differences from a versioned synthetic results ledger.
- `research-claim-audit`: Check claims against exact evidence; verify the paired pilot's claim record.
- `research-flow-diagrams`: Reconcile a serial screening or participant ledger and emit an editable flow.
- `research-scientific-schematics`: Render an editable directed method schematic with versioned source provenance.
- `research-conceptual-illustrations`: Render a labeled three-panel conceptual image from an approved brief.
- `research-figure-audit`: Audit exact figure, source and caption files before manual review.
- `research-supplement-packaging`: Stage a local set of reviewed supplements with exact digests.
- `research-venue-selection`: Compare publication venues and reporting requirements.
- `research-manuscript-drafting`: Draft a manuscript from a verified evidence set.
- `research-citation-verification`: Check citation identity and passage support.
- `research-manuscript-peer-review`: Conduct a structured internal manuscript review.
- `research-revision-verification`: Verify closure on a revised research artifact.
- `research-submission-packaging`: Prepare a submission candidate for owner approval.
- `research-reviewer-response`: Respond to external peer-review findings.
- `research-proof-review`: Check publication proofs against approved files.
- `research-deck-assembly`: Assemble a local research deck from reviewed materials with traceable sources.

### Execution

- `research-software-selection`: Evaluate reusable research software and record the versioned reuse decision.
- `research-experiment-execution`: Record an experiment and verify a local synthetic run with pinned inputs.
- `research-dataset-collection`: Collect an authorized local dataset file with a pinned digest and acquisition receipt.
- `research-pilot-readiness`: Test whether an instrument or procedure is ready.
- `research-dataset-discovery`: Compare candidate datasets before transfer.
- `research-study-data-collection`: Record authorized study data collection.
- `research-data-preparation`: Prepare an analysis-ready dataset with exact lineage.
- `research-data-quality-audit`: Audit dataset quality before inference.

### Orientation

- `research-intake`: Scope a new research project.
- `research-supervision-milestones`: Plan research supervision milestones.
- `research-task-contracts`: Define a checkable research task contract.

### Direction

- `research-topic-exploration`: Explore candidate research topics.
- `research-topic-feasibility`: Compare feasibility and choose a fallback.
- `research-question-framing`: Frame a bounded research question.
- `research-novelty-challenge`: Challenge a claim of novelty.

### Design

- `research-theory-mapping`: Map a theory, mechanism or contribution model.
- `research-hypothesis-formulation`: Specify hypotheses, propositions or proof obligations.
- `research-study-design`: Design a study with defensible comparisons.
- `research-sample-justification`: Justify sample size, precision or case selection.
- `research-ethics-and-data-governance`: Record ethics and data governance decisions.
- `research-proposal-and-funding`: Prepare a research proposal and funding rationale.
- `research-preregistration`: Freeze confirmatory choices and document amendments.
- `research-protocol-review`: Review a protocol before execution.
- `research-instrument-design`: Design and check a versioned research instrument.

### Doctoral completion

- `research-thesis-assembly`: Assemble a coherent thesis from versioned work.
- `research-viva-preparation`: Prepare an evidence-linked defense.
- `research-defense-corrections`: Track and verify examiner-requested corrections.

### Release

- `research-artifact-deposit`: Prepare an approved archival deposit.

### After publication

- `research-post-publication-monitoring`: Monitor a publication and its research artifacts.
- `research-correction-assessment`: Assess a possible correction to published research.

### Across all phases

- `research-workflow-routing`: Choose and re-enter a research workflow.
- `research-context-budgeting`: Bound context while retaining research evidence.
- `research-checkpoint-resume`: Resume from a verified artifact checkpoint.
- `research-decision-memory`: Remember a scoped research decision.
- `research-skill-authoring`: Author a standalone research skill.
- `research-skill-audit`: Audit the skill catalog for overlap and readiness.
- `research-skill-evaluation`: Evaluate a proposed skill change against a baseline.
- `research-package-release-review`: Review the exact package before npm or host release.
- `research-evidence-index`: Link versioned evidence already on hand and run scoped historical queries without changing the linked records.

## Support

Open an issue at https://github.com/techiewonk/aio-deep-research/issues. Licensed under Apache-2.0.
