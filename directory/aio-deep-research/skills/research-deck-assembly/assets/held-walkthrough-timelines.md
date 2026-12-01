# Held walkthrough timelines

Use this offline fixture check to revise a walkthrough time budget and decide whether a storyboard handoff should stay blocked. It does not rehearse narration, play or probe clips, compose media, or approve an export.

From the repository root, run `node --test test/research-deck-assembly/held-walkthrough-timelines.test.mjs` to replay the example. All timings are in whole seconds. The two-scene draft budgets 90 seconds; the seeded timeout record declares 110 seconds (20 over). The draft revision allocates 0–25 seconds to setup and 25–90 seconds to the result. The result keeps the exact caveat and its source revision, locator, and digest. These new timecodes are planned, not measured.

## Inputs and results

- Pass records as `{ bytes, sha256 }`: a `Buffer` of compact `JSON.stringify` UTF-8 bytes (up to 16 KiB) and its lowercase SHA-256 digest. Use caller-supplied pins for the intended fixture records. A digest checks byte identity, not the truth or authority of a record.
- Use a `synthetic-storyboard` record with `budget`, one to sixteen ordered `scenes` (`id`, `body`, `seconds`, `clipSha256`), and `requiredCaveat` (`sceneId`, `revision`, `locator`, `sha256`). Set the locator to `/limitation` and put the caveat text on the named scene as `caveat`.
- Each `synthetic-timing-record` includes `storyboardSha256`, `elapsed`, `timedOut`, `exitStatus`, and ordered `scenes` (`id`, `seconds`). Scene durations must sum to the declared elapsed time; the draft durations must sum to the budget.
- Call `reviseTimedStoryboard({ planPin, caveatPin, timeoutPin, revisionPin })` with a caveat record containing `revision` and `limitation`, and a revision containing `draftSha256`, `timeoutSha256` and the ordered revised `scenes` (`id`, `body`, `seconds`, plus `caveat` on the required scene). The check rejects a stale pin, a missing or changed caveat, or a revised plan over budget. Its result separates declared run scene timings from revised plan timings.
- Call `replayStoryboardHandoff({ planPin, baselinePin, replayPin, clipBytes })` with a `Map` from scene ID to inert placeholder `Buffer` (1 byte to 16 KiB per present clip). A changed exit status or timeout flag, missing clip, or clip digest mismatch returns `blocked` with reasons, ordered timecodes for both runs, and their pins. Invalid input records throw. `fixture-checks-clear` means the fixture checks passed; playback is still `not-tested` and media quality and export status are not assessed.
