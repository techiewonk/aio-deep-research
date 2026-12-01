# research-conceptual-illustrations references

Worked examples and method guides for the research-conceptual-illustrations skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="concept-export-and-storyboard-checks"></a>

## Concept export and storyboard checks

Keep the approved reference and evidence pins separate from the working draft. These checks use small fictional records. All pins are `{ bytes, sha256 }`: the compact JSON UTF-8 `Buffer` (at most 16 KiB) and its expected lowercase SHA-256. A matching digest establishes byte identity, not authority.

### Inspect a conceptual export

Call `checkConceptFidelity({ referencePin, exportPin })`. The approved `fixture-concept-reference` record has a `revision`, `components` (`id`, `label`), and `edges` (`from`, `to`, `directed`). The `fixture-concept-export` record is the toy scene graph itself, not a sidecar describing an image. It carries `referenceSha256`, the same component and edge fields, and `disclosure: "Conceptual illustration — not empirical imagery"`. A directed edge preserves endpoint order; an undirected one does not. Compare exact component IDs and labels and exact edge direction. Even with correct disclosure, a changed label, extra component, or new arrow rejects the draft. Retain its `disposition`, issues, and both digests before comparing a revised export. Unknown fields and malformed graph records are input errors, not fidelity receipts.

### Plan and revise a timed storyboard

Call `checkConceptStoryboard({ planPin, sourcePins, clearancePin })`. The `fixture-concept-storyboard` has a `duration` of 45 or 90 seconds, `primarySha256`, and three ordered scenes. Each scene has an `id`, integer `from`/`to`, `narration: { text, excerpt, sourceSha256 }`, `caption: { text, from, to }`, and `visual: { locator, assetSha256 }`. The source records supply `excerpts` keyed by excerpt ID. The figure-planning storyboard checker already verifies the exact evidence wording and caption bounds; this handoff adds full, contiguous scene and caption coverage over `[0, duration)`, caption/narration agreement, and a check against a separate `fixture-scene-clearance` record. Its `assets` entries name a `sha256`, `locator` such as `panels:2`, and `status` of `cleared` or `held`. Missing, held, or mismatched entries block the handoff. The clearance list represents only the fictional fixture's expectations.

For a single unsupported cue, keep the original pin and set `revisesSha256` on the revised plan. Call `retainCueCorrection({ draftPin, revisedPin, sourcePins, clearancePin, sceneId })`. A successful receipt preserves the original finding and cue (including the planned time), revised narration and captions, both plan digests, and the revised check. It does not treat a moved cue or changed visual as a text correction.

From the checkout root:

```sh
node --test test/research-conceptual-illustrations/scripts/check-concept-export-and-storyboard.test.mjs
```

This does not render or inspect SVG or opaque images, verify media rights, judge semantic entailment, measure run time, play a cut, or record human approval. Use the skill's three-panel renderer separately when a static SVG is needed.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Concept export and storyboard checks](#concept-export-and-storyboard-checks)
