# AIO Deep Research: Planning

33 research skills for Claude covering scoping a project, framing questions, searching and screening literature, extracting evidence, and designing studies. Each skill is a written method with worked examples. Version 1.2.0.

Part of AIO Deep Research. The companion plugins **AIO Deep Research: Analysis** (`aio-deep-research-analysis`) and **AIO Deep Research: Publishing** (`aio-deep-research-publishing`) cover the rest of the research lifecycle; install the ones you need.

## What it does

Ask for a research task in plain language, for example "screen these abstracts against my inclusion criteria and give me reconciled flow counts", or call a skill by name. Claude follows the matching method and keeps exact sources, locators, and revisions with each result.

## Data it sends

None. This plugin contains only Markdown guides, JSON and YAML examples, and images. It has no code, makes no network requests, and collects nothing. See the [privacy note](https://github.com/techiewonk/aio-deep-research/blob/main/PRIVACY.md) and [terms of use](https://github.com/techiewonk/aio-deep-research/blob/main/TERMS.md).

## Full edition

Some guides mention local scripts that check results, such as reproducibility and claim checks. Those scripts ship in the full aio-deep-research plugin, available from the project's GitHub marketplace and npm; see the [project README](https://github.com/techiewonk/aio-deep-research#readme).

## Skills

### Orientation

- `research-intake`: Scope a new research project.
- `research-supervision-milestones`: Plan research supervision milestones.
- `research-task-contracts`: Define a checkable research task contract.

### Direction

- `research-topic-exploration`: Explore candidate research topics.
- `research-topic-feasibility`: Compare feasibility and choose a fallback.
- `research-question-framing`: Frame a bounded research question.
- `research-novelty-challenge`: Challenge a claim of novelty.

### Evidence

- `research-paper-retrieval`: Resolve source identity and retrieve accessible paper versions.
- `research-study-screening`: Validate study decisions and produce reconciled flow counts.
- `research-evidence-extraction`: Pin an excerpt to exact UTF-8 source bytes and locators.
- `research-review-protocol`: Specify a review protocol before screening.
- `research-scholarly-search`: Design and record a replayable scholarly search.
- `research-bibliography-management`: Normalize and maintain research bibliographic records.
- `research-study-appraisal`: Appraise the methods and limitations of a study.
- `research-evidence-synthesis`: Synthesize eligible studies and conflicting evidence.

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
