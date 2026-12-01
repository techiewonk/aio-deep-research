# Review a theme worksheet and interaction snapshot offline

Use the [local replay functions](../scripts/check-theme-worksheet-and-interaction-snapshot.mjs) with held, synthetic JSON-shaped records. These checks validate the handoff; they do not run searches, verify a provider, authenticate approval, or establish whether a source supports a real-world claim. No external tools or credentials are needed. Lists are capped at 32 entries.

## Theme-led worksheet

Pass a record to `surveyWorksheet`:

- `outline`: ordered rows with `id` and `title`. Hold `outlineSha256` from `outlinePin(outline)` separately; do not regenerate it from a changed outline.
- `sections`: one row per outline ID, with `id`, ordered `passageIds`, `minimumWorks`, `approval`, and `followUpId`. `approval` is the held digest from `sectionPin(outlineSha256, id, orderedPassages)`, or `null`. A digest binds the cited passages in order, not reviewer identity or authorization. Keep the old digest when replacing a citation. `followUpId` is `null` or the ID of a same-section unrun search.
- `passages`: `id`, `workId`, `sourceSha256`, `locator`, `excerpt`, and reviewed `stance` (`supporting` or `contrary`). Source hashes and locations are supplied anchors; this checker does not read source bytes.
- `cap` and `searches`: each search has `id`, `sectionId`, `source`, `query`, `terminal`, `count`, and `failure`. A reviewed exact terminal count of `0` records an empty result. A failed source has `terminal: false`, `count: null` and a reason in `failure`; an unrun follow-up has those same first two values and `failure: null`. Partial pages are outside this replay. A failure counts toward the cap; a follow-up does not. At cap, a theme below `minimumWorks` distinct cited works must name its unrun follow-up.
- `chain`: `seedId` and two ordered `edges` with `citing`, `cited`, and `locator`. The first edge goes from the seed to a shared reference; the second goes from a newly found work to that same reference. The edges are discovery only. `comparison` supplies `sectionId`, `supportingId` and `contraryId`; those IDs must point to passages in that section from the seed and the newly found work, respectively.

In a toy ramp review, the roll-distance section can compare the two pinned tray passages, while the distance-marks section remains open: one source returned an exact zero, another failed, and the thin theme has a narrower unrun search. Replacing the distance-marks citation makes its approval stale without affecting the roll-distance approval. The final worksheet returns `held` rather than treating the open section as finished.

## Reference-backed interaction snapshot

Pass a record to `interactionEvidence`:

- `release`, `denominatorSize`, and `pairs`: the denominator is the number of distinct directed candidate pairs, not the evidence count. A pair carries `id`, `from`, `to`, `coverage` (`available` or `unavailable`), `unmappedIds` (a subset of its endpoints), and `evidenceIds`.
- `evidence`: each row has unique `id`, owning `pairId`, `type`, `locator`, source `release`, `stance` (`supports` or `contradicts`), and recorded `review` (`corroborated` or `provisional`). Assign each evidence ID exactly once to its owning pair. Preserve the evidence type and locator even when a record is stale, opposed, or attached to an unmapped pair.
- `snapshotSha256`: hold the lowercase SHA-256 of the UTF-8 `JSON.stringify([release, pairs, evidence])`. Use the held array order and object field order. The replay checks the supplied snapshot, not the cited source bytes or releases.

For example, a fabricated ornamental-plant snapshot can have six pairs and seven references. Only one pair with current corroborated support is reported as supported. A provisional-only pair stays provisional; the opposed pair retains both records. An old annotation is retained as stale, an unmapped identifier is quarantined, and an uncovered pair stays unknown. None of those outcomes establishes biological absence. The toy labels and records are invented; this is not an enrichment or interaction prediction tool.
