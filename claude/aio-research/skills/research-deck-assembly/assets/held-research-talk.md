# Check an evidence-linked research talk

Use this check for a bounded local exercise: turn a short fictional paper into an editable three-slide outline (orientation, result, takeaway), a standalone HTML deck, and separate private speaker notes. The result uses a shorter statement than the source passage while retaining its scope. A note can drift even when the slide and figure are unchanged.

## Replay the example

From the repository root:

```sh
node --test test/research-deck-assembly/held-research-talk.test.mjs
```

The test builds and verifies the kit in a fresh temporary directory with the existing deck command. It pins the paper's exact result passage and PNG before building. Both the shortened claim and the embedded PNG locate to `s-result` in the generated HTML. The private notes are keyed to the same slide order, with 12, 25, and 8 planned seconds against a 45-second budget. A second build changes only the result note to overstate the finding. The HTML bytes and figure lineage stay unchanged; the checker reports `note-drift` for `result` / `s-result`. Keep the original note pin when running this check; replacing it with the new draft's digest would hide the change.

## Check the same artifacts in a local script

First run `deck.mjs verify WORKSPACE OUTLINE NOTES OUTPUT-DIRECTORY` with local basenames for the last three arguments. Then import `checkHeldResearchTalk` from `scripts/check-held-research-talk.mjs` under the skill and pass an object of byte buffers from that same kit:

- `paper`: JSON with `revision`, one `results` row with `passage`, and one `figures` row with `id`, `caption`, and `sha256`. `figure` is the exact original PNG bytes.
- `handoff`: JSON with `schemaVersion: 1`, `kind: "synthetic-research-talk-handoff"`, `paperRevision`, and `paperSha256`. Its `claim` records `locator: "/results/0/passage"`, the exact `quote`, and `sha256` of the JSON array `[claimId, useRevision, "measured", shortenedStatement]` serialized with `JSON.stringify`. Its `figure` records `locator: "/figures/0"` and the source PNG's `sha256`. `budgetSeconds` and `notes` declare the planned timing; give each note row its `slideId`, exact UTF-8 text digest as `sha256`, and `speechSeconds`, in slide order. Keep this handoff separate from the draft and reuse its exact bytes when checking for drift.
- `outline` and `notes`: exact editable input bytes. `html`, `privateNotes`, and `receipt`: exact `public/deck.html`, `private/speaker-notes.json`, and `private/build-receipt.json` bytes.

Serialize the paper and handoff with `JSON.stringify(value, null, 2)` followed by a newline in UTF-8. Keep notes, the receipt, and the handoff local. The checker throws on structural or lineage mismatches and returns findings for changed note text or a planned time over budget. A changed note needs review even when the public HTML still passes byte replay.

The example uses synthetic support and rights declarations only. The checker matches exact bytes and IDs; it does not establish that a shortening is scientifically accurate, validate reviewer identity, grant rights, measure delivery time, or inspect a browser, PDF, or native slide render.
