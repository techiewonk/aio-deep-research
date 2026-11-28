# Publish beta releases with GitHub Actions

GitHub Releases and npm are separate destinations. The GitHub workflow does not publish to npm. Keep prerelease versions under `vMAJOR.MINOR.PATCH-beta.N` and do not promote them to latest.

## Existing beta

The workflow's read-only verification job checks the first prerelease's exact commit and both uploaded assets. It does not move the tag, rebuild the historical archive, or replace the release. That prerelease predates the workflow; a verification run is not a claim that the workflow originally published it.

## Future beta

1. A repository owner must restrict creation of beta tags to release maintainers, prevent updates or deletion of those tags, configure required reviewers on the `github-prerelease` environment, and explicitly set `GITHUB_PRERELEASE_ENABLED` to `true`. Without the variable, the workflow can build an archive but cannot publish it. This setup does not change repository settings.
2. Review the source, version, lockfile, tests and package boundaries. With release approval, push the matching **lightweight** beta tag. The tagged commit must contain the workflow and package checks. Once the workflow is on the default branch, a maintainer can also dispatch it for a reviewed tag.
3. The workflow reads the exact tag ref. If a release already exists, it skips the build and publish jobs. Otherwise it checks the package version, builds and tests the archive, and uploads it with its SHA-256 file. The protected publish job uses only that artifact, rechecks the tag and checksum, and never replaces an existing release or publishes to npm.

For npm, use the separate [npm release runbook](npm-release.md). The first npm publish requires an authenticated package owner; trusted publishing and npm configuration are separate from GitHub Releases.

## Repository link policy

Keep product docs and shipped content free of links to unrelated repositories. A source audit checks tracked text, and a separate package check applies the same link policy to files in the distribution. Maintainer research records stay out of the public tree and archive. The code-host link check is not a copyright or provenance review; standard workflow action dependencies and standalone specifications are distinct from upstream product references.
