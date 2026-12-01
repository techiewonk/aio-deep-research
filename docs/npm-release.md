# npm packaging and release

The npm release uses the exact tarball from the matching GitHub Release. Stable versions use `latest`; prereleases use `beta`. GitHub and npm are separate destinations; a GitHub release alone does not create an npm package.

## Verify the archive before publishing

Download `aio-deep-research-VERSION.tgz` and its checksum from the [matching GitHub release](https://github.com/techiewonk/aio-deep-research/releases), using the exact release version. Verify the SHA-256 and confirm the tag points to the reviewed source. The package checks and synthetic pilot must pass against the exact tarball. Keep source-only research records and private data out of the archive. Do not regenerate different bytes for npm.

## First npm publication

A repository workflow cannot use npm trusted publishing until an authorized maintainer can configure trust on the npm package. For the first stable release only, the owner can dispatch **Publish npm release** from `main` with the version, exact tagged commit, verified archive SHA-256, and `use_token=true`. This requires a publish-capable `NPM_TOKEN` secret on the GitHub `npm-release` environment. Use the shortest-lived token with only the needed npm permissions, restrict the environment to `main`, and configure a reviewer when a separate approver is available. The token path runs only for a stable archive and a namespace that is not yet published. The token is not used by automatic dispatches; revoke it and remove the secret after bootstrap.

If you prefer an interactive first publish, verify name eligibility and authentication. In your terminal, from the directory containing the exact reviewed tarball:

```sh
npm login --registry https://registry.npmjs.org/
npm whoami --registry https://registry.npmjs.org/
npm publish ./aio-deep-research-0.1.0.tgz --registry https://registry.npmjs.org/ --tag latest --access public --ignore-scripts
npm view aio-deep-research dist-tags --registry https://registry.npmjs.org/
```

Complete any authenticator prompt in your terminal. Do not send codes or registry credentials in chat. If a version exists, compare its registry archive digest before using it; do not overwrite or reuse a published version.

## Future releases with trusted publishing

On the npm package, a maintainer configures a GitHub Actions trusted publisher:

| Field | Value |
|---|---|
| Organization or user | `techiewonk` |
| Repository | `aio-deep-research` |
| Workflow filename | `npm-release.yml` |
| Environment | `npm-release` |
| Allowed action | Direct publishing |

Configure the corresponding GitHub environment and set `NPM_TRUSTED_PUBLISHING_ENABLED=true` only after trust is established. The workflow uses OIDC on a GitHub-hosted runner; it does not need an npm token in repository secrets. Use a supported Node and npm combination (Node 22.14.0+ and npm 11.5.1+ for trusted publishing; the workflow uses Node 24).

Run **Publish npm release** from `main` with the exact version and approved source commit, or enable the [automatic GitHub-to-npm chain](github-release.md#enable-automatic-release-on-tag-push). The workflow requires the tag to match that commit and requires the commit to be in the dispatched `main` history. It compares GitHub's asset digest, the uploaded checksum, and the downloaded bytes. After offline validation and the synthetic pilot, its separate publish job checks the digest again and uses the matching dist-tag. With `NPM_TRUSTED_PUBLISHING_ENABLED` unset, it verifies the archive but skips publication.
