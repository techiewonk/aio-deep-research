# Check one slide replacement without changing the rest of the deck

Use this check when exactly one figure reuse request is unresolved and the deck owner wants to replace that slide. Hold the target slide and keep the previous deck untouched. This check compares editable source and figure bytes, not screenshots. It does not decide figure rights or approve the export.

1. Freeze the ordered slide IDs and SHA-256 pins from the original deck before editing. For each slide, pin its editable source bytes and its optional figure bytes separately. Keep this manifest independent of the candidate; rebuilding the expected base from the candidate would hide collateral changes.
2. Replace the held slide at its existing ID and position. Keep each unaffected slide's source and figure bytes unchanged. Use a separately reviewed disposition for the replacement figure and intended use; do not carry the old decision to new bytes. A replacement may also omit the figure and remove its corresponding record.
3. Call `checkSlideReplacement` in `scripts/check-isolated-slide-replacement-and-committee-brief.mjs`. Provide `expectedBase` in the shape returned by `snapshotSlides` (`id`, `sourceSha256`, `figureSha256`); use `null` for no figure. `before` and `after` are ordered `{ id, source, figure }` rows with raw Node `Buffer` values (`figure` may be `null`). Provide `slideId`, `useRevision`, `beforeRecords` and `afterRecords`; each figure record has `slideId`, `figureSha256`, `useRevision` and `decision` (`cleared` or `unresolved`). Inputs are bounded to 2–24 slides and 1 MiB per source or figure.
4. A stale base, changed slide inventory or ambiguous record is rejected. `held` reports stale, missing or unresolved figure records, changed bytes on unaffected slides, or a target not actually replaced. `replacement-checks-clear` means the byte and record checks passed only. Before release, separately review the replacement's claims and inspect the exact new render. The check does not derive claims, durations, permissions or visual observations from the records.

## Draft an evidence-linked committee outline

Call `planCommitteeBrief` with the held UTF-8 `sourceBytes`, a `sourceId`, an independently pinned `expectedSourceSha256` and a `proposedOrder` of `{ id, statement, line }` entries in presentation order. A statement must exactly match the indicated one-based source line; use `null` for an unresolved result. The draft retains the order and locators of exact matches and excludes unresolved or mismatched text; the private hold list records their IDs and reasons. An exact match locates wording, not scientific support or approval for sharing. Review the draft and all holds before creating a public outline.

Run the shared offline fixture from the checkout root:

```sh
node --test test/research-deck-assembly/scripts/check-isolated-slide-replacement-and-committee-brief.test.mjs
```

The records are fictional. The fixture exercises a held reuse request, an isolated replacement, and negative controls for edits on other slides and stale decisions. It runs no renderer or external service.

## Reuse existing render and parity checks

- `node --test test/research-deck-assembly/deck-visual-evidence.test.mjs test/research-deck-assembly/scripts/deck.test.mjs` checks the declared clipped-legend and OCR conflict holds, stale review binding and the notes-free HTML boundary. Declaration replays are not observations.
- `node --test test/research-deck-assembly/offline-deck-render-and-editability-replay.test.mjs test/research-deck-assembly/observed-moved-result-deck.test.mjs` contains opt-in local checks for OCR and clipping, exact rendered slide IDs, and the private-note marker boundary. The clipped inspection copy and the shareable derivative are different artifacts; do not treat the inspection copy as a release candidate.
- `node --test test/research-deck-assembly/deck-overflow-and-timing-retest.test.mjs test/research-deck-assembly/deck-timing-and-export-parity.test.mjs test/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.test.mjs` covers existing portions of source-bound timing plans and backup/export parity. The overflow test keeps compiler diagnostics separate from exact-render measurements. It does not join those measurements to an unsupported claim in the same six-minute frame plan.

A skip or a fixture declaration supplies no new native observation. Planned durations are not rehearsed speaking times. This replacement replay does not cover two-build overlap, Chinese glyph inspection after a split, native table or equation editability, or anonymity beyond the seeded marker tested by the existing deck fixtures.
