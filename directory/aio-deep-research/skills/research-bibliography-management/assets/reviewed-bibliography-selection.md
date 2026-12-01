# Export a reviewed bibliography selection

Use the selection checker when you have reviewed a full batch and want to export specific eligible rows without dropping the other rows from the audit. The default `export-reviewed-bibtex.mjs export` still checks and exports the full worklist or emits nothing.

From the skill directory, use a version 1 [reviewed BibTeX worklist](../SKILL.md#export-a-checked-bibtex-draft). Record the lowercase SHA-256 of its exact bytes at review time. Then name each selected source ID exactly as it appears in the batch; citation keys are not selection IDs.

```sh
node scripts/check-reviewed-bibliography-selection.mjs check batch.json BATCH_SHA256 src-paperfold.1
node scripts/check-reviewed-bibliography-selection.mjs export batch.json BATCH_SHA256 src-paperfold.1
node scripts/check-reviewed-bibliography-selection.mjs round-trip batch.json BATCH_SHA256 selected.bib BIBTEX_SHA256 src-paperfold.1
```

1. Read `entries`, `findings`, and `selectionFindings` together. `entries` lists every original source ID with separate `selected` and `eligible` flags. Unselected records can be eligible; excluded errors still appear in `findings`. Every member of a case-insensitive key collision or identity group that would be merged is ineligible, even if only one member was selected. An unresolved identity group is also ineligible. Unknown, repeated, or ineligible selections block the entire requested export; the checker does not silently prune them.
2. On `selection-exported`, retain the JSON receipt and save the decoded `bibtex` string verbatim as UTF-8 to `selected.bib`, including its final newline. Do not save the whole JSON as BibTeX. Each `keyMap` row links one exported key to exactly one source ID, in original batch order. `inputSha256` pins the full batch, `subsetSha256` pins the derived worklist, and `bibtexSha256` pins the emitted UTF-8. Keep the receipt with the `.bib`: the source IDs are in the receipt, not embedded in the entries.
3. Replay with the same batch pin and selected IDs and the pin of the candidate BibTeX. The candidate may use a different field or entry order, but it must preserve every selected key and emitted field, including title capitalization and the extra title braces. Unexpected entries, changed fields, and malformed or duplicate-key candidates do not pass. `roundTripFindings`, when present, concern the candidate; `findings` still describes the full source batch.

The source-checkout test (`node --test test/research-bibliography-management/reviewed-bibliography-selection.test.mjs`) has an article missing `journal`, two entries reusing `PaperTwice:73`, and a valid but unselected `src-spare`. Selecting only `src-paperfold.1` emits only `PaperFold:73` with `title = {{Échos of LiDAR in Paper Folds}},`. The receipt names the missing field, both IDs that repeat the key, and the valid unselected ID. The test also checks that neither member of a shared DOI group can be selected by filtering out the other.

Exit `0` means ready, exported, or preserved for the named selection only. Exit `1` means the selection or replay is blocked; no BibTeX field is emitted. Exit `2` means an invocation, pin, structural input, or local check failed before a complete receipt could be produced. Worklists must have 1–64 records and fit within 1 MiB; candidate BibTeX is capped at 20 MiB. Inputs must be regular local UTF-8 files. The command uses local temporary snapshots and does not edit the inputs. It does not look up metadata, authenticate evidence, compile TeX, or verify manuscript citation support.
