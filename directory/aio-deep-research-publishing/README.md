# AIO Deep Research: Publishing

28 research skills for Claude covering figures, tables, claim checks, manuscripts, submissions, theses, releases, and post-publication corrections. Each skill is a written method with worked examples. Version 1.2.0.

Part of AIO Deep Research. The companion plugins **AIO Deep Research: Planning** (`aio-deep-research-planning`) and **AIO Deep Research: Analysis** (`aio-deep-research-analysis`) cover the rest of the research lifecycle; install the ones you need.

## What it does

Ask for a research task in plain language, for example "screen these abstracts against my inclusion criteria and give me reconciled flow counts", or call a skill by name. Claude follows the matching method and keeps exact sources, locators, and revisions with each result.

## Data it sends

None. This plugin contains only Markdown guides, JSON and YAML examples, and images. It has no code, makes no network requests, and collects nothing. See the [privacy note](https://github.com/techiewonk/aio-deep-research/blob/main/PRIVACY.md) and [terms of use](https://github.com/techiewonk/aio-deep-research/blob/main/TERMS.md).

## Full edition

Some guides mention local scripts that check results, such as reproducibility and claim checks. Those scripts ship in the full aio-deep-research plugin, available from the project's GitHub marketplace and npm; see the [project README](https://github.com/techiewonk/aio-deep-research#readme).

## Skills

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
- `research-section-writing`: Write a manuscript section that does its job, one point per paragraph.
- `research-contribution-narrative`: Frame a manuscript around its strongest supported contribution without hiding limitations.
- `research-citation-verification`: Check citation identity and passage support.
- `research-manuscript-peer-review`: Conduct a structured internal manuscript review.
- `research-adversarial-review`: Challenge a research argument as a devil's advocate.
- `research-revision-verification`: Verify closure on a revised research artifact.
- `research-submission-packaging`: Prepare a submission candidate for owner approval.
- `research-ai-use-disclosure`: Record AI tool use and check the disclosure statement against the venue policy.
- `research-reviewer-response`: Respond to external peer-review findings.
- `research-proof-review`: Check publication proofs against approved files.
- `research-deck-assembly`: Assemble a local research deck from reviewed materials with traceable sources.

### Doctoral completion

- `research-thesis-assembly`: Assemble a coherent thesis from versioned work.
- `research-viva-preparation`: Prepare an evidence-linked defense.
- `research-defense-corrections`: Track and verify examiner-requested corrections.

### Release

- `research-artifact-deposit`: Prepare an approved archival deposit.

### After publication

- `research-post-publication-monitoring`: Monitor a publication and its research artifacts.
- `research-correction-assessment`: Assess a possible correction to published research.

## Support

Open an issue at https://github.com/techiewonk/aio-deep-research/issues. Licensed under Apache-2.0.
