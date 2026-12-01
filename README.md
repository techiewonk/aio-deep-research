<a id="top"></a>

<h1 align="center">🔬 aio-research</h1>

<p align="center"><strong>From research question to a result someone else can check.</strong><br />
82 research skills for Claude Code, Codex, and any agent that reads skill folders.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/aio-research"><img alt="npm version" src="https://img.shields.io/npm/v/aio-research?color=cb3837&logo=npm" /></a>
  <a href="https://github.com/techiewonk/aio-research/actions/workflows/ci.yml"><img alt="Package checks" src="https://github.com/techiewonk/aio-research/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://github.com/techiewonk/aio-research/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/techiewonk/aio-research?color=2ea44f" /></a>
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white" />
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#claude-code">Claude Code</a> ·
  <a href="#codex">Codex</a> ·
  <a href="#whats-inside">What's inside</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="docs/research-phases.md">45 phases</a>
</p>

<p align="center">
  <img src="docs/media/research-pilot.gif" width="920" alt="Four scenes show which skill scripts run the study, produce statistics and visuals, check the claim, and verify all five artifacts." />
</p>

<p align="center"><sub>The demo labels each output with the skill script that produced it. It uses a synthetic fixture and calls no AI model.</sub></p>

---

## ✨ Why aio-research

Each skill teaches your AI assistant one research method, such as finding papers, screening studies, running statistics, planning figures, or checking a claim against its evidence. Many skills also ship small local scripts that **check the result**, so the work leaves a trail another person can follow.

- 🧭 **Covers the whole arc.** 45 phases, from choosing a topic to a correction after publication.
- 🧩 **Use only what you need.** One skill, a three-skill pack, or all 82.
- 🔁 **Checks you can rerun.** Bundled scripts verify outputs offline and fail on drift instead of guessing.
- 🧾 **Evidence stays attached.** Claims point back to exact sources, rows, and revisions.
- 🔌 **Works in your host.** Plugins for Claude Code and Codex, or plain skill folders for anything else.
- 🛡️ **Stays inside its scope.** It changes no settings, grants no permissions, and calls no model on its own.

> [!NOTE]
> Installing a skill is not proof that an experiment ran or a conclusion holds. That comes from doing the work and running its checks.

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="quick-start"></a>

## 🚀 Quick start

You only need **[Node.js 22 or later](https://nodejs.org/)**. Nothing is installed globally.

```sh
npx --yes aio-research@latest list --packs     # see the skill packs
npx --yes aio-research@latest list             # see all 82 skills
```

Then choose where to use the skills:

| You use… | Go to |
|---|---|
| <img src="https://img.shields.io/badge/-Claude%20Code-d97757" alt="" /> **Claude Code** | [Install from GitHub in two commands](#claude-code) |
| <img src="https://img.shields.io/badge/-Codex-10a37f" alt="" /> **Codex** | [Install from GitHub in two commands](#codex) |
| Any other agent, or no agent | [Copy skills into a project](#copy-skills) |

### Choose a pack

The GitHub marketplace installs everything: all 82 skills and the 21 review roles. To install less, build a plugin locally or copy skills into a project with one of these selectors. Leave it out to get the starter pack.

| Selector | What you get |
|---|---|
| *(none)* or `--pack starter` | Paper retrieval, statistical analysis, and figure planning |
| `--pack research-engineering` | Software selection, code testing, and independent verification |
| `--all` *(plugins)* | All 82 skills; add `--with-roles` for the 21 review roles |
| Skill IDs *(project install)* | Only those skills, such as `research-experiment-execution` |

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="claude-code"></a>

## 🟠 Use it with Claude Code

Install straight from GitHub with all skills and the review roles:

```sh
claude plugin marketplace add https://github.com/techiewonk/aio-research.git#codex-marketplace
claude plugin install aio-research@aio-research
```

Start a new session, then ask in plain language, for example *"find recent papers on sleep and memory consolidation and keep the search log"*, or call a skill directly:

```text
/aio-research:research-paper-retrieval
/aio-research:research-statistical-analysis
```

To update after a new release, run `claude plugin marketplace update aio-research`. To stay on one version, add it with `#codex-v0.3.0` instead of `#codex-marketplace`. Skills that need external tools or network access still ask for permission as usual.

<details>
<summary><b>Build it locally instead (choose a pack, add the startup hook)</b></summary>

```sh
npx --yes aio-research@latest plugin --target claude-code --output ./aio-claude
claude plugin validate ./aio-claude --strict    # optional check
claude --plugin-dir ./aio-claude                 # start a session with it
```

- Builds the starter pack by default; use `--pack research-engineering`, or `--all --with-roles` for every skill plus the review roles as native agents.
- `--with-hook` adds a `SessionStart` hook with short, static guidance. It does not read project data or approve actions.
- `--plugin-dir` loads the folder for that session only; nothing is registered globally.

</details>

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="codex"></a>

## 🟢 Use it with Codex

Install straight from GitHub with all skills and the review roles:

```sh
codex plugin marketplace add techiewonk/aio-research --ref codex-marketplace
codex plugin add aio-research@aio-research
codex plugin list --marketplace aio-research    # should show "installed, enabled"
```

Start a **new Codex session**, then ask for a research task in plain language or name the skill you want, such as `research-paper-retrieval`.

To update after a new release, run `codex plugin marketplace upgrade`. To stay on one version, add it with `--ref codex-v0.3.0` instead.

<details>
<summary><b>Build it locally instead (choose a pack, work offline)</b></summary>

```sh
npx --yes aio-research@latest plugin --target codex --output ./aio-codex
codex plugin marketplace add ./aio-codex
codex plugin add aio-research@aio-research-local
```

- Builds the starter pack by default; use `--pack research-engineering`, or `--all --with-roles` for every skill plus the review roles as portable role documents.
- `--with-hook` is for Claude Code only; Codex builds reject it.
- To try either route without touching your normal setup, point `CODEX_HOME` at a new empty folder first.

</details>

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="copy-skills"></a>

## 📁 Copy skills into a project

Use this for any agent that reads skill folders, or to keep a project's skills under version control.

```sh
npx --yes aio-research@latest install --project . --dry-run                       # preview
npx --yes aio-research@latest install --project .                                 # starter pack
npx --yes aio-research@latest install --project . --pack research-engineering
npx --yes aio-research@latest install --project . research-experiment-execution   # one skill
```

Skills are copied into `.agents/skills/`. The installer never overwrites an existing skill folder and does not configure tools, enable hooks, or grant permissions. Whether an agent finds skills there depends on the agent.

<details>
<summary><b>Install from the GitHub release instead of npm</b></summary>

Download the tarball and its `.sha256` file from the [Releases page](https://github.com/techiewonk/aio-research/releases), verify the checksum, and run from the download folder (replace `VERSION`):

```sh
npx --offline --yes --package ./aio-research-VERSION.tgz -- aio-research list --packs
npx --offline --yes --package ./aio-research-VERSION.tgz -- aio-research plugin --target claude-code --output ./aio-claude
```

</details>

<p align="right"><a href="#top">↑ back to top</a></p>

## 🗺️ How it works

```mermaid
flowchart LR
    Q([Research question]) --> P[Pick skills<br/>pack or single skill]
    P --> H{Host}
    H -->|plugin| C[Claude Code]
    H -->|plugin| X[Codex]
    H -->|.agents/skills| A[Other agents]
    C & X & A --> W[Assistant follows<br/>the skill's method]
    W --> S[Bundled scripts<br/>check the output]
    S --> E[(Evidence with<br/>exact sources)]
    E --> K{{Claim check}}
    K -->|pass| R([Result others can rerun])
    K -->|drift or gap| W
```

Each skill is a folder with one `SKILL.md` (the method), `assets/` (worked examples and fixtures), and `scripts/` (local checks). The `plan` command suggests where to start for a phase and route:

```sh
npx --yes aio-research@latest plan --phase R33 --route review   # create | review | revise | resume
```

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="whats-inside"></a>

## 📚 What's inside

| Area | Skills | Examples |
|---|---:|---|
| 🧭 Orientation | 3 | intake, supervision milestones, task contracts |
| 🎯 Direction | 4 | topic exploration and feasibility, question framing, novelty challenge |
| 🔎 Evidence | 8 | paper retrieval, scholarly search, study screening, evidence extraction, bibliography |
| 📐 Design | 9 | theory mapping, hypotheses, study design, sample size, ethics, preregistration |
| ⚙️ Execution | 8 | software selection, experiment execution, dataset collection, data preparation |
| 📊 Analysis | 17 | statistics, qualitative and mixed methods, code testing and verification, reproduction |
| 📝 Publication | 18 | figures, tables, plots, claim audit, schematics, submission packaging |
| 🎓 Doctoral completion | 3 | thesis assembly, viva preparation, defense corrections |
| 📦 Release | 1 | artifact deposit |
| 🔔 After publication | 2 | post-publication monitoring, correction assessment |
| 🔁 Across all phases | 9 | workflow routing, checkpoints and resume, decision memory, skill evaluation |

Run `npx --yes aio-research@latest list` for every skill with its phase, or browse the [skill roadmap](docs/skill-roadmap.md). The 21 review roles are listed with `list --agents`.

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

`verify` reruns the same scripts and rejects any of the five files that differ. It checks reproducibility of the fixture; it is not scientific approval. The [pilot workflow cards](workflows/pilot-workflows.md) cover failure and return paths.

<p align="right"><a href="#top">↑ back to top</a></p>

<a id="faq"></a>

## ❓ FAQ

<details>
<summary><b>Does aio-research call an AI model or send my data anywhere?</b></summary>

It never calls an AI model; it gives skills (methods plus local scripts) to the assistant you already use. The CLI, plugin builds, and bundled checks run offline. One optional adapter, used by the paper-retrieval and dataset-collection skills, downloads a single pinned public file (such as an arXiv PDF) only when it is run, through your assistant's usual permission prompts.
</details>

<details>
<summary><b>Will it change my Claude Code or Codex settings?</b></summary>

Only when you ask it to. Installing from the GitHub marketplace adds one marketplace entry and one plugin to your Claude Code or Codex settings, which you can remove with the host's `marketplace remove` command. A local build only writes a new folder, and `--plugin-dir` loads it for one session. aio-research grants no permissions and enables no hooks unless you build with `--with-hook`.
</details>

<details>
<summary><b>Can I use just one skill?</b></summary>

Yes. Pass a skill ID to `install`, for example `install --project . research-study-screening`, or build a plugin with a pack. Each skill works on its own.
</details>

<details>
<summary><b>Do the checks prove my results are correct?</b></summary>

They prove narrower things: that outputs match their declared inputs, that sources and revisions line up, and that nothing drifted since the last check. Scientific judgment stays with you and your reviewers.
</details>

<details>
<summary><b>I upgraded from 0.2.0 and an import path broke.</b></summary>

0.3.0 renamed every numbered or hash-suffixed file to a descriptive name (for example, `scripts/check-bundle-<hash>.mjs` became a name describing what the check does). Skill IDs, packs, and the CLI are unchanged. See the [changelog](CHANGELOG.md).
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

CI runs these on Windows, macOS, and Ubuntu with Node 22 and 24.

<details>
<summary><b>Regenerate the demo GIF</b></summary>

With Node.js and Python with Pillow, run `python -I scripts/render-pilot-demo.py --scratch <temporary-directory>` from the checkout, using an existing disposable folder. It runs the synthetic fixture, checks the reported skill runs against the catalog, and renders `docs/media/research-pilot.gif`. It downloads nothing.
</details>

---

<p align="center">
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="LICENSE">Apache-2.0</a> ·
  <a href="NOTICE">Notice</a>
  <br /><a href="#top">↑ back to top</a>
</p>
