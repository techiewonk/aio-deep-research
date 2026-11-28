# Publish releases with GitHub Actions

GitHub Releases and npm are separate destinations. GitHub Actions can publish a GitHub release on its own, or dispatch npm publishing for the same archive after a successful GitHub release. Automatic publication is opt-in.

## Existing beta

The workflow's read-only verification job checks the first prerelease's exact commit and both uploaded assets. It does not move the tag, rebuild the historical archive, or replace the release. That prerelease predates the workflow; a verification run is not a claim that the workflow originally published it.

## Release a reviewed version manually

1. Match the version in `package.json`, `package-lock.json`, and the changelog. Verify tests and the repository-link audit, and merge the reviewed source through the normal review process.
2. Create and push a new **lightweight** tag at the reviewed commit. Use `vMAJOR.MINOR.PATCH` for stable releases and `vMAJOR.MINOR.PATCH-beta.N` for prereleases. Do not move or reuse an existing tag. A stable tag must point to the current `main` commit.
3. With explicit release approval, dispatch the workflow on `main`:

   ```sh
   gh workflow run github-release.yml --ref main -f tag=v0.1.0 -f commit=APPROVED_SHA
   ```

The workflow resolves the exact tag, checks the package name and version, tests and installs the archive offline, and runs the synthetic pilot. The publish job rechecks the tag and checksum before attaching the archive and its SHA-256 file. It never replaces an existing release. Stable releases are marked latest; beta releases are marked prerelease. Beta publication also requires the prerelease setting below.

## Enable automatic release on tag push

A repository owner should first restrict release tag creation to release maintainers, prevent tag updates and deletion, and configure required reviewers on the `github-stable-release` and `github-prerelease` environments. Set only the variables for the destinations and channels you want to enable:

| Repository variable | Effect when `true` |
|---|---|
| `GITHUB_STABLE_RELEASE_ENABLED` | A stable tag push can publish a GitHub release. The tag must point to the current `main` commit. |
| `GITHUB_PRERELEASE_ENABLED` | A beta tag can publish a GitHub prerelease. |
| `NPM_TRUSTED_PUBLISHING_ENABLED` | After a successful GitHub publish, dispatch the separate npm workflow; also allow its publish job to run. Enable only after npm trusted publishing is configured. |

The workflow must already be present in the tagged commit. A stable or beta tag push with its GitHub variable unset can build the archive but cannot publish it. Existing releases are not overwritten. Follow the [npm release runbook](npm-release.md) for the first publish and trusted publisher setup.

## Repository link policy

Keep product docs and shipped content free of links to unrelated repositories. A source audit checks tracked text, and a separate package check applies the same link policy to files in the distribution. Maintainer research records stay out of the public tree and archive. The code-host link check is not a copyright or provenance review; standard workflow action dependencies and standalone specifications are distinct from upstream product references.
