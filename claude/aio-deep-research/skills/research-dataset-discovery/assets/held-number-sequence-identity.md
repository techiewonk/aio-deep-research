# Held integer sequence identity

A shared prefix finds candidates; it does not identify a sequence. This example uses only invented integer lists and fictional accessions. No registry, provider, or retrieval is involved.

```json
{"schemaVersion":1,"entries":[{"accession":"FICT-NUM-A","offset":0,"terms":[1,2,4,9,21],"related":[{"type":"related-sequence","accession":"FICT-NUM-B"}]},{"accession":"FICT-NUM-B","offset":3,"terms":[1,2,4,6,13],"related":[{"type":"related-sequence","accession":"FICT-NUM-A"}]}]}
```

The fixture is exactly the single JSON line above, encoded as UTF-8 without the fence or line endings. Pass those bytes to `openHeldNumberSequences` in [the bundled checker](../scripts/check-held-number-sequence-identity.mjs), which checks their SHA-256 before decoding them.

- Call `snapshot.identify([1, 2, 4])` to get both candidates: `FICT-NUM-A` at index `0` and `FICT-NUM-B` at index `3`. An offset is the index of the first listed term, not an instruction to skip terms.
- Call `snapshot.identify([1, 2, 4], { accession: 'FICT-NUM-B', offset: 3 })` to check the pair against the pinned snapshot. The result selects `FICT-NUM-B` and keeps its `related-sequence` link to `FICT-NUM-A`. A missing or crossed pair leaves the candidates unresolved. Even a longer prefix that leaves only one candidate does not verify its identity.

Verification applies only to these fixture bytes. It says nothing about external sequence identities or access.
