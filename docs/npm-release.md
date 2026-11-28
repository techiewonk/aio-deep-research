# npm packaging and release

The current local draft is `aio-research@0.1.0-beta.1`, targeting Node 22 and later. It ships the bundles listed by `aio-research list`. The `starter` and `research-engineering` packs each contain three skills; additional bundles are individually selectable. The current distribution is Apache-2.0. Historical adaptations and their original notices are retained in the source-only provenance directory, not in the replacement package. See [NOTICE](../NOTICE). The package is not cleared for publication.

## Repository readiness gate

Use a separate repository/npm maintainer pass. First preserve the existing branches and untracked implementation. At the local review for this plan, `setup/npm-foundation` and cached `origin/main` were at `3e82ac6`, while local `main` was the unrelated root `46fa867`; the package and workflow files were untracked. Cached refs do not establish live branch state. Review differences before any reconciliation. Once authorized, confirm the live default branch, protection/rulesets, required checks and PR permissions, then prepare a reviewed branch based on the confirmed remote history. Do not force-push, reset the worktree or change remotes to reconcile it.

Require the reviewed source revision, passing CI, exact archive and digest, notice review, pack install results, and an authorized owner decision before publication. The workflow's `main` condition is not branch protection or independent approval. Package name/version eligibility, live CI, npm account access and 2FA, and trusted-publisher wiring are separate external checks; none was confirmed by the local review.

## Local verification

```bash
npm ci --ignore-scripts
npm test
npm run validate
npm pack --dry-run --ignore-scripts
npm pack --ignore-scripts
```

Inspect the exact packed file list and record its digest. Require `LICENSE`, `NOTICE` and any bundle-level license notices that still apply. Confirm that source-only inventory, private study data, tests and host configuration are not present. Install the tarball offline into a clean temporary consumer and run `aio-research list --packs` and `aio-research validate` from it. Use two empty target projects: dry-run and then install the default starter pack in one and `--pack research-engineering` in the other. Check exact membership, no dry-run writes, and collision refusal on retry. Existing workflow smoke checks are narrower; require these broader checks before publishing.

## Run with npx

After packing, resolve the tarball path from the repository and switch to an existing research project. Run this PowerShell example with the path to your project.

```powershell
$tarball = (Resolve-Path -LiteralPath '.\aio-research-0.1.0-beta.1.tgz').Path
Set-Location 'C:\path\to\research-project'
npx --offline --yes --package $tarball -- aio-research list
npx --offline --yes --package $tarball -- aio-research validate
npx --offline --yes --package $tarball -- aio-research install --project . --dry-run research-paper-retrieval
```

After the beta is published, run `npx aio-research@beta list`. After a version is tagged `latest`, run `npx aio-research list`.

## First public beta

Confirm that the intended npm account can register the unscoped name with `npm view aio-research name --registry https://registry.npmjs.org/` and that 2FA is enabled on that account. A registry 404 means there is no public version at the time of the check. npm determines name eligibility when the owner publishes.

When the owner approves the release, build and inspect the tarball from the approved source revision, run the local verification above, and sign in to npm with that account. Run the following from the directory containing the reviewed tarball and complete npm's 2FA prompt.

```powershell
npm login --registry https://registry.npmjs.org/
npm whoami --registry https://registry.npmjs.org/
npm publish .\aio-research-0.1.0-beta.1.tgz --registry https://registry.npmjs.org/ --tag beta --access public --ignore-scripts
npm view aio-research dist-tags --registry https://registry.npmjs.org/
```

This first local publish creates the package settings needed for trusted publishing. The automatic provenance in the GitHub workflow applies to future trusted publishes. The [npm guide for first-time public packages](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/) describes direct and staged release options.

## Publish later beta versions with GitHub Actions

The repository owner first makes the manual workflow at `.github/workflows/npm-release.yml` available on the default branch, `main`. Once npm shows the package settings, a package maintainer configures a GitHub Actions trusted publisher with these values.

| npm trusted publisher field | Value |
|---|---|
| Organization or user | `techiewonk` |
| Repository | `aio-research` |
| Workflow filename | `npm-release.yml` |
| Environment | Leave blank for this workflow |
| Allowed actions | Allow direct publishing with `npm publish` |

Configure the trusted publisher when the next beta is ready. npm gives a new configuration two days to complete its first successful publish. For each approved later beta, update the version in the manifest and lockfile together. Run **Publish npm beta** from GitHub Actions on `main` with the exact version in the manifest. The workflow verifies the version, tests and packs the package, smoke-tests the packed CLI, and checks the artifact hash before uploading that archive under `beta`. The publishing job authenticates through OIDC on a GitHub-hosted runner. npm requires Node 22.14.0+ and npm 11.5.1+ for this authentication. For a public package from the matching public repository, trusted publishing attaches provenance automatically. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)

A published name and version pair cannot be reused. Verify the release with `npm view aio-research dist-tags` and `npx aio-research@beta list`. Promote a verified stable release through the package owner's separate decision for the `latest` tag. [npm publish](https://docs.npmjs.com/cli/v11/commands/npm-publish/)
