# Campaign status receipts

Use `campaignReceipt` to read a synthetic campaign snapshot without running another attempt. Supply `access: { project, allowedProjects }` from a caller-authorized context, not from the snapshot. Use unique attempt and proposal IDs and unique evidence locators within the project. Evidence is resolved only among artifacts in the selected project. Each pin supplies `locator` and expected `sha256`; the check hashes the supplied artifact `bytes` and reports whether the observed digest matches. A missing or ambiguous locator is not a byte mismatch. This does not authenticate the caller or validate the classification of the inputs.

## Recorded budget and attempts

Pass a project-labeled `snapshot` and `artifacts`. The snapshot supplies the declared `authorizedTotal`, the list of completed `attempts`, and ordered `proposals`. An out-of-scope snapshot returns `unavailable`. A total that is not a safe integer or is below the attempt count, or an ID collision across attempts and proposals, returns `unverified-budget`.

The remaining budget is the recorded total minus the number of recorded attempts, regardless of outcome. A matching pin is required to report a `failed-run` or `valid-null`. A recorded failed check is a `failed-run` even when the observation says `no-difference`. A `valid-null` requires both recorded passing checks and that observation. Without matching evidence, or when neither condition applies, the outcome is `unverified`. Matching bytes do not independently establish that a run occurred or that its checks passed.

## Unexecuted proposals and owner disposition

Proposals are assessed in order. With one remaining attempt, the first proposal is `within-recorded-budget-not-executed` and a second is `held-insufficient-budget`. Neither status authorizes any action.

An optional `ownerDecision` is included only if its actor matches the owner named in the snapshot, its choice is `keep` or `discard`, and its attempt is traceable to a reported `failed-run` or `valid-null` with matching evidence. Otherwise the disposition is absent. The receipt is `report-only`: it records the stated choice and the supporting evidence, not live authorization or verified identity.

## Checkout replay

From the checkout root, run `node --test test/research-decision-memory/scripts/check-project-scoped-decision-receipts.test.mjs`. The companion test calls the [receipt checker](../scripts/check-project-scoped-decision-receipts.mjs) with supplied synthetic rows and bytes. R44 identifies fixture provenance, not execution of a promotion gate. The replay does not run campaign branches, store decisions, or grant approval.
