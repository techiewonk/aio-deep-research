# AIO Deep Research: Analysis

25 research skills for Claude covering running experiments, collecting and preparing data, statistics, qualitative and mixed methods, and verifying research code. Each skill is a written method with worked examples. Version 1.2.0.

Part of AIO Deep Research. The companion plugins **AIO Deep Research: Planning** (`aio-deep-research-planning`) and **AIO Deep Research: Publishing** (`aio-deep-research-publishing`) cover the rest of the research lifecycle; install the ones you need.

## What it does

Ask for a research task in plain language, for example "screen these abstracts against my inclusion criteria and give me reconciled flow counts", or call a skill by name. Claude follows the matching method and keeps exact sources, locators, and revisions with each result.

## Data it sends

None. This plugin contains only Markdown guides, JSON and YAML examples, and images. It has no code, makes no network requests, and collects nothing. See the [privacy note](https://github.com/techiewonk/aio-deep-research/blob/main/PRIVACY.md) and [terms of use](https://github.com/techiewonk/aio-deep-research/blob/main/TERMS.md).

## Full edition

Some guides mention local scripts that check results, such as reproducibility and claim checks. Those scripts ship in the full aio-deep-research plugin, available from the project's GitHub marketplace and npm; see the [project README](https://github.com/techiewonk/aio-deep-research#readme).

## Skills

### Execution

- `research-software-selection`: Evaluate reusable research software and record the versioned reuse decision.
- `research-experiment-execution`: Record an experiment and verify a local synthetic run with pinned inputs.
- `research-dataset-collection`: Collect an authorized local dataset file with a pinned digest and acquisition receipt.
- `research-pilot-readiness`: Test whether an instrument or procedure is ready.
- `research-dataset-discovery`: Compare candidate datasets before transfer.
- `research-study-data-collection`: Record authorized study data collection.
- `research-data-preparation`: Prepare an analysis-ready dataset with exact lineage.
- `research-data-quality-audit`: Audit dataset quality before inference.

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

## Support

Open an issue at https://github.com/techiewonk/aio-deep-research/issues. Licensed under Apache-2.0.
