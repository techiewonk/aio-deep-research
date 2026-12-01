# Repository design

Keep one canonical set of skills under `skills/`. The installer copies selected skills into `.agents/skills/` inside the target project. Packs in `catalog/skills.json` group skills for installation without changing their standalone use. Portable role definitions live under `agents/`; they are distributed with the package but not installed by the skill CLI. Provider-specific packaging and API integrations are adapters. Create implementation folders as their first real artifacts enter the repository.

## Target layout

This is a roadmap, not the current filesystem. Add folders with their first tested use. The [delivery plan](delivery-plan.md) tracks capability coverage and current status; the [skill roadmap](skill-roadmap.md#implementation-and-packaging-boundaries) names planned bundle IDs.

```text
aio-deep-research/
├── README.md, AGENTS.md, LICENSE, NOTICE  # Product guidance and legal notices
├── package.json, package-lock.json      # npm identity and allowlist
├── .github/workflows/                   # CI, package smoke checks, explicit release
├── agents/                              # Portable roles, handoffs and review scope
├── assets/                              # Shared templates; no private study data
├── bin/                                 # Local CLI entry point
├── catalog/                             # Skills, roles, workflows and pack membership
├── commands/                            # Thin user entry points, if needed
├── config/                              # Defaults and examples; no credentials
├── contexts/                            # On-demand guidance and context profiles
├── docs/                                # Phases, roadmaps, standards and runbooks
├── evals/                               # Activation, behavior, quality and cost comparisons
├── examples/                            # Reproducible public or synthetic fixtures
├── guardrails/                          # Policy checks and read-only configuration audit
├── hooks/                               # Opt-in host events that delegate to policy/helpers
├── manifests/                           # Install profiles and tested host capabilities
├── memory/                              # Explicit checkpoint and decision code, not user data
├── plugins/                             # Host-specific distribution projections
├── adapters/                            # Optional provider capabilities: datasets, papers, compute
├── provenance/                          # Source inventory, reviews and license disposition
├── rules/                               # Research integrity and data/review guidance
├── schemas/                             # Versioned task, artifact, run and review contracts
├── scripts/                             # Deterministic validation and packaging tools
├── skills/                              # Flat standalone bundles with optional local resources
├── test/                                # CLI, contract, boundary and regression fixtures
└── workflows/                           # Phase cards, branch routes and handoff graphs
```

Pack membership lives in `catalog/`, not in duplicate skill folders. Install manifests resolve those IDs; plugins and provider adapters must not silently enable hooks or add permissions. **Rules guide, guardrails enforce, hooks invoke, memory records, and audits report.** Start with a first-party read-only configuration audit. The package does not bundle or enable an external scanner. Put real task records, datasets and checkpoints in the user's authorized project workspace, outside package inputs.

## Skill bundle

Each folder has a `SKILL.md` with a precise trigger, required inputs, decision steps, outputs and observable acceptance checks. Add `references/` for substantial method detail, `assets/` for templates a skill genuinely fills, and `scripts/` for repeatable deterministic work. Keep standalone use viable. The full loop adds shared handoff records for continuation or review.

## Runtime boundaries

The toolkit owns research methods, versioned handoffs, and bounded checks. It does not try to become a general document, identity-matching, or statistics runtime.

| Capability | Supported boundary | Not bundled or automated |
|---|---|---|
| PDF evidence | Extract native text from a permitted local PDF with explicitly selected tools. Accept separately reviewed OCR text with original-source and page provenance; keep unavailable pages unresolved. | An OCR engine, automatic OCR dispatch, and claims that a missing extraction means the page is blank. |
| Bibliographic identity | Reconcile exact identifiers conservatively and carry reviewed record-to-report and report-to-study links into screening. | Unattended fuzzy merges, silent version substitution, or automatic eligibility decisions. |
| Statistical inference | Document the design and assumptions, accept results from a separately verified analysis, and run bounded synthetic demonstrations tied to exact outputs. | A general estimator library or automatic inference for arbitrary data. |

A broader execution adapter requires explicit configuration, a real acceptance fixture, and clear evidence and permission boundaries. It must not change default installation or turn missing evidence into a passing check.

## Shared records

| Record | Key fields |
|---|---|
| Project and artifact | Stable ID, revision, kind, related inputs, owner and approval state |
| Evidence and claim | Source identity, exact locator, extraction and access state, claim ID and support or uncertainty |
| Research run | Protocol, dataset or source revision, environment, parameter or procedure, outputs, outcome, timestamp and deviations |
| Review and verification | Target ID and revision, rubric, evidence, severity, owner, fix, closure check and disposition |
| Memory and improvement | Scope, source and observation date, supersedes link, lessons and change evidence |
| Release | Approved artifact revisions, venue and persistent identifiers, access conditions and correction record |

Use lightweight records initially. Treat changes in inference, eligibility, data versions or release as versioned events. An implementation should validate references and prevent a stale review from clearing a newly changed artifact.

The [delivery plan](delivery-plan.md#implementation-order-and-release-boundaries) owns implementation order and release boundaries. The smallest experiment-to-rerun increment is not the full experiment-to-claim pilot. The 33 original skills in the prior pilot are candidate inputs for migration; validate each against the new loop before shipping it. Maintainer-only source comparisons and migration records stay in the source checkout rather than in the npm package. First-party files are Apache-2.0; see [NOTICE](../NOTICE) for file-specific attribution. Confirm distribution scope and release readiness before any publication.
