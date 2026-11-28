---
name: research-dataset-collection
description: Collect an authorized dataset revision with a source, access record, expected digest, split lineage, and a reproducible acquisition receipt.
---

# Collect a versioned dataset

Use this after selecting a dataset and confirming who is authorized to acquire and use it. Record source, version, license or access terms, file list, expected digests and split definitions before transfer. Keep restricted data in its approved workspace, never the repository or npm package. Do not fall back to fetching another version without a new decision.

## Optional public adapter

When the authorized dataset is a public Zenodo record file, run `node adapters/fetch-public-file.mjs zenodo RECORD FILE SHA256 NEW-FILE --allow-network` from the npm package root. The digest must come from a trusted record or decision. There is no authentication, redirect fallback, or automatic provider selection. Record the acquisition receipt, license/access conditions and split lineage for the retrieved file before using it.

## Local acquisition

The bundled helper copies one already authorized local dataset file. It requires an independently recorded SHA-256 value and will not overwrite an existing destination:

```sh
node scripts/collect-local.mjs dataset.csv acquisition-input.json collected.csv > acquisition-receipt.json
```

The metadata input contains `source`, `revision`, `accessTerms`, `split`, and `sha256` as nonempty strings. Use `unsplit` when a split has not yet been assigned. This helper supports regular files up to 10 MiB. It does not fetch from the network, establish legal rights, validate the dataset's semantics, or check leakage. Hand the receipt and copied file to data quality review; a mismatch stops acquisition before writing the destination.
