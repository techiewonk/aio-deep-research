# Walkthrough timing handoff

From the repository root, replay the grouped fixture:

```sh
node --test test/research-deck-assembly/owner-fit-walkthrough-timer.test.mjs
```

This is an offline check of the [held storyboard handoff](held-walkthrough-timelines.md). A pinned synthetic timeout record declares 110 seconds against a 90-second budget, an overrun of 20 seconds. The revised plan ends at 90 seconds and keeps the exact source-linked caveat on the result scene. The handoff still blocks: a separate replay record declares a different exit status, and the result clip is missing. The draft and timeout pins join both checks, while the baseline, replay, and revised plan each retain their own timecodes in storyboard order.

A passing test verifies these record checks, not a real timeout or media capture. No process is timed, no clip is played, and the revised timecodes are not measured. An observed 110-second timeout and a handoff tied to captured run artifacts remain unverified. Use the rehearsal workflow for actual delivery timing; a plan that fits the budget does not clear a blocked handoff.
