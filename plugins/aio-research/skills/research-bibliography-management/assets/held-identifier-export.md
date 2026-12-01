# Export and replay a held DOI/PMID match

Use this offline check to turn one reviewed DOI/PMID alias match into one BibTeX entry. The [held identifier intake](held-identifier-intake.md) checks the complete fixture first. The [reviewed bibliography selection](reviewed-bibliography-selection.md) then exports or replays a one-row worklist. Other intake rows remain in the receipt; they are not exported or repaired.

From the skill directory, review the held fixture and pin its exact bytes. Use the exact `recordId` from `stableKeys` for the kept row, not its citation key or an alias ID. The group must have matched DOI and PMID requests, contain both observed identifiers, and contain no arXiv claim. If an arXiv version conflict is connected to the selected group, the whole group stays unresolved.

```sh
node scripts/check-held-identifier-intake.mjs held.json FIXTURE_SHA256
node scripts/check-held-identifier-export.mjs export held.json FIXTURE_SHA256 KEPT_ID
node scripts/check-held-identifier-export.mjs round-trip held.json FIXTURE_SHA256 KEPT_ID selected.bib BIBTEX_SHA256
```

1. On `selection-exported`, save the decoded `selection.bibtex` string as UTF-8, keeping its final newline. Keep the receipt and the original fixture. `intake.unresolvedIdentities` names the held rows and the reasons they were excluded. `intake.status` can be `blocked` even when the explicitly requested match exports successfully.
2. Check `sourceIds`, `fieldSources`, and `selection.keyMap`. `sourceIds` lists the kept row and its aliases; the key map has only the kept row. `fieldSources` points to the exact fixture reply for the key, type, and each emitted field. Title, authors, year, version and any journal come from the kept reply. DOI and PMID use observed canonical values from the kept reply or, if absent there, from an agreed alias. The version becomes a BibTeX `note`; missing metadata is not filled in.
3. Replay with the original fixture pin and a separate exact-byte pin for the candidate BibTeX. For the unchanged export, use `selection.bibtexSha256`. `worklistSha256` identifies the derived one-row worklist, not the full fixture. Replay checks the key and all emitted fields; it can accept a different field order in the supported syntax, but only when the candidate's bytes match its own pin. `intake.bibtexRepair.findings` distinguishes brace errors from duplicate citation keys. A well-formed candidate with changed fields fails in `selection.roundTripFindings` instead.

The source-checkout test (`node --test test/research-bibliography-management/scripts/check-held-identifier-export.test.mjs`) uses synthetic records, not citations. It exports and replays `ToyFold2028` for `mock-doi` and `mock-pmid`. The separate `held-doi` and `held-arxiv` rows share a DOI but disagree on the arXiv version; neither exports. The test pins the original fixture and the expected BibTeX independently and checks that neither input is modified.

Use regular files on a trusted local filesystem. The fixture and candidate are each capped at 1 MiB and must be UTF-8 without a BOM. The fixture must be valid version 1 intake JSON, with at most 128 records, at most eight JSON container levels, and no duplicate object keys, including escaped spellings. Exit `0` means the requested entry exported or replayed; `1` means selection or replay was blocked; `2` means an invocation, input, or local helper failed. No provider is contacted, and citation support is not assessed.
