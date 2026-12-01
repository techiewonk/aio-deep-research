# Release adoption runbook

Use this before sharing an `aio-deep-research` release. The workflow verifies both public distribution paths and builds a draft kit and a weekly digest. It never releases, posts, messages, or adds tracking to the package.

## Run it

Prerequisites: Node 22+, npm and `tar` on `PATH`. Run the consumer check on a clean machine or disposable runner; it executes the verified project's installed CLI and synthetic fixture. The checked-in [Actions workflow](../.github/workflows/adoption-readiness.yml) requests only read access and does not pass credentials to the public verifier.

```sh
# Resolve the latest stable GitHub release and require npm latest to match it.
node scripts/verify-public-release.mjs > public-release.json

# Or verify both artifacts for one historical or beta tag without requiring it to be latest.
node scripts/verify-public-release.mjs v0.1.0 > public-release.json

node scripts/adoption-report.mjs draft public-release.json > draft-launch-kit.md
node scripts/adoption-report.mjs snapshot > adoption-metrics.json
node scripts/adoption-report.mjs digest public-release.json adoption-metrics.json > weekly-digest.md
```

Run from the repository root or use absolute script paths, and write the outputs outside the repository if you plan to keep them private. The optional argument accepts the formats used by the release workflow: `vX.Y.Z` and `vX.Y.Z-beta.N`. Discovery resolves the tag commit, reads the GitHub release asset digest and requires the sidecar, actual GitHub bytes, and npm bytes to agree. The npm bytes must also match registry SHA-512 integrity. This verifies public distribution consistency; release metadata and its sidecar are not independent signatures. If a future release changes package paths or the synthetic fixture contract, update and test the smoke checks before using them for that release.

The verifier emits a JSON receipt even on a release discovery or consumer failure and exits nonzero unless both paths pass. The draft omits both install links on failure, missing evidence, or a receipt older than seven days. Keep the receipt with the draft; use a receipt produced by a trusted workflow or verifier run, not one supplied by a third party.

## Enable scheduled reporting

| Trigger | Checks |
| --- | --- |
| **Run workflow** | Select a published tag or leave it blank to discover the latest stable version. |
| **Release published** | With `ADOPTION_REPORTS_ENABLED=true`, checks the event's exact tag. GitHub events emitted using `GITHUB_TOKEN` generally do not start another workflow. npm may also be published later than GitHub; manually rerun after both are published or wait for the scheduled stable check. |
| **Weekly, Monday 09:23 UTC** | With `ADOPTION_REPORTS_ENABLED=true`, checks the latest stable GitHub release against npm `latest`. No tags or hashes need to be edited per release. |

The Actions run publishes only public technical receipts and public counters as run artifacts, retained for 30 days. Never upload a private tally. Public stars and npm downloads are not first runs or repeat use. For authorized local traffic collection only, set `ADOPTION_TRAFFIC_TOKEN` in the environment; without access or on API failure the metrics remain unknown. Do not store the token in files or pass it on the command line.

## Add private beta evidence locally

Use only opt-in aggregate data. Create the following file **outside the repository**, replacing `null` with measured values. Do not include names, emails, raw feedback, or private research artifacts:

```json
{
  "starters": null,
  "unaidedSuccesses": null,
  "medianMinutes": null,
  "reviewerPassed": null,
  "blockers": null,
  "publicFirstRuns": null,
  "actionableObservations": null,
  "repeatUses": null,
  "maintainerHours": null
}
```

Run `node scripts/adoption-report.mjs digest public-release.json adoption-metrics.json /path/to/private-tally.json`. `reviewerPassed` means the reviewer traced the claim and saw tamper rejection on the disposable table. Record counts only for matching observation windows; leave unavailable fields as `null`. A favorable digest is not consent or authorization to send anything.

## Plan a browser-assisted announcement batch

This is a manual-approval procedure, not a browser job in Actions. Start with **one owned destination** (the project's GitHub Discussions if enabled); add a second owned channel or permissioned venue only if it reaches a distinct audience or the first channel cannot serve it. Check each venue's rules on the day. Use only contacts who opted in, on the channel they agreed to. Keep identities, consent records, drafts addressed to individuals and send results outside the repository.

1. **Prepare.** Select the release; refresh the GitHub and npm receipt; review the private beta digest. Create one row per proposed announcement or message with destination/account, release tag, final text, link, audience or consent reference, and planned send time. Leave drafts marked unsent.
2. **Approve.** Show the exact destinations and final text together. The maintainer approves a small named batch; a changed text, destination, or recipient needs new approval. Chrome access is not send approval.
3. **Send through the selected browser only after approval.** Recheck the release result, account, destination and opt-in state. Skip duplicates for the same release and destination. If the account is wrong, a rule changed, a recipient opted out, or the browser cannot confirm the first send, stop rather than retrying blindly. Do not move to an unapproved venue.
4. **Review.** Keep a private ledger with `release tag | destination/recipient code | approval | attempted time | sent/skipped/failed/unknown | confirmation or post URL`. Wait at least seven days between channel experiments so their results can be reviewed separately. No bulk cold messages, automated follow-ups without consent, or vote requests.

## Respond to a failed gate

Fix the failed distribution or consumer check before sharing either install path. If technical gates pass but beta evidence is missing, run the opt-in beta and preserve the unknown status until observations are available. Use the [research loop](../workflows/research-loop.md) to retain the exact tag, commit, asset hash and failure outcome (R42–R44) and to verify any correction. If scheduled runs should stop, disable `ADOPTION_REPORTS_ENABLED`; manual checks remain available. Do not retag or replace an existing published artifact to fix a failed check.
