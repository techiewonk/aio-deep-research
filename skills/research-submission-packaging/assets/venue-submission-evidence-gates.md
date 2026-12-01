# Rehearse venue submission evidence gates

Use this offline exercise to decide whether a *specific* blinded package is ready for owner review. The venue, candidate, bibliography key map, and portal record are fictional. The portal record is a local JSON file, not a screenshot, a live field read, or a submission receipt.

1. **Freeze the inputs.** Record the venue edition and its required checks before review. Retain independent SHA-256 pins for the exact profile, manuscript, supplement, bibliography receipt, and mock portal record. In the exercise the profile is *Fictional Lantern Index*, edition `2031.1`. Treat any change to the pinned bytes as a new review input, even if only whitespace changed. Do not replace a pin to clear a mismatch. Keep the original and revised inputs distinct.
2. **Check the current bytes independently.** A clean byline does not clear a supplement. Compare the supplement's archive host with the identifying host in the profile, without visiting it. Extract citation occurrences from the current manuscript, retain their source-line mapping, and run the existing citation-key preflight against the pinned key-map receipt. Compare the manuscript title with the local mock portal title as a separate check; record both field locations and values on conflict. A failure in one check does not excuse skipping the others.
3. **Record failures separately from checks not run.** Bind each observed receipt to the candidate manifest and venue-profile digests and retain its evidence. The existing submission-receipts checker reports the absent PDF review as `missing`; the handoff reports it as **required, not checked**, not a failed inspection. Both observed failures and missing required evidence block readiness. Keep the check locations and the reason for any unrun check in the handoff.

| Check | Result on the planted candidate | Locators |
| --- | --- | --- |
| Blinding | Failed: the archive host identifies the fictional Copper Quill Group despite the anonymous byline. | `supplement.txt:2`, `venue.json#/identifyingArchive` |
| Citation keys | Failed: used key `FieldNotes` does not match retained key `FieldNote`. | `manuscript.txt:3`, `bibliography-receipt.json#/keyMap` |
| Portal title | Failed: local record says “Sorting Glass Lanterns”; manuscript says “Sorting Paper Lanterns.” | `mock-portal.json#/title`, `manuscript.txt:1` |
| Rendered PDF review | Required, not checked: no PDF was rendered or examined. | `venue.json#/required/3` (zero-based JSON array index) |

**Decision: not ready.** The separately pinned revision clears the three observed failures but still lacks the required rendered review. For a real handoff, perform the missing review against the exact corrected package and obtain the owner's decision separately. Neither an exercise pass nor a current receipt authorizes portal access or submission.

From the source checkout, run:

```text
node --test test/research-submission-packaging/venue-submission-evidence-gates.test.mjs
```

The replay uses only Node, the existing local checkers, and bounded text fixtures. Its host and citation extraction recognize only the fixture syntax. It does not check general anonymization, verify bibliographic metadata or claim support, inspect PDFs, validate real venue rules or portal state, or contact or submit to anything.
