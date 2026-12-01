# Offline dataset metadata receipts

Use these checks to review **fictional, already normalized metadata** before treating two identities as interchangeable. They produce serializable receipts; they do not read dataset bytes, call repositories, run a query or join, submit an extract, transfer a file, or verify an authorization. Vendor names identify fixture cases, not supported integrations.

From the repository checkout root, run both fragments with standard Node:

```sh
node --test test/research-dataset-collection/scripts/check-offline-dataset-metadata-receipts.test.mjs
```

Import the four functions from `scripts/check-offline-dataset-metadata-receipts.mjs` in this skill. Each accepts local JavaScript records and returns a plain record. Invalid required fields throw `TypeError`; a well-formed request that cannot be reconciled gets a receipt with the reason or status instead. Arrays are limited to 32 entries each; identity strings are nonempty trimmed strings of at most 160 characters. Keep source metadata and any independently verified evidence separate from these receipts.

## 1. Repository identity and cached extract provenance

- `repositoryReceipt(records, request)` matches the exact `repository`, `recordId`, `version` and `fileId`. Supply normalized entries with `repository`, `datasetId` (the version-family key), `recordId`, `version`, `kind` (`release`, `draft` or `concept`) and `files` (`fileId`, `filename`, `access`: `public`, `restricted` or `unknown`). A `release` needs a recorded `confirmedId` to qualify; the helper does not verify that identifier with a provider. Title and filename are not lookup keys. A matched file's restricted filename twins are listed by record, version and file ID within the same repository and dataset family, without following any payload. An absent or ambiguous match is not a confirmed identity, and `transferred` is always `false`.
- `reconcileCachedExtracts(left, right)` takes rows with `id`, `coverage`, and any recorded `querySha256`, `outputSha256` and `rows`. Digests must be lowercase SHA-256 strings, but the helper only compares the declarations. Two matching output digests can have distinct query provenance; even matching query and output digests do not establish replay equivalence. `capped` stays `incomplete`, including with a partial count of zero. `unknown` means evidence was not established, `absent` means the input records that evidence is missing, and `failed` means the input records an unsuccessful attempt. None carries a row count. `verified-zero-as-recorded` means the input explicitly records complete coverage, zero rows and an output digest; it does not independently verify the empty output.

## 2. Measure compatibility, microdata and file access

- `measureCompatibility(left, right)` retains `productCode`, `variableCode`, `label`, `geographyVintage`, `geographyLevel` and `kind` (`estimate` or `enumeration`). Similar labels cannot override different vintages, levels, kinds or codes. `metadata-aligned` only means these metadata checks found no mismatch; no join was performed or authorized.
- `microdataReceipt(spec, readyExport)` retains a specification's `requestId`, `collection`, `sample`, `variables`, `codebookRevision`, `status` and `approval`. For a `ready` specimen with `approved-as-recorded`, the optional export must tie its `exportId` and `requestId` to the specimen, and its `codebook` (`collection`, `sample`, `revision`) must match the expected binding. An absent export, mismatched book, and approval not recorded are distinct outcomes. Separate saved requests retain their separate samples and revisions. Saved and pending requests are not performed, even if export metadata is supplied. A match only reconciles the declarations; it is not evidence of real permission.
- The Dataverse-style public file and restricted twin survive JSON serialization with dataset version, both file IDs and access states intact. The receipt describes the recorded restriction; it does not test or change an access control.
