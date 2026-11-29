<h1 align="center">aio-research</h1>

<p align="center"><strong>From research question to a result someone else can check.</strong></p>

<p align="center">
  <a href="https://github.com/techiewonk/aio-research/releases/latest">Download the latest release</a> ·
  <a href="docs/research-phases.md">Explore the 45 phases</a> ·
  <a href="examples/synthetic-experiment/README.md">Run the pilot</a> ·
  <a href="docs/host-compatibility.md">Set up a plugin</a>
</p>

**45 research phases · 81 skill bundles in the current catalog · 21 portable roles · Node.js 22+**

`aio-research` helps researchers plan work, preserve evidence, and verify what they produce. Start with one skill, choose a pack, or follow a complete workflow. Some skills are guidance; others include runnable local helpers. An installed skill is not a claim that an experiment ran or a conclusion was verified.

**Run the study → Trace the result → Check the claim**

<p align="center">
  <img src="docs/media/research-pilot.gif" width="920" alt="Four scenes show which skill scripts run the study, produce statistics and visuals, check the claim, and verify all five artifacts." />
</p>

The demo plays once and labels each output with the skill script that actually produced it. It uses a synthetic fixture and does not invoke an AI agent or model.

Use the stages that fit the task. A review begins with the exact artifact and evidence; a resumption begins with the last verified checkpoint. Neither needs to start from scratch.

## Quick start

With Node.js 22+, list the packs from the current stable npm release:

```sh
npx --yes aio-research@latest list --packs
```

### Use the GitHub release

Download the tarball and its checksum from the [GitHub Releases page](https://github.com/techiewonk/aio-research/releases). Verify the checksum, then run these commands from the download folder, replacing `VERSION` with the exact version in the filename:

```sh
npx --offline --yes --package ./aio-research-VERSION.tgz -- aio-research list --packs
npx --offline --yes --package ./aio-research-VERSION.tgz -- aio-research install --project . --dry-run
```

Replace `.` with your existing project path. Remove `--dry-run` when the preview shows the intended destination. The tarball is distributed through GitHub Releases; these commands do not depend on an npm registry release.

### Work from a checkout

```sh
node bin/aio-research.mjs list --packs
node bin/aio-research.mjs list --agents
node bin/aio-research.mjs plan --phase R33 --route review
node bin/aio-research.mjs install --project . --pack research-engineering --dry-run
```

| Choose | What gets installed |
|---|---|
| No selector, or `--pack starter` | Paper retrieval, statistical analysis, and figure planning |
| `--pack research-engineering` | Software selection, code testing, and independent verification |
| A skill ID, such as `research-experiment-execution` | Only the requested skill and its bundled files |

The installer copies to the target project’s `.agents/skills/`, refuses existing skill folders, and does not configure tools, enable hooks, or grant permissions. Direct discovery depends on the host.

## Follow one result through the pipeline

From the checkout root, choose a fresh output directory. The pilot runs on synthetic data and does not contact a provider.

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

The CLI reports these handoffs in `skillRuns` and reports the separate claim check in `claimCheck`. Verification reruns the same scripts and rejects any of the five files that differ. It is a reproducibility check for the fixture, not independent scientific approval or a test of host skill activation. See the [pilot workflow cards](workflows/pilot-workflows.md) for failure and return paths.

## Use it in your host

| Host | Build a local plugin from the checkout |
|---|---|
| **Claude Code** | `node bin/aio-research.mjs plugin --target claude-code --output ./aio-claude` |
| **Codex** | `node bin/aio-research.mjs plugin --target codex --output ./aio-codex` |

The builder selects the starter pack unless you specify another. Use `--all --with-roles` to include all skill and role files. Claude Code gets native agent definitions; Codex gets portable role documents. Nothing registers itself. The [host guide](docs/host-compatibility.md) explains registration, isolated testing, and the optional Claude Code startup hook.

## Find the right guide

| If you want to… | Start with… |
|---|---|
| Scope a study or find the next phase | [Research phases](docs/research-phases.md) · [Granular workflows](docs/research-subphases.md) |
| Create, review, revise, or resume work | [Phase routing](workflows/phase-routing.md) · [Research loop](workflows/research-loop.md) |
| Choose a skill or review role | [Skill roadmap](docs/skill-roadmap.md) · [Agent roadmap](docs/agent-roadmap.md) |
| Check artifacts and authorization boundaries | [Task and artifact standard](docs/task-and-artifact-standard.md) · [Security and permissions](docs/security-and-permissions.md) |
| See what runs today and what remains planned | [Delivery plan](docs/delivery-plan.md) · [Repository design](docs/repository-design.md) |
| Review release procedures | [GitHub releases](docs/github-release.md) · [npm releases](docs/npm-release.md) |

## Contribute and verify

Keep changes scoped to a research phase, skill, or executable helper. Include the exact input, expected result, and a failure case when changing behavior. For docs, check commands against the current CLI and keep private research material out of the repository.

Run these checks before sharing a change:

```sh
npm test
npm run validate
node scripts/check-repo-links.mjs
npm pack --dry-run --ignore-scripts --json | node scripts/check-package.mjs
```

The checks cover workflow behavior, skill and role definitions, repository links, and package contents. CI runs on Windows, macOS, and Ubuntu with Node 22 and 24. The release workflow checks the tag and exact archive separately.

### Regenerate the demo

With Node.js and Python with Pillow available, run `python -I scripts/render-pilot-demo.py --scratch <temporary-directory>` from the checkout. Use an existing disposable directory. The script runs the synthetic fixture, checks the CLI's reported skill runs against the catalog, and renders the verified handoffs into `docs/media/research-pilot.gif`. It does not download data or install a provider. The renderer is a development tool, not a runtime dependency.

[Apache-2.0](LICENSE) · [Distribution notice](NOTICE)
