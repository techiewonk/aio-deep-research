# Replay local bibliography exceptions

Use the [replay module](../scripts/check-held-bibliography-exception-replay.mjs) with held fictional records. It never reads a provider, opens vault paths, or runs TeX. From the source checkout root, run:

```sh
node --test test/research-bibliography-management/held-bibliography-exception-replay.test.mjs
```

## Preview a vault relocation

`previewVault(items, snapshot)` extends the [attachment preview](note-creation-and-attachment-relocation-preview.md). Supply its item rows and a `Map` of held path labels to byte arrays. Include all UTF-8 notes in the inventory, even when they are not being moved or created. It scans for literal `[[incoming/dune.txt]]` and `[[archive/dune.txt]]` tokens; it is not a Markdown or Obsidian parser and does not interpret aliases, relative note names, anchors, or code blocks. A target is reported as `stale-wikilink` if already absent or if the preview proposes moving it away. Each finding gives the note label, 1-based line and UTF-16 column, and the SHA-256 of the note bytes. An occupied destination blocks the move, and a note already present is not overwritten. Invalid UTF-8 in the note inventory refuses link scanning rather than guessing.

Keep the proposal and its inverse together. The link finding is not a proposed note edit. When reviewing a later snapshot, supply the reflected attachment labels and note bytes; a move no longer appears once reflected, but a still-stale link remains visible. Neither replay authorizes or performs a file operation.

## Crosswalk held authority assertions

The three metadata replays below accept bytes, not filenames. Use compact UTF-8 JSON plus one LF (the bytes of `JSON.stringify(value) + '\n'`) and pin their exact SHA-256 at intake. Inputs over 32 KiB, changed pins, and inputs outside the stated fields are refused. Use fictional `synthetic:<token>` IDs (lowercase ASCII letters, digits or hyphens, 1–40 characters after the colon). The returned `snapshotSha256` identifies the snapshot; a pin does not authenticate its sources.

`reviewAuthority(bytes, sha256)` takes `{ entities, assertions, queries }`:

- Entity rows are `{ id, kind, name }`, with `kind` one of `person`, `university`, or `hospital`.
- Assertion rows are `{ source, locator, label, entityId, reason }`. A source and locator together identify one held assertion. Keep conflicting sources separate, even if the literal names are identical.
- Query rows are `{ id, label, anchor }`. Use `null` or an exact `{ source, locator, entityId }` pointing to an assertion for that label. A single candidate is accepted **within the snapshot** only when an anchor and a differently labeled source both assert the exact same mapping. Multiple candidate IDs always remain ambiguous. The receipt retains the source reasons instead of collapsing names or inferring a match for an unlisted variant.

Do not convert a crosswalk into an authorship decision. Use the separate [same-name author binding replay](same-name-author-work-binding.md) to retain conflicting dated affiliations and withhold exact work/person pairs without a held approval. The fixture tests withholding with no approvals; it does not simulate a reviewer approving a link.

## Separate edition identity from passage evidence

`reviewEditionHoldings(bytes, sha256, request)` takes snapshot `{ workId, catalog, editions, holdings }`. Edition rows `{ isbn, pages, locator }` describe two or more distinct editions of that work. `isbn` is `synthetic-isbn:` followed by 13 digits (not a real ISBN); `pages` is a reported page count, not a reviewed passage. Holding rows `{ isbn, locator }` list only the editions actually present in the frozen, named inventory. Supply `{ requestedIsbn, candidateIsbn, page }` as the request; page is a one-based integer from 1 to 10,000.

`unavailable-in-snapshot` is scoped to that inventory. The checker returns `edition-mismatch` rather than substituting the candidate ISBN, even when that candidate is held. The same ISBN still gives `page-not-verified`, not passage evidence. See the [edition-specific page replay](edition-specific-page-evidence.md) for checking a separately held page report.

## Keep competing variant attributions

`reviewVariants(bytes, sha256)` takes `{ variants, queries }`. Each variant `{ id, title, attributions }` has its own ID and one or more `{ name, source, locator }` claims. Keep all source claims and do not merge variants on title alone. A query row is `{ id, scope, source, locator, outcome, variantIds, diagnostic }`. For `completed`, supply an array of known variant IDs (empty only for no match in that scope) and a `null` diagnostic. For `failed`, use `null` variant IDs and the recorded diagnostic. A failed query cannot be interpreted as a successful empty result.

## TeX diagnosis needs recorded build evidence

[Citation-key preflight](../SKILL.md#preflight-citation-keys-against-a-held-bibliography) checks key presence, not backend/style compatibility. To assess that distinction, use the [TeX log review procedure](note-creation-and-attachment-relocation-preview.md#keep-tex-backend-diagnosis-separate). Save the source/configuration, style, bibliography and complete recorded diagnostics for each frozen variant and record the SHA-256 of each exact input and log. An undefined-citation warning alone cannot distinguish an absent entry from an earlier backend error. This checkout exercise does not include the paired build evidence and neither runs a compile nor changes the configured backend.
