# Pinned citation and held DOI checks

Run the shared offline acceptance fixture from the checkout root:

```powershell
node --test test/research-bibliography-management/scripts/check-held-doi-metadata-and-numeric-first-use.test.mjs
```

The fixture uses fictional records. It neither resolves an identifier nor starts a renderer. It checks two independent parts of the bibliography workflow:

- [Numeric proof](scoped-reference-intake-and-numeric-citation-proof.md#numeric-proof)
- [Recorded metadata](recorded-doi-format-replay.md#recorded-metadata-profiles-and-original-byte-limits)

## Existing citation-style replay

See [Existing citation-style replay](scoped-reference-intake-and-numeric-citation-proof.md#existing-citation-style-replay) for what this separate check observes and [Replay pinned citation styles](pinned-csl-rendering-replay.md) for prerequisites.
