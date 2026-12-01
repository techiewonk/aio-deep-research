# Workshop task evidence

## Frozen click geometry and timing

`summarizeFrozenTask` checks the plan and log against the same SHA-256 pin (UTF-8 compact JSON in the recorded key order). Keep the neutral wording, revision, target rectangle and timing rules fixed before reading trial events. Left and top edges count as hits; right and bottom edges do not. A first click at or above the hesitation threshold, but before the deadline, counts as hesitation whether it hits or misses. A full window with no click is a separate outcome, not a hesitation value. Report the underlying trials alongside totals. Keep expert review separate: the static heading causes a detour in the fixture, while indistinguishable keyboard focus blocks the modeled route. Retain the reset and action steps, expected and recorded states, and task consequences. These are not observations of a person, browser or native interface; all such outcomes remain open.

In `intake-v1`, freeze “You would like to join a workshop. Show where you would start.” and the rectangle `[20, 80) × [10, 50)` with hesitation at 3,000 ms and a full 8,000 ms window. The toy task pin is `c0f74442d5fa203c3ec826c6bfe88f60365a7189a81feb96f18d50fdf9ffa29f` (no trailing newline). The click at (20, 10) at 900 ms hits; (80, 40) at 3,000 ms misses with hesitation; the full-window null click is neither. Reject a changed threshold against the original pin or a truncated observation window for a non-click.

## Attempt denominators and expert walkthrough

Count outcomes per attempt, not per click. Completion requires the eligibility step, not just opening the form. Report unaided, assisted, and abandoned, and separately hit, miss, and non-click, each over all frozen-task attempts. A favorable satisfaction score does not cancel the source-linked completion failure or its retest. The model flags indistinct labels, loss of location and focus on Back, and a blocked completion path; hidden help is a minor expert-model finding, not participant evidence.

The frozen `confirm-enrollment` task has one unaided, one assisted and one abandoned attempt (each 1/3). First click separately has one hit, one miss and one non-click (each 1/3). Pin the follow-up to `attempts/A3` and `walkthrough/step-2/back-and-submit`: confirm eligibility unaided and return with location and focus restored. The separate `walkthrough/step-1/help` finding stays minor.
