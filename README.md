# aio-research

Installable skills and workflows for reproducible research, research software, and publication.

Start with paper retrieval, statistical analysis, and figure planning. Add the opt-in research-engineering pack to compare software options, test changes on frozen fixtures, and verify results independently.

**Plan → Test → Implement → Review → Verify → Remember → Improve**

## Try the local CLI

```bash
node bin/aio-research.mjs list
node bin/aio-research.mjs list --packs
node bin/aio-research.mjs validate
node bin/aio-research.mjs plan --phase R33 --route review
node bin/aio-research.mjs audit --project .
node bin/aio-research.mjs install --project . --dry-run
node bin/aio-research.mjs install --project . --pack research-engineering
node bin/aio-research.mjs install --project . research-experiment-execution
```

Use an existing project as the target. With no selector the installer copies only the `starter` pack. Choose another pack with `--pack`, or pass individual skill IDs such as `research-paper-retrieval`. The CLI copies bundles to the target project's `.agents/skills/` without overwriting existing skill folders or configuring tools or hooks. The same commands are available as `aio-research` after installing the npm tarball. The installed host must support that discovery path.

## Start here

| Resource | What it covers |
|---|---|
| [Capability and delivery plan](docs/delivery-plan.md) | Full research scope, current versus planned, pilot sequence and release gates |
| [All 45 research and publication phases](docs/research-phases.md) | Topic selection, literature, experiments, analysis, review, publication, thesis and follow-up |
| [Seven-stage research loop](workflows/research-loop.md) | Stage behavior, evidence, return paths and review authority |
| [Granular phase map](docs/research-subphases.md) · [Branching workflows](workflows/phase-routing.md) | Subphases and route changes, with detailed R23, R25 and R33 skill boundaries |
| [Skill roadmap](docs/skill-roadmap.md) · [Agent roadmap](docs/agent-roadmap.md) | Standalone skills, nested checks, proposed roles and package status |
| [Pilot workflow cards](workflows/pilot-workflows.md) | Phase routes and verification checks, including the [runnable synthetic pilot](examples/synthetic-experiment/README.md) |
| Research reference audit (`docs/research-references.md`, source checkout only) | Pinned inventory, targeted source comparisons, scope limits, and adoption evidence |
| [Repository and skill design](docs/repository-design.md) | Canonical skills, agent roles, artifacts and milestones |
| [Claude Code and Codex plugins](docs/host-compatibility.md) | Build and validate local plugins without changing normal settings |
| [GitHub prereleases](docs/github-release.md) | Tagged archive verification and release through Actions |
| [npm packaging and release](docs/npm-release.md) | Local packaging, verification and separate npm setup |

Run `npm test` and `npm run validate` for the local checks. The skills guide tasks through the host agent and its available tools. The CLI lists, validates and installs the bundles.
