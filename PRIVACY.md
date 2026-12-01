# Privacy

aio-deep-research and all of its plugins do not collect, store, or send personal data. There is no account, no telemetry, and no analytics. This applies to every way the project is distributed:

- the npm package `aio-deep-research`;
- the full Claude Code and Codex plugins on the GitHub `codex-marketplace` branch;
- the guides-only Claude directory editions: **AIO Deep Research: Planning**, **AIO Deep Research: Analysis**, and **AIO Deep Research: Publishing**;
- the **AIO Deep Research** listing in the OpenAI plugin directory.

## What the skills contain

- **Guides-only directory editions:** Markdown guides, JSON and YAML examples, and images. They contain no code and make no network requests.
- **Full edition (npm, the GitHub marketplace, and the OpenAI plugin directory):** the same guides plus small local scripts that check research outputs on your machine. One optional helper, used by the paper-retrieval and dataset-collection skills, downloads a single pinned public file (such as an arXiv PDF) when you or your assistant run it. Nothing else contacts a server.

## Your assistant

The skills are instructions for the AI assistant you already use, such as Claude or Codex. What that assistant reads, sends, or stores is governed by its provider's privacy policy and your settings, not by this project.

## Your research data

Files you work on stay where you keep them. The skills ask your assistant to record exact sources and revisions in your own project; aio-deep-research does not receive copies.

## Changes

Changes to this note are recorded in the repository history and summarized in the [changelog](CHANGELOG.md).

## Contact

Questions or concerns: open an issue at https://github.com/techiewonk/aio-deep-research/issues.
