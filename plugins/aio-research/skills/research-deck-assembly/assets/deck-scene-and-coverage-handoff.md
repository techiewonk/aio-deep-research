# Hand off a timed storyboard and deck coverage

Keep the reviewed source packet, the storyboard, the exact viewing copy, and the private notes separate. Freeze their SHA-256 pins before review. Identify findings by stable scene or slide ID (or by the exact metadata field), and include the digest of the artifact inspected. A build receipt confirms bytes, not the checks that require a person. Do not carry an old finding forward after the bytes change without checking the new copy.

## Four independent original checks

1. **Storyboard.** Give each scene an inclusive start and exclusive end time, planned narration, and the on-screen figure or label. Give the spoken and displayed assertions their own source references: revision, exact locator, and digest. Resolve both references and compare the assertions, not just their citations. In the 90-second fixture, `setup` (0:00–0:20) shows and says six samples; `method` (0:20–0:55) shows two rounds but says four; `result` (0:55–1:30) shows and says three pairs. Hold `method` and retain the two-round source. This is a storyboard check, not a recorded rehearsal or a media export.
2. **Figure tasks.** List each figure's current source pin, prep owner, prerequisite, and independent review owner. In the example, at most two local preparers can work independently, and one reviewer checks each panel after its preparation. The `setup` panel has a recorded check for the exact copy; the `result` copy still shows the previous panel and its reviewer is currently unavailable. A solo preparer may inventory the copy and mark holds, but cannot substitute for independent review. Record `result` as **unverified**, for both the stale figure source and the unavailable reviewer. The plan does not assign workers or execute dependencies.
3. **Coverage.** Inventory hidden slides as well as visible slides and check notes by slide ID. Record `backup` as hidden, `core` as having an empty note, and `core/demo` playback as **not tested**. The fixture has inert media markup and no playable payload; it is inspected as bytes, never opened in a player or browser. A successful export is not playback evidence.
4. **Caption, notes, and metadata.** Compare both the figure caption and the companion notes to the exact source passage. In the `result` fixture the caption stays within one bench run, but the note says the marker always appears. Record that scope error against the pinned notes and its slide in the pinned deck copy. Separately record the synthetic author field in that copy's HTML head. Inspect metadata even when the author is not displayed on a slide. Finding one author field is not an anonymity certification, and checking notes is not a metadata audit.

The checkout tests use only fixed synthetic storyboard, source, and HTML shapes. Their checks do not parse arbitrary decks, interpret unrestricted prose, inspect native containers, or authorize release.

## Independent consolidated check

Use the [declared visual review fixture](visual-evidence/seed-review.json) on its [exact seed HTML](visual-evidence/seed.html). The seed holds `result` for a clipped legend and a numeric conflict (`42` recorded as OCR versus `24` recorded as reviewed). This replays declared evidence; it does not run OCR. The [corrected fixture](visual-evidence/corrected.html) has different bytes and needs its own declaration. Separately check the held clipped draft and the notes-free derivative from the [notes revision replay](deck-notes-revision-proof.md): the planted private note must be present in the private notes and absent from the public export bytes and rendered slide text. A note-free projection of the bundled fixture is not proof that arbitrary decks were stripped or anonymized.

Run from a checkout root:

```sh
node --test test/research-deck-assembly/deck-scene-and-coverage-handoff.test.mjs test/research-deck-assembly/deck-visual-evidence.test.mjs test/research-deck-assembly/deck-notes-revision-proof.test.mjs
```

The existing optional render test requires an explicit `DECK_NOTES_PROOF_CHROMIUM` opt-in to a trusted, preinstalled local executable. It uses an offline disposable profile and renders only the existing synthetic visual-review fixtures. Without opt-in, record the actual render as skipped; the declared checks and byte-level notes check still run. This option does not exercise the media element in the original coverage case.
