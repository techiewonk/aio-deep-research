<a id="top"></a>

<h1 align="center">🔬 aio-deep-research</h1>

<p align="center"><strong>From research question to a result someone else can check.</strong><br />
86 research skills and 21 review roles for Claude Code, Codex, and any agent that reads skill folders.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/aio-deep-research"><img alt="npm version" src="https://img.shields.io/npm/v/aio-deep-research?color=cb3837&logo=npm" /></a>
  <a href="https://github.com/techiewonk/aio-deep-research/actions/workflows/ci.yml"><img alt="Package checks" src="https://github.com/techiewonk/aio-deep-research/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://github.com/techiewonk/aio-deep-research/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/techiewonk/aio-deep-research?color=2ea44f" /></a>
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white" />
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#claude-code">Claude Code</a> ·
  <a href="#codex">Codex</a> ·
  <a href="#what-to-ask">What to ask</a> ·
  <a href="#catalog">Skill catalog</a> ·
  <a href="#faq">FAQ</a>
</p>

<p align="center">
  <img src="docs/media/research-pilot.gif" width="920" alt="Four scenes show which skill scripts run the study, produce statistics and visuals, check the claim, and verify all five artifacts." />
</p>

<p align="center"><sub>Each output in the demo is labeled with the skill script that produced it. The demo uses a synthetic fixture and calls no AI model.</sub></p>

---

## ✨ Why aio-deep-research

Each skill teaches your AI assistant one research method: finding papers, screening studies, running statistics, planning figures, checking a claim against its evidence, and more. Many skills also ship small local scripts that **check the result**, so the work leaves a trail someone else can follow.

- 🧭 **The whole research arc.** 45 phases, from choosing a topic to a correction after publication.
- 🧩 **Only what you need.** One skill, a three-skill pack, or all 86.
- 🔁 **Checks you can rerun.** Bundled scripts verify outputs offline and fail on drift instead of guessing.
- 🧾 **Evidence stays attached.** Claims point back to exact sources, rows, and revisions.
- 🔌 **Fits your assistant.** One-step plugins for Claude Code and Codex, or plain skill folders for anything else.
- 🛡️ **Stays in its lane.** It grants no permissions, enables no hooks by default, and never calls a model itself.

> [!NOTE]
> Installing a skill does not show that an experiment ran or a conclusion holds. That comes from doing the work and running its checks.

<a id="quick-start"></a>

## 🚀 Quick start

Pick your assistant and run two commands. Each installs all 86 skills and the 21 review roles straight from GitHub.

| <img src="https://img.shields.io/badge/-Claude%20Code-d97757" alt="Claude Code" /> | <img src="https://img.shields.io/badge/-Codex-10a37f" alt="Codex" /> |
|---|---|
| <pre>claude plugin marketplace add https://github.com/techiewonk/aio-deep-research.git#codex-marketplace<br>claude plugin install aio-deep-research@aio-deep-research</pre> | <pre>codex plugin marketplace add techiewonk/aio-deep-research --ref codex-marketplace<br>codex plugin add aio-deep-research@aio-deep-research</pre> |

Then start a new session and [ask for a research task](#what-to-ask). Using another agent? [Copy the skills into your project](#copy-skills) with Node.js 22+.

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="claude-code"></a>

## 🟠 Claude Code

```sh
claude plugin marketplace add https://github.com/techiewonk/aio-deep-research.git#codex-marketplace
claude plugin install aio-deep-research@aio-deep-research
```

In a new session, ask in plain language or call a skill by name:

```text
/aio-deep-research:research-paper-retrieval
/aio-deep-research:research-statistical-analysis
```

| To… | Run |
|---|---|
| Update after a release | `claude plugin marketplace update aio-deep-research` |
| Stay on one version | Add the marketplace with `#codex-v1.2.0` instead of `#codex-marketplace` |
| Remove it | `claude plugin marketplace remove aio-deep-research` |

Skills that need external tools or network access still ask for permission as usual.

<details>
<summary><b>Build it locally instead (choose a pack, add the startup hook)</b></summary>

```sh
npx --yes aio-deep-research@latest plugin --target claude-code --output ./aio-claude
claude plugin validate ./aio-claude --strict    # optional check
claude --plugin-dir ./aio-claude                 # start a session with it
```

- Builds the starter pack by default. Use `--pack research-engineering`, or `--all --with-roles` for every skill plus the review roles as native agents.
- `--with-hook` adds a `SessionStart` hook with short, static guidance. It does not read project data or approve actions.
- `--plugin-dir` loads the folder for that session only.

</details>

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="codex"></a>

## 🟢 Codex

```sh
codex plugin marketplace add techiewonk/aio-deep-research --ref codex-marketplace
codex plugin add aio-deep-research@aio-deep-research
codex plugin list --marketplace aio-deep-research    # shows "installed, enabled"
```

Start a **new Codex session**, then ask in plain language or name the skill you want, such as `research-paper-retrieval`.

| To… | Run |
|---|---|
| Update after a release | `codex plugin marketplace upgrade` |
| Stay on one version | Add the marketplace with `--ref codex-v1.2.0` |
| Remove it | `codex plugin marketplace remove aio-deep-research` |

<details>
<summary><b>Build it locally instead (choose a pack, work offline)</b></summary>

```sh
npx --yes aio-deep-research@latest plugin --target codex --output ./aio-codex
codex plugin marketplace add ./aio-codex
codex plugin add aio-deep-research@aio-deep-research-local
```

- Builds the starter pack by default. Use `--pack research-engineering`, or `--all --with-roles` for every skill plus the review roles as portable role documents.
- `--with-hook` is for Claude Code only; Codex builds reject it.
- To try either route without touching your normal setup, point `CODEX_HOME` at a new empty folder first.

</details>

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="copy-skills"></a>

## 📁 Any other agent

Copy skills into a project's `.agents/skills/` folder. This also keeps a project's skills under version control. You need [Node.js 22 or later](https://nodejs.org/); nothing is installed globally.

```sh
npx --yes aio-deep-research@latest install --project . --dry-run                       # preview
npx --yes aio-deep-research@latest install --project .                                 # starter pack
npx --yes aio-deep-research@latest install --project . --pack research-engineering     # a pack
npx --yes aio-deep-research@latest install --project . research-experiment-execution   # one skill
```

| Selector | What you get |
|---|---|
| *(none)* or `--pack starter` | Paper retrieval, statistical analysis, and figure planning |
| `--pack research-engineering` | Software selection, code testing, and independent verification |
| One or more skill IDs | Only those skills |

The installer never overwrites an existing skill folder and does not configure tools, enable hooks, or grant permissions. Whether an agent finds skills in `.agents/skills/` depends on the agent.

<details>
<summary><b>Install from the GitHub release instead of npm</b></summary>

Download the tarball and its `.sha256` file from the [Releases page](https://github.com/techiewonk/aio-deep-research/releases), verify the checksum, and run from the download folder (replace `VERSION`):

```sh
npx --offline --yes --package ./aio-deep-research-VERSION.tgz -- aio-deep-research list --packs
npx --offline --yes --package ./aio-deep-research-VERSION.tgz -- aio-deep-research install --project . --dry-run
```

</details>

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="what-to-ask"></a>

## 💬 What to ask

Once installed, describe the task the way you would to a colleague. The assistant picks the matching skill; you can also name it.

| Ask something like… | Skill that handles it |
|---|---|
| *"I want to study burnout in remote teams. Scope the project and tell me where to start."* | `research-intake` |
| *"Design a search for studies since 2020 on remote work and burnout, and keep a replayable log."* | `research-scholarly-search` |
| *"Screen these abstracts against my inclusion criteria and give me reconciled flow counts."* | `research-study-screening` |
| *"Pull the reported effect sizes from these PDFs, with exact page locators."* | `research-evidence-extraction` |
| *"How many participants do I need to detect a small difference between two groups?"* | `research-sample-justification` |
| *"Run the planned analysis on `data.csv` and report estimates with uncertainty."* | `research-statistical-analysis` |
| *"Which figure should show this result, and what should it include?"* | `research-figure-planning` |
| *"Check every number in my results section against `results.json`."* | `research-claim-audit` |
| *"Rewrite my introduction so each paragraph makes one point and the contribution is clear."* | `research-section-writing` |
| *"Play devil's advocate on this draft before I submit it."* | `research-adversarial-review` |
| *"Prepare this manuscript as a submission candidate for my approval."* | `research-submission-packaging` |
| *"Write the AI-use disclosure statement this journal requires."* | `research-ai-use-disclosure` |
| *"Pick up where we left off, from the last verified checkpoint."* | `research-checkpoint-resume` |

Not sure where to begin? Ask for `research-workflow-routing`, or run `npx --yes aio-deep-research@latest plan --phase R04 --route create` to get a suggested starting point for any of the [45 phases](docs/research-phases.md).

<p align="right"><a href="#top">↑ back to top</a></p>

## 🗺️ How it works

<p align="center">
  <img src="docs/media/how-it-works.svg" width="920" alt="A research question leads to picking skills, which install into Claude Code, Codex, or other agents. The assistant follows the skill's method, bundled scripts check the output, and the evidence keeps exact sources. A claim check passes to a result others can rerun, or sends drift and gaps back to the assistant." />
</p>

Each skill is a folder with one `SKILL.md` (the method), `assets/` (worked examples and fixtures), and `scripts/` (local checks). Review roles are separate definitions that combine several skills into a reviewer's job, such as a research methodologist or a reproducibility verifier.

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="catalog"></a>

## 📚 Skill catalog

| Area | Skills | Examples |
|---|---:|---|
| 🧭 Orientation | 3 | intake, supervision milestones, task contracts |
| 🎯 Direction | 4 | topic exploration and feasibility, question framing, novelty challenge |
| 🔎 Evidence | 8 | paper retrieval, scholarly search, study screening, evidence extraction, bibliography |
| 📐 Design | 9 | theory mapping, hypotheses, study design, sample size, ethics, preregistration |
| ⚙️ Execution | 8 | software selection, experiment execution, dataset collection, data preparation |
| 📊 Analysis | 17 | statistics, qualitative and mixed methods, code testing and verification, reproduction |
| 📝 Publication | 22 | section writing, figures, tables, claim audit, adversarial review, submission packaging |
| 🎓 Doctoral completion | 3 | thesis assembly, viva preparation, defense corrections |
| 📦 Release | 1 | artifact deposit |
| 🔔 After publication | 2 | post-publication monitoring, correction assessment |
| 🔁 Across all phases | 9 | workflow routing, checkpoints and resume, decision memory, skill evaluation |

Expand an area for every skill, its phase, and what it does. The same list is available with `npx --yes aio-deep-research@latest list`.

<details>
<summary><b>🧭 Orientation</b> · 3 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-intake` | R00 | Scope a new research project. |
| `research-task-contracts` | R00 | Define a checkable research task contract. |
| `research-supervision-milestones` | R01 | Plan research supervision milestones. |

</details>

<details>
<summary><b>🎯 Direction</b> · 4 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-topic-exploration` | R02 | Explore candidate research topics. |
| `research-topic-feasibility` | R03 | Compare feasibility and choose a fallback. |
| `research-question-framing` | R04 | Frame a bounded research question. |
| `research-novelty-challenge` | R11 | Challenge a claim of novelty. |

</details>

<details>
<summary><b>🔎 Evidence</b> · 8 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-review-protocol` | R05 | Specify a review protocol before screening. |
| `research-scholarly-search` | R06 | Design and record a replayable scholarly search. |
| `research-study-screening` | R07 | Validate study decisions and produce reconciled flow counts. |
| `research-bibliography-management` | R08 | Normalize and maintain research bibliographic records. |
| `research-paper-retrieval` | R08 | Resolve source identity and retrieve accessible paper versions. |
| `research-evidence-extraction` | R09 | Pin an excerpt to exact UTF-8 source bytes and locators. |
| `research-study-appraisal` | R09 | Appraise the methods and limitations of a study. |
| `research-evidence-synthesis` | R10 | Synthesize eligible studies and conflicting evidence. |

</details>

<details>
<summary><b>📐 Design</b> · 9 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-theory-mapping` | R12 | Map a theory, mechanism or contribution model. |
| `research-hypothesis-formulation` | R13 | Specify hypotheses, propositions or proof obligations. |
| `research-study-design` | R14 | Design a study with defensible comparisons. |
| `research-sample-justification` | R15 | Justify sample size, precision or case selection. |
| `research-instrument-design` | R16 | Design and check a versioned research instrument. |
| `research-ethics-and-data-governance` | R17 | Record ethics and data governance decisions. |
| `research-proposal-and-funding` | R18 | Prepare a research proposal and funding rationale. |
| `research-preregistration` | R19 | Freeze confirmatory choices and document amendments. |
| `research-protocol-review` | R20 | Review a protocol before execution. |

</details>

<details>
<summary><b>⚙️ Execution</b> · 8 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-pilot-readiness` | R21 | Test whether an instrument or procedure is ready. |
| `research-dataset-collection` | R22 | Collect an authorized local dataset file with a pinned digest and acquisition receipt. |
| `research-dataset-discovery` | R22 | Compare candidate datasets before transfer. |
| `research-study-data-collection` | R22 | Record authorized study data collection. |
| `research-experiment-execution` | R23 | Record an experiment and verify a local synthetic run with pinned inputs. |
| `research-software-selection` | R23 | Evaluate reusable research software and record the versioned reuse decision. |
| `research-data-preparation` | R24 | Prepare an analysis-ready dataset with exact lineage. |
| `research-data-quality-audit` | R24 | Audit dataset quality before inference. |

</details>

<details>
<summary><b>📊 Analysis</b> · 17 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-statistical-analysis` | R25 | Generate reproducible statistical results and uncertainty. |
| `research-mixed-methods-integration` | R26 | Integrate evidence from distinct research methods. |
| `research-qualitative-analysis` | R26 | Interpret qualitative evidence with an audit trail. |
| `research-algorithm-benchmarking` | R27 | Benchmark algorithms against a fixed comparison. |
| `research-algorithm-implementation` | R27 | Implement a bounded research algorithm. |
| `research-algorithm-selection` | R27 | Choose an algorithm and defensible baseline. |
| `research-code-testing` | R27 | Test a research-code change against explicit expectations and frozen fixtures. |
| `research-formal-evaluation` | R27 | Check a formal, theoretical or symbolic result. |
| `research-model-development` | R27 | Design a model and evaluation protocol before training. |
| `research-model-evaluation` | R27 | Evaluate a frozen model on approved data. |
| `research-model-training` | R27 | Fit and evaluate a local model baseline with explicit split checks. |
| `research-run-comparison` | R27 | Compare recorded run histories at the same step without promoting proxy results. |
| `research-sensitivity-analysis` | R28 | Check how assumptions and deviations change conclusions. |
| `research-code-review` | R29 | Review a research code change before accepting results. |
| `research-code-verification` | R29 | Independently rerun research code and verify recorded outputs against a contract. |
| `research-result-reproduction` | R29 | Reproduce a recorded research result independently. |
| `research-claim-interpretation` | R30 | Calibrate a research claim to the evidence. |

</details>

<details>
<summary><b>📝 Publication</b> · 22 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-venue-selection` | R31 | Compare publication venues and reporting requirements. |
| `research-manuscript-drafting` | R32 | Draft a manuscript from a verified evidence set. |
| `research-section-writing` | R32 | Write a manuscript section that does its job, one point per paragraph. |
| `research-contribution-narrative` | R32 | Frame a manuscript around its strongest supported contribution without hiding limitations. |
| `research-conceptual-illustrations` | R33 | Render a labeled three-panel conceptual image from an approved brief. |
| `research-deck-assembly` | R33 | Assemble a local research deck from reviewed materials with traceable sources. |
| `research-figure-audit` | R33 | Audit exact figure, source and caption files before manual review. |
| `research-figure-planning` | R33 | Route statistical figures, flows, schematics, and illustrations. |
| `research-flow-diagrams` | R33 | Reconcile a serial screening or participant ledger and emit an editable flow. |
| `research-scientific-schematics` | R33 | Render an editable directed method schematic with versioned source provenance. |
| `research-statistical-plots` | R33 | Plot paired differences from a versioned synthetic results ledger. |
| `research-statistical-tables` | R33 | Render a reproducible statistical table from a versioned results ledger. |
| `research-supplement-packaging` | R33 | Stage a local set of reviewed supplements with exact digests. |
| `research-citation-verification` | R34 | Check citation identity and passage support. |
| `research-claim-audit` | R34 | Check claims against exact evidence; verify the paired pilot's claim record. |
| `research-manuscript-peer-review` | R35 | Conduct a structured internal manuscript review. |
| `research-adversarial-review` | R35 | Challenge a research argument as a devil's advocate. |
| `research-revision-verification` | R36 | Verify closure on a revised research artifact. |
| `research-submission-packaging` | R37 | Prepare a submission candidate for owner approval. |
| `research-ai-use-disclosure` | R37 | Record AI tool use and check the disclosure statement against the venue policy. |
| `research-reviewer-response` | R38 | Respond to external peer-review findings. |
| `research-proof-review` | R39 | Check publication proofs against approved files. |

</details>

<details>
<summary><b>🎓 Doctoral completion</b> · 3 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-thesis-assembly` | R40 | Assemble a coherent thesis from versioned work. |
| `research-defense-corrections` | R41 | Track and verify examiner-requested corrections. |
| `research-viva-preparation` | R41 | Prepare an evidence-linked defense. |

</details>

<details>
<summary><b>📦 Release</b> · 1 skill</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-artifact-deposit` | R42 | Prepare an approved archival deposit. |

</details>

<details>
<summary><b>🔔 After publication</b> · 2 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-correction-assessment` | R43 | Assess a possible correction to published research. |
| `research-post-publication-monitoring` | R43 | Monitor a publication and its research artifacts. |

</details>

<details>
<summary><b>🔁 Across all phases</b> · 9 skills</summary>

| Skill | Phase | What it does |
|---|---|---|
| `research-checkpoint-resume` | R44 | Resume from a verified artifact checkpoint. |
| `research-context-budgeting` | R44 | Bound context while retaining research evidence. |
| `research-decision-memory` | R44 | Remember a scoped research decision. |
| `research-evidence-index` | R44 | Link versioned evidence already on hand and run scoped historical queries without changing the linked records. |
| `research-package-release-review` | R44 | Review the exact package before npm or host release. |
| `research-skill-audit` | R44 | Audit the skill catalog for overlap and readiness. |
| `research-skill-authoring` | R44 | Author a standalone research skill. |
| `research-skill-evaluation` | R44 | Evaluate a proposed skill change against a baseline. |
| `research-workflow-routing` | R44 | Choose and re-enter a research workflow. |

</details>

<details>
<summary><b>🧑‍⚖️ Review roles</b> · 21 roles</summary>

| Role | What it does | Skills it draws on |
|---|---|---:|
| **Planner** | Establish the question, the intended deliverable, existing artifacts and their revisions. | 3 |
| **Literature Search Specialist** | Freeze the searchable question and eligibility scope. | 3 |
| **Screening Evidence Specialist** | Keep the counting unit and eligibility version stable. | 4 |
| **Gap Challenger** | Attempt to refute the proposed gap by finding the closest competing evidence, including equivalents with different terminology. | 2 |
| **Methodologist** | Review whether the planned evidence can answer the question. | 4 |
| **Statistics Inference Reviewer** | Recalculate material results where possible. | 3 |
| **Data Steward** | Trace data source, uses, recipients, retention and release constraints to actual decisions. | 3 |
| **Survey Qualitative Specialist** | Check fit between constructs, instruments and participant experience. | 4 |
| **Experiment Operator** | Pin the protocol, baseline, fixture, code, environment and authorization before executing. | 2 |
| **Reproducibility Verifier** | Start from the recorded artifact and its exact dependencies. | 3 |
| **Visualization Reviewer** | Check the export at the intended reading size. | 4 |
| **Evidence Reviewer** | Review the exact artifact version against the available evidence. | 3 |
| **Manuscript Venue Reviewer** | Review the argument, exact supporting sources and current venue requirements. | 5 |
| **Peer Review Adjudicator** | Reconcile reviewer findings against the same frozen revision without deleting substantive dissent. | 4 |
| **Release Coordinator** | Check exact approved manuscript, supplements and repository artifacts, release authority, disclosures and proof corrections. | 5 |
| **Thesis Viva Coach** | Map chapters to the thesis argument, rehearse evidence-grounded answers and route real corrections to the owning study. | 3 |
| **Project Memory Steward** | Record decisions, outstanding issues and source revisions within the authorized project. | 3 |
| **Skill Evaluator Maintainer** | Measure routing and deliverable quality separately. | 3 |
| **Dataset Fulltext Specialist** | Resolve exact source and version, record permitted access and expected digest before retrieval, and separate inaccessible, mismatched and collected files. | 4 |
| **Software Engineer** | Own implementation evidence, not approval of the scientific conclusion. | 4 |
| **Repository npm Maintainer** | Preserve pending work and reconcile the exact candidate history with owner authorization. | 2 |

</details>


<p align="right"><a href="#top">↑ back to top</a></p>

## 🧪 Follow one result through the pipeline

From a checkout, pick a fresh output folder. The pilot uses synthetic data and calls no provider.

```sh
node examples/synthetic-experiment/pilot.mjs run ../aio-pilot-output
node examples/synthetic-experiment/pilot.mjs verify ../aio-pilot-output
```

| Handoff | Artifact | Skill that supplies the script |
|---|---|---|
| Run the experiment | `run.json` | `research-experiment-execution` |
| Calculate statistics | `results.json` | `research-statistical-analysis` |
| Render the table | `table.csv` | `research-statistical-tables` |
| Render the plot | `plot.svg` | `research-statistical-plots` |
| Write and check the claim | `claim.json` | `research-claim-audit` |

`verify` reruns the same scripts and rejects any of the five files that differ. It checks the fixture's reproducibility; it is not scientific approval. The [pilot workflow cards](workflows/pilot-workflows.md) cover failure and return paths.

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="faq"></a>

## ❓ FAQ

<details>
<summary><b>Does aio-deep-research call an AI model or send my data anywhere?</b></summary>

It never calls an AI model. It gives skills (methods plus local scripts) to the assistant you already use. The CLI, plugin builds, and bundled checks run offline. One optional adapter, used by the paper-retrieval and dataset-collection skills, downloads a single pinned public file (such as an arXiv PDF) only when it is run, through your assistant's usual permission prompts.
</details>

<details>
<summary><b>Will it change my Claude Code or Codex settings?</b></summary>

Only when you ask it to. The GitHub install adds one marketplace entry and one plugin, which the host's `marketplace remove` command takes away again. A local build only writes a new folder, and `--plugin-dir` loads it for one session. aio-deep-research grants no permissions and enables no hooks unless you build with `--with-hook`.
</details>

<details>
<summary><b>Can I use just one skill?</b></summary>

Yes. Pass a skill ID to `install`, for example `install --project . research-study-screening`, or build a plugin with one pack. Each skill works on its own.
</details>

<details>
<summary><b>Do the checks prove my results are correct?</b></summary>

They prove narrower things: that outputs match their declared inputs, that sources and revisions line up, and that nothing drifted since the last check. Scientific judgment stays with you and your reviewers.
</details>

<details>
<summary><b>I used aio-research before. What changed?</b></summary>

From 1.0.0 the project is **aio-deep-research**: the npm package, the command, the plugins, and the repository were renamed. Skills and skill IDs are the same. Remove the old marketplace (`claude plugin marketplace remove aio-research` or `codex plugin marketplace remove aio-research`) and install with the commands above. The [changelog](CHANGELOG.md) lists every step.
</details>

<details>
<summary><b>I upgraded from 0.2.0 and an import path broke.</b></summary>

0.3.0 renamed every numbered or hash-suffixed file to a descriptive name; for example, `scripts/check-bundle-<hash>.mjs` now has a name that says what the check does. Skill IDs, packs, and the CLI are unchanged. See the [changelog](CHANGELOG.md).
</details>

<p align="right"><a href="#top">↑ back to top</a></p>

## 🧭 Find the right guide

| If you want to… | Start with… |
|---|---|
| Scope a study or find the next phase | [Research phases](docs/research-phases.md) · [Granular workflows](docs/research-subphases.md) |
| Create, review, revise, or resume work | [Phase routing](workflows/phase-routing.md) · [Research loop](workflows/research-loop.md) |
| Choose a skill or review role | [Skill roadmap](docs/skill-roadmap.md) · [Agent roadmap](docs/agent-roadmap.md) |
| Set up Claude Code or Codex in more detail | [Host guide](docs/host-compatibility.md) |
| Check artifacts and authorization boundaries | [Task and artifact standard](docs/task-and-artifact-standard.md) · [Security and permissions](docs/security-and-permissions.md) |
| See what runs today and what is planned | [Delivery plan](docs/delivery-plan.md) · [Repository design](docs/repository-design.md) |
| Review release procedures | [GitHub releases](docs/github-release.md) · [npm releases](docs/npm-release.md) |

## 🤝 Contribute

Keep changes scoped to one research phase, skill, or helper. Include the exact input, the expected result, and a failure case when changing behavior. Tests mirror the skill layout: a checker at `skills/<skill>/scripts/<name>.mjs` is tested in `test/<skill>/scripts/<name>.test.mjs`.

```sh
npm test
npm run validate
node scripts/check-repo-links.mjs
npm pack --dry-run --ignore-scripts --json | node scripts/check-package.mjs
```

CI runs these on Windows, macOS, and Ubuntu with Node 22 and 24. Each stable release also publishes the Claude Code and Codex marketplace with `scripts/build-marketplace.mjs`.

<details>
<summary><b>Regenerate the demo GIF</b></summary>

With Node.js and Python with Pillow, run `python -I scripts/render-pilot-demo.py --scratch <temporary-directory>` from the checkout, using an existing disposable folder. It runs the synthetic fixture, checks the reported skill runs against the catalog, and renders `docs/media/research-pilot.gif`. It downloads nothing.
</details>

---

<p align="center">
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="LICENSE">Apache-2.0</a> ·
  <a href="NOTICE">Notice</a> ·
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="TERMS.md">Terms</a>
  <br /><a href="#top">↑ back to top</a>
</p>
