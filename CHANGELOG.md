# Changelog

## 1.2.0

- **New skill `research-ai-use-disclosure` (R37), 86 in total:** keep a log of AI tool use (tool, version, purpose, affected sections, human review), read the venue's policy, and draft a disclosure statement from the log. `scripts/check-ai-use-disclosure.mjs` checks that every logged tool, version, and purpose appears, required fields and locations are met, generated content has a recorded human review, and no prohibited use remains.
- **Checkers and tests for the 1.1.0 skills:** `research-adversarial-review` now ships `check-adversarial-review.mjs` (pre-commitment before findings, all eight challenges answered, every finding with severity, locator, and resolution, every fatal condition tested), and `research-contribution-narrative` ships `check-honest-framing-guard.mjs` (nothing disappears, consequences stay attached, headline-affecting limits narrow the headline, no dropped planned analyses). Each has a synthetic example and tests.
- **Iterative experiment loops:** a new `research-workflow-routing` guide sets the target, frozen development evaluation, noise floor, keep rule, budget, and stop rules before the first iteration, and promotes a result only after a clean rerun and one held-out evaluation, reported with the number of iterations tried.
- **Evaluation cases:** `evals/cases/` lists trigger prompts, negative controls, and scoring rubrics for the four newest skills.
- The Release Coordinator role now draws on the disclosure skill. Role definitions list their skills with correctly closed code formatting. The npm package has search keywords.

## 1.1.0

- **Three new skills (85 in total):**
  - `research-adversarial-review` (R35): a devil's-advocate review that commits to its criteria before reading, runs eight challenges (core thesis, evidence selection, confirmation bias, logic chain, overgeneralization, alternative explanations, blind spots, and significance), and returns severity-ranked findings bound to exact text plus the strongest counter-argument.
  - `research-section-writing` (R32): what each manuscript section must do, a paragraph clarity check, and a worked introduction rewrite. Claims still come from the verified evidence set.
  - `research-contribution-narrative` (R32): build the story around the strongest supported contribution and remove defensive or diary-style wording, with an integrity guard that keeps every limitation, deviation, and null result in the draft.
- **New guides in existing skills:** a multi-role review panel and a referee report with numerical consistency checks (`research-manuscript-peer-review`); Socratic question framing (`research-question-framing`); causal design diagnostics for difference-in-differences, event studies, regression discontinuity, instrumental variables, synthetic control, matching, debiased machine learning, and panel fixed effects (`research-statistical-analysis`); citation style conversion (`research-bibliography-management`); a LaTeX source build check (`research-submission-packaging`); and open-access routes with version tracking (`research-paper-retrieval`).
- The Peer Review Adjudicator role now draws on the adversarial review, and the Manuscript Venue Reviewer on section writing and contribution narrative.

## 1.0.5

- The guides-only Claude directory editions now combine each skill's guides into one or two `references.md` files, each under about 96 KB, with an anchor per guide. Planning drops from 384 to 92 files, Analysis from 350 to 63, and Publishing from 301 to 77, so the directory's policy review can read every file. No guide is removed. Links between guides point to the combined files, and links to scripts that these editions do not ship now open the full project on GitHub.
- The npm package and the full Claude Code and Codex plugins keep one file per guide.

## 1.0.4

- Two guides are reworded so the Claude directory's scanner no longer mistakes example text for commands: the figure-audit regression guide spells out its A/B/C pass and fail history in words, and the submission-packaging accessibility guide uses an example image name that is not a file in the plugin. The methods are unchanged.

## 1.0.3

- New terms of use (`TERMS.md`): Apache-2.0 governs use, there is no service or account, no warranty, and the project is independent of Anthropic and OpenAI. Every Claude directory edition and the Codex plugin now link to it, along with the privacy note.
- The privacy note now covers every distribution: npm, the GitHub marketplace, the three Claude directory editions, and the OpenAI plugin directory listing.
- The README footer links the privacy note and the terms.

## 1.0.2

- The README's "How it works" diagram is now an image, so it shows on npm as well as GitHub (npm does not render Mermaid).
- The Codex plugin on the `codex-marketplace` branch now carries its listing details (display name, descriptions, category, links, example prompts, brand color, and icon), so the Codex app shows a proper card and the plugin meets the OpenAI plugin directory's manifest requirements.

## 1.0.1

- The guides-only directory edition is now three plugins split by research area, so each stays within the public directory's file screen: **AIO Deep Research: Planning** (orientation, direction, evidence and design), **AIO Deep Research: Analysis** (execution and analysis), and **AIO Deep Research: Publishing** (publication, doctoral completion, release and after publication). Together they cover all 82 skills once.
- Each directory edition's manifest lists its support, privacy and documentation links, keywords, and icon.
- npm releases publish through trusted publishing from the release workflow.

## 1.0.0

**aio-research is now aio-deep-research.** The project, npm package, command, plugins, and GitHub repository all use the new name. Skills, skill IDs, packs, and behavior are unchanged.

- **Upgrade from aio-research:**
  - npm: use `npx aio-deep-research@latest …`. The `aio-research` package is deprecated and gets no new versions.
  - Command: `aio-research` is now `aio-deep-research`; the old command name is not kept.
  - Claude Code: `claude plugin marketplace remove aio-research`, then add `https://github.com/techiewonk/aio-deep-research.git#codex-marketplace` and `claude plugin install aio-deep-research@aio-deep-research`. Skills are now called as `/aio-deep-research:<skill>`.
  - Codex: `codex plugin marketplace remove aio-research`, then `codex plugin marketplace add techiewonk/aio-deep-research --ref codex-marketplace` and `codex plugin add aio-deep-research@aio-deep-research`.
  - Links to the old GitHub repository redirect to the new one.
- New guides-only edition, **AIO Deep Research**, for public plugin directories: every skill's written method and worked examples, with no scripts. It is built alongside the full plugins on the `codex-marketplace` branch.
- New project icon and a privacy note (`PRIVACY.md`): the project collects no data.

## 0.4.0

- **Install from GitHub in two commands.** Each stable release now publishes prebuilt Claude Code and Codex plugins, with all 82 skills and 21 review roles, to the `codex-marketplace` branch and a `codex-vX.Y.Z` tag. Add it with `claude plugin marketplace add` or `codex plugin marketplace add`; no local build is needed. `scripts/build-marketplace.mjs` builds the layout and the release workflow publishes it.
- Fix: the statistics incident-panel checker printed nothing when run from a folder reached through a symlink, such as macOS temporary folders. It now compares real paths.
- Redesigned README: two-command installs for both hosts, update, pin and remove commands, example requests mapped to skills, and a collapsible catalog of every skill and review role. The host guide documents the GitHub install.
- Tests resolve Windows short temporary paths, so the extraction-only install test passes on Windows runners.

## 0.3.0

- New optional skill bundle: evidence index. The catalog now includes 82 skills and 21 roles across 45 research phases; default packs are unchanged.
- Every bundled guide, checker and fixture is now named for what it does. Numbered and hash-suffixed files were renamed, and files that only forwarded to another module or guide were removed in favor of the file they pointed to.
- **Breaking for direct file imports:** code or commands that referenced a numbered or hash-suffixed path under `skills/` (for example `scripts/check-bundle-<hash>.mjs`) must use the descriptive name. Skill IDs, the CLI and installed packs are unchanged.
- Source-checkout tests now mirror the skill layout (`test/<skill>/scripts/<checker>.test.mjs` and `test/<skill>/assets/<guide>.test.mjs`).
- Bounded figure receipts are read from nonblocking stdin, and release fixtures use portable temporary paths across runner platforms.

## 0.2.0

- Two new optional skill bundles: run comparison and evidence-linked deck assembly. The catalog now includes 81 skills and 21 roles across 45 research phases; default packs are unchanged.
- Reconcile held search exports, bibliographic identities, and title/abstract and full-text screening before counting included studies. Expanded local bibliography and evidence checks preserve exact locators and keep missing or ambiguous records open.
- Replay a second synthetic pilot with an exact paired randomization test under a stated hypothetical assignment. Its table and plot both trace to the same inference ledger and reject changed evidence.
- Add local, revision-bound checks for scoped manuscript edits, independent reviews, dataset lineage, numerical diagnostics, figure exports, and submission packages. Optional native tools run only in explicitly selected synthetic exercises.
- Build an offline viewing deck from reviewed local inputs, with presenter notes stored separately. The deck helper does not run OCR, certify accessibility, or authorize sharing.

## 0.1.0

First stable release of aio-research.

- Catalog of 79 installable skill bundles and 21 portable role definitions across 45 research phases. Skill bundles include both guided methods and executable local helpers.
- Reproducible synthetic pilot from experiment to evidence-linked claim, with a structured results ledger, table, plot, and exact-output rerun.
- Local Claude Code and Codex plugin builders; passing manifest and installation checks do not imply model-driven activation for every skill.
- Versioned task and decision checks, artifact checkpoints, read-only configuration inventory, and bounded retrieval, analysis, training, and visual helpers.
- Tagged GitHub Releases and a separate trusted npm publishing workflow that verifies the same release archive before publication. Automatically publishing either destination is opt-in.

The default install remains the three-skill starter pack. The earlier prerelease tag and assets are retained unchanged.
