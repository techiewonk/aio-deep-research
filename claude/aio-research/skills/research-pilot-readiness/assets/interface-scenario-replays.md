# Interface scenario replays

Track which build and which observation method a result actually covers. The examples are synthetic and leave live browser, participant and assistive technology outcomes open.

## Modeled build and scope cells

The version 1 handoff pins the model by SHA-256 of `JSON.stringify(fixture)` and gives distinct build IDs for baseline and revision. Record fidelity and omitted safeguards explicitly: this disposable prototype models a form and does not persist consent. A scope cell names the task, build, theme, viewport width, zoom, locale, and input. List modeled and untested cells separately; no missing cell is a pass. A modeled finding carries its scope and evidence. In this fixture, a dark 320px keyboard cell has indistinguishable selected/unselected radio marks, a scrim hiding focus, a submit control past the viewport at 200% zoom, and a reordered focus sequence. The narrow touch cell also clips submit. At 960px the keyboard and touch cells do not clip submit in the model.

The summary-navigation task takes the wrong path in the baseline keyboard and keyboard-plus-screen-reader scenarios. The revised keyboard row reaches the expected target in the model; the revised keyboard-plus-screen-reader cell is untested. Keep the issue open until the exact task passes on the pinned revised build under actual keyboard and screen-reader conditions for the affected combinations. Record browser and assistive technology versions, input, theme, width, zoom, locale, and what happened. This replay supplies none of those live observations.

The ordered version 1 model for `toy-workshop-form-r1` and `toy-workshop-form-r2` has SHA-256 `a7537992a80b2d5c116b74a0bc8af04388194d9dfc219a96cddc1aa0de0c55f6`. Use exact compact UTF-8 `JSON.stringify` bytes without a trailing newline. At 320 px and 200% zoom, the baseline keyboard and touch submit edge is 360 px; at 960 px the modeled edge is 910 px for both. The reviewed locale rows do not fill the untested screen-reader cell.

The [held scanner comparison](interface-observation-revision-delta.md) is a separate evidence type. The retained [individual refresh, locale, motion and tab-trace replays](pilot-change-and-interface-replays.md#f-f9f0ab0a2c9d28c7-interface-scenario-replays) exercise different seeded traces; they are not live focus or scanner evidence.

## Participant instrument coverage

Record fictional consent references and accommodations, and keep keyboard and screen-reader task cells separate by build. Reuse the owner's `rankChanges` to prioritize a recurring blocked submission over wording feedback. Retest only the changed task; the issue stays open in the fixture until the exact task passes in the affected modes on the revised build. Untested cells stay untested.

**Still open:** Real consent, participant observations, browser or assistive-technology behavior, and accessibility sign-off. A passing synthetic retest does not close an observed issue.

## Planned device, browser and AT retests

The shared fixture's scanner rows are authored input to replay the delta checker, not captures from a browser or evidence that a status announcement was missed. For a real retest, hold the prior finding, the corrected build and exact task, and record what happened on that build separately for each method and condition. Link the evidence (e.g., captured focus trace, accessibility tree, or a human observation note) before changing the disposition. Do not carry a browser-only result onto a browser/AT combination.

| Task | Seeded condition to investigate | Evidence still needed |
| --- | --- | --- |
| Select a session | Adjacent narrow targets, with 24 × 24 CSS px targets and a 2 px gap in the spec | Measure rendered dimensions; record wrong-target activations and attempt count separately. Mark device rows without trials not tested. |
| Save a list item | Swipe-only control in a scrollable list | Record the missing visible equivalent, cancellation before/after state, and any scroll conflict on the exact device. |
| Skip to main and dismiss a dialog | Skip link precedes main; toy broken dialog specifies return to sidebar instead of opener | Capture actual tab order and restoration target; retain the failure beside a corrected-build manual retest and any separate browser automation. |
| Proceed and enter a group label | Continue names itself Back; the input uses an unexpanded `{group_label}` token | Hold rendered text and the accessible name evidence together; do not infer conformance. |
| Read the consent notice | Long localized text at widths 320 and 760 CSS px, both at 200% zoom; fictional maximum 72 characters per sampled line, with no clipping permitted | Retain measured line samples and clipping evidence at each condition; report each threshold breach. |
| Recover from an error | Error dialog has no reachable dismiss control in the seed; feedback text changes without a configured live region | Tie keyboard and announcement evidence to submission recovery; leave unavailable AT tests untested. |

The fixture names two planned browser/AT combinations and two device classes. It has no manual retest, browser automation result, observed wrong-target count or AT evidence. All such slots remain `not-tested`; the automated **record replay** is a separate evidence type.

Use the planned conditions under `interface` in the [grouped held packet](interface-adoption-cohort-instrument-packet.md#interface-handoff). `manualRetest` and `browserAutomation` are null; `deviceResults` and `atResults` are empty. The scanner replay supplies none of these outcomes.
