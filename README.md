<h1 align="center">aio-research</h1>

<p align="center"><strong>From research question to a result someone else can check.</strong></p>

<p align="center">
  <a href="https://github.com/techiewonk/aio-research/releases/latest">Latest release</a> ·
  <a href="#use-it-with-claude-code">Claude Code</a> ·
  <a href="#use-it-with-codex">Codex</a> ·
  <a href="docs/research-phases.md">The 45 phases</a> ·
  <a href="examples/synthetic-experiment/README.md">Run the pilot</a>
</p>

**45 research phases · 82 skill bundles · 21 portable roles · Node.js 22+**

`aio-research` is a library of research skills for AI coding assistants. Each skill teaches the assistant one research method — finding papers, screening studies, running statistics, planning figures, checking claims against evidence — and many include small local scripts that check the result. Load the skills into **Claude Code** or **Codex**, or copy them into a project, and ask for research tasks in plain language.

Skills help you plan work, keep evidence, and verify what you produce. Installing a skill is not a claim that an experiment ran or a conclusion was verified; those come from running the work and its checks.

**Run the study → Trace the result → Check the claim**

<p align="center">
  <img src="docs/media/research-pilot.gif" width="920" alt="Four scenes show which skill scripts run the study, produce statistics and visuals, check the claim, and verify all five artifacts." />
</p>

The demo labels each output with the skill script that produced it. It uses a synthetic fixture and does not call an AI model.

## Quick start

You need [Node.js 22 or later](https://nodejs.org/). Nothing else is installed globally.

```sh
npx --yes aio-research@latest list --packs     # see the skill packs
npx --yes aio-research@latest list             # see every skill
```

Then pick how you want to use the skills:

| You use… | Do this |
|---|---|
| **Claude Code** | [Build and load the Claude Code plugin](#use-it-with-claude-code) |
| **Codex** | [Build and install the Codex plugin](#use-it-with-codex) |
| Any other agent, or no agent | [Copy skills into your project](#copy-skills-into-a-project) |

### Choose a pack

Every command below accepts the same selector. Without one, you get the starter pack.

| Selector | What you get |
|---|---|
| *(none)* or `--pack starter` | Paper retrieval, statistical analysis, and figure planning |
| `--pack research-engineering` | Software selection, code testing, and independent verification |
| `--all` *(plugins only)* | All 82 skills; add `--with-roles` for the 21 review roles |
| One or more skill IDs *(project install only)* | Just those skills, for example `research-experiment-execution` |

## Use it with Claude Code

**1. Build the plugin** into a new folder:

```sh
npx --yes aio-research@latest plugin --target claude-code --output ./aio-claude
```

Add `--all --with-roles` for every skill plus the review roles as native Claude Code agents. Add `--with-hook` if you want a `SessionStart` hook that adds short static guidance at the start of each session; it does not read project data or approve actions.

**2. Check it** (optional):

```sh
claude plugin validate ./aio-claude --strict
```

**3. Start Claude Code with the plugin:**

```sh
claude --plugin-dir ./aio-claude
```

**4. Use the skills.** Ask in plain language — *"find recent papers on sleep and memory consolidation and keep the search log"* — or call a skill directly:

```text
/aio-research:research-paper-retrieval
/aio-research:research-statistical-analysis
```

Skills that need external tools or network access still ask for permission as usual. Nothing is registered globally; rebuild the folder to change packs or update.

## Use it with Codex

**1. Build the plugin** into a new folder:

```sh
npx --yes aio-research@latest plugin --target codex --output ./aio-codex
```

The folder holds a local marketplace index and the plugin. Add `--all --with-roles` for every skill plus the review roles as portable role documents. (`--with-hook` is Claude Code only.)

**2. Register and install it:**

```sh
codex plugin marketplace add ./aio-codex
codex plugin add aio-research@aio-research-local
codex plugin list --marketplace aio-research-local
```

The last command should show `aio-research@aio-research-local` as `installed, enabled`.

**3. Start a new Codex session** and ask for a research task in plain language, or name the skill you want, such as `research-paper-retrieval`.

To try it without touching your normal Codex setup, set `CODEX_HOME` to a new empty folder before step 2.

## Copy skills into a project

Use this with any agent that reads skill folders, or to keep a project's skills under version control:

```sh
npx --yes aio-research@latest install --project . --dry-run
npx --yes aio-research@latest install --project .
npx --yes aio-research@latest install --project . --pack research-engineering
npx --yes aio-research@latest install --project . research-experiment-execution
```

Skills are copied into the project's `.agents/skills/` folder. The installer refuses to overwrite an existing skill folder and does not configure tools, enable hooks, or grant permissions. Whether an agent finds skills there depends on that agent.

### Install from the GitHub release instead of npm

Download the tarball and its `.sha256` file from the [Releases page](https://github.com/techiewonk/aio-research/releases), verify the checksum, and run from the download folder (replace `VERSION`):

```sh
npx --offline --yes --package ./aio-research-VERSION.tgz -- aio-research list --packs
npx --offline --yes --package ./aio-research-VERSION.tgz -- aio-research plugin --target claude-code --output ./aio-claude
```

## Plan your work

`plan` suggests where to start for a phase and route (create, review, revise, or resume):

```sh
npx --yes aio-research@latest plan --phase R33 --route review
npx --yes aio-research@latest list --agents
```

A review starts from the exact artifact and evidence; a resumption starts from the last verified checkpoint. See the [phase map](docs/research-phases.md) and [phase routing](workflows/phase-routing.md).

## Follow one result through the pipeline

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

`verify` reruns the same scripts and rejects any of the five files that differ. It is a reproducibility check for the fixture, not scientific approval. The [pilot workflow cards](workflows/pilot-workflows.md) cover failure and return paths.

## Find the right guide

| If you want to… | Start with… |
|---|---|
| Scope a study or find the next phase | [Research phases](docs/research-phases.md) · [Granular workflows](docs/research-subphases.md) |
| Create, review, revise, or resume work | [Phase routing](workflows/phase-routing.md) · [Research loop](workflows/research-loop.md) |
| Choose a skill or review role | [Skill roadmap](docs/skill-roadmap.md) · [Agent roadmap](docs/agent-roadmap.md) |
| Set up Claude Code or Codex in more detail | [Host guide](docs/host-compatibility.md) |
| Check artifacts and authorization boundaries | [Task and artifact standard](docs/task-and-artifact-standard.md) · [Security and permissions](docs/security-and-permissions.md) |
| See what runs today and what is planned | [Delivery plan](docs/delivery-plan.md) · [Repository design](docs/repository-design.md) |
| Review release procedures | [GitHub releases](docs/github-release.md) · [npm releases](docs/npm-release.md) |

## What's new in 0.3.0

- Every bundled guide, checker and fixture is named for what it does, and forwarding duplicates were removed.
- **If you import skill files directly:** numbered paths such as `scripts/check-bundle-<hash>.mjs` no longer exist; use the descriptive name. Skill IDs, packs and the CLI are unchanged.
- One new optional skill: evidence index.

See the [changelog](CHANGELOG.md) for details.

## Contribute and verify

Keep changes scoped to one research phase, skill, or helper. Include the exact input, the expected result, and a failure case when changing behavior. Tests mirror the skill layout: a checker at `skills/<skill>/scripts/<name>.mjs` is tested in `test/<skill>/scripts/<name>.test.mjs`.

Run these checks before sharing a change:

```sh
npm test
npm run validate
node scripts/check-repo-links.mjs
npm pack --dry-run --ignore-scripts --json | node scripts/check-package.mjs
```

CI runs them on Windows, macOS, and Ubuntu with Node 22 and 24.

### Regenerate the demo

With Node.js and Python with Pillow, run `python -I scripts/render-pilot-demo.py --scratch <temporary-directory>` from the checkout, using an existing disposable folder. It runs the synthetic fixture, checks the reported skill runs against the catalog, and renders `docs/media/research-pilot.gif`. It downloads nothing.

[Apache-2.0](LICENSE) · [Distribution notice](NOTICE)
