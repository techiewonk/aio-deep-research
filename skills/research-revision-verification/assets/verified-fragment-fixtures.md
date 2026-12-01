# Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay revision verification on local fixtures](editorial-retests-and-protocol-closure.md)
- [Verify revision evidence on local fixtures](local-revision-evidence.md)
- [Local revision review fixtures](dependency-and-recipient-retests.md)
- [Replay revision checks on a fictional kite inventory](docx-review-records.md)
- [Local delivery, finding anchors, and patch scope](delivery-and-manuscript-review.md)
- [Local revision review replays](tutorial-and-reading-view-retests.md)
- [Frozen change campaign coverage](frozen-change-campaign-coverage.md): reconcile missing and duplicate rows without treating coverage as completion.
- [Deck revision content and layout audit](deck-revision-content-and-layout-audit.md): compare projections and keep layout declarations separate from observations.
  - Both guides use the same [combined checkout fixture](frozen-campaign-and-deck-revision.md).
- [Revision verification on fictional kite records](repair-patch-and-capture-replay.md)

## Independent byte-bound closure

For a separately supplied independent review worklist, run the existing [revision review checker](../scripts/check-revision-review.mjs) from the checkout root:

```sh
node skills/research-revision-verification/scripts/check-revision-review.mjs REVISED-ARTIFACT WORKLIST
```

This check binds the declared review records to the exact revised bytes. It does not authenticate reviewers, inspect cited evidence, or substitute for observing the deck at the intended view.
