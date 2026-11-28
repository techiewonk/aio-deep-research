<h1 align="center">aio-research</h1>

<p align="center"><strong>From research question to a result someone else can check.</strong></p>

<p align="center">
  <a href="https://github.com/techiewonk/aio-research/releases/tag/v0.1.0-beta.1">Download beta</a> ·
  <a href="docs/research-phases.md">Explore the 45 phases</a> ·
  <a href="examples/synthetic-experiment/README.md">Run the pilot</a> ·
  <a href="docs/host-compatibility.md">Set up a plugin</a>
</p>

**45 research phases · 79 skill bundles · 21 portable roles · Node.js 22+**

`aio-research` helps researchers plan work, preserve evidence, and verify what they produce. Start with one skill, choose a pack, or follow a complete workflow. Some skills are guidance; others include runnable local helpers. An installed skill is not a claim that an experiment ran or a conclusion was verified.

**Plan → Test → Implement → Review → Verify → Remember → Improve**

Use the stages that fit the task. A review begins with the exact artifact and evidence; a resumption begins with the last verified checkpoint. Neither needs to start from scratch.

## Quick start

### Use the GitHub beta

Download `aio-research-0.1.0-beta.1.tgz` and its checksum from the [GitHub prerelease](https://github.com/techiewonk/aio-research/releases/tag/v0.1.0-beta.1). Verify the checksum, then run these commands from the folder containing the archive:

```sh
npx --offline --yes --package ./aio-research-0.1.0-beta.1.tgz -- aio-research list --packs
npx --offline --yes --package ./aio-research-0.1.0-beta.1.tgz -- aio-research install --project . --dry-run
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

| Handoff | Artifact | What it preserves |
|---|---|---|
| Run | `run.json` | Protocol, input and runner digests, and the observed result |
| Analyze | `results.json` | Recalculated estimates, units, and the exact source revision |
| Render | `table.csv` and `plot.svg` | Two outputs tied to the same results ledger |
| State and check | `claim.json` | A descriptive claim and its exact evidence locators |

The verify command regenerates all five artifacts and refuses discrepancies. It is a reproducibility check for the fixture, not independent scientific approval. See the [pilot workflow cards](workflows/pilot-workflows.md) for failure and return paths.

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
| Review release procedures | [GitHub prereleases](docs/github-release.md) · [npm releases](docs/npm-release.md) |

## Verify a change

```sh
npm test
npm run validate
node scripts/check-repo-links.mjs
npm pack --dry-run --ignore-scripts --json | node scripts/check-package.mjs
```

The checks cover workflow behavior, skill and role definitions, repository links, and package contents. CI runs on Windows, macOS, and Ubuntu with Node 22 and 24. The release workflow checks the tag and exact archive separately.

[Apache-2.0](LICENSE) · [Distribution notice](NOTICE)
