# Evidence-linked talk decisions

Four local rehearsal examples using **fictional records only**. These are editable talk plans, not generated presentation files or scientific reviews. A locator such as `readout-v1#/reading` names a record revision and the exact passage in that record. Resolve it against that case's exact record revision; a matching field name in a different record is not a substitute. Record the packet digest and freeze it before making rehearsal changes. A changed record, result, qualifier or note needs a new check, not a refreshed pin used to bypass the old one.

Read `main` in order. Each slide has an assertion title and the locator(s) for the on-slide text. Read its private cue in `notes` by `slideId`, not by position. Each cue lists the passage(s) to use aloud. Backups answer one question each; don't budget them in the main run. A cut-list entry names an item to remove and why; never use it to remove a qualifier that changes the claim. Timings here are planned speech, not measured delivery.

## Measurement decision for a mixed project team

Teach the unit before giving the reading. The group needs to choose whether to repeat or proceed, not to learn instrument terminology. Put the threshold alongside the reading so the audience can question the recommendation. On the final slide, show the question, both options and the recommendation together.

```json
{
  "id": "measurement",
  "audience": "Mixed project team; no instrument background assumed",
  "records": {
    "readout-v1": { "unit": "Offset is the gap from the target mark, in millimetres.", "reading": "The first reading was 4 mm from the target mark." },
    "repeat-rule-v2": { "threshold": "Repeat a first reading above 3 mm before using it.", "options": "Repeat once now, or proceed with the first reading." }
  },
  "main": [
    { "id": "unit", "title": "A gap tells us how far we missed", "show": ["readout-v1#/unit"] },
    { "id": "reading", "title": "The first reading triggers a repeat", "show": ["readout-v1#/reading", "repeat-rule-v2#/threshold"] },
    { "id": "choice", "title": "Should we repeat before proceeding?", "show": ["repeat-rule-v2#/options"], "recommendation": "Repeat once now: 4 mm exceeds the 3 mm repeat threshold." }
  ],
  "notes": [
    { "slideId": "unit", "cue": "Point to the target mark before naming the unit.", "refs": ["readout-v1#/unit"] },
    { "slideId": "reading", "cue": "Compare the reading and threshold in the same unit.", "refs": ["readout-v1#/reading", "repeat-rule-v2#/threshold"] },
    { "slideId": "choice", "cue": "Read both options, recommend the repeat, then pause for a decision.", "refs": ["repeat-rule-v2#/options", "readout-v1#/reading", "repeat-rule-v2#/threshold"] }
  ]
}
```

## Six-minute paper talk for methods peers

The two checks test different analysis choices. Keep both in the main sequence, with detail available if asked. The fixture stipulates differences, not precision or statistical significance.

```json
{
  "id": "paper",
  "audience": "Methods peers who know paired task comparisons",
  "budget": 360,
  "records": {
    "task-summary-v1": { "setup": "Compare card sorting with and without a divider.", "primary": "The divider run took 8 seconds less on average.", "boundary": "These were bench tasks, not field trials." },
    "task-checks-v1": { "first": "After excluding practice rounds, the difference was 6 seconds less.", "second": "Using medians instead of means, the difference was 5 seconds less." }
  },
  "main": [
    { "id": "setup", "title": "A divider may help with sorting", "show": ["task-summary-v1#/setup"], "seconds": 50 },
    { "id": "primary", "title": "Sorting took less time with the divider", "show": ["task-summary-v1#/primary"], "seconds": 130 },
    { "id": "practice", "title": "The direction held without practice rounds", "show": ["task-checks-v1#/first"], "seconds": 65 },
    { "id": "median", "title": "The direction held with medians", "show": ["task-checks-v1#/second"], "seconds": 65 },
    { "id": "boundary", "title": "The comparison stops at the bench", "show": ["task-summary-v1#/boundary"], "seconds": 50 }
  ],
  "notes": [
    { "slideId": "setup", "cue": "Define the comparison before discussing time.", "refs": ["task-summary-v1#/setup"] },
    { "slideId": "primary", "cue": "Say the magnitude and direction once.", "refs": ["task-summary-v1#/primary"] },
    { "slideId": "practice", "cue": "Name the exclusion before giving the estimate.", "refs": ["task-checks-v1#/first"] },
    { "slideId": "median", "cue": "Distinguish a change of summary from a change of sample.", "refs": ["task-checks-v1#/second"] },
    { "slideId": "boundary", "cue": "Close on scope, not a field recommendation.", "refs": ["task-summary-v1#/boundary"] }
  ],
  "backup": [
    { "id": "practice-q", "title": "Practice-round exclusion", "question": "What happens without practice rounds?", "refs": ["task-checks-v1#/first"] },
    { "id": "median-q", "title": "Mean versus median", "question": "Does the choice of summary change the direction?", "refs": ["task-summary-v1#/primary", "task-checks-v1#/second"] }
  ],
  "cuts": [
    { "slideId": "setup", "remove": "Second verbal walkthrough of the sorting task", "reason": "The setup slide already states the comparison." },
    { "slideId": "median", "remove": "Verbal refresher on computing a median", "reason": "Methods peers know the term; keep the result and the scope boundary." }
  ]
}
```

## Milestone decision for a resource owner

Put the plan and the deviation in separate statements. Ask for approval, not for an acknowledgement of status. The proposed move is not an approval or a prediction that the move will fix the gap.

```json
{
  "id": "resources",
  "audience": "Project lead who owns analyst allocation",
  "records": {
    "plan-v3": { "milestone": "Validate 20 labels by day 5." },
    "run-log-v4": { "observed": "At day 5, 14 labels passed validation.", "deviation": "Six labels remain in the manual-check queue." },
    "allocation-v1": { "request": "Move two analyst hours from template cleanup to the manual checks tomorrow.", "tradeoff": "Template cleanup would move to the following day.", "review": "At tomorrow's check-in, report how many of the six cleared validation." }
  },
  "main": [
    { "id": "plan", "title": "Validation was due on day five", "show": ["plan-v3#/milestone"] },
    { "id": "deviation", "title": "Validation is behind the plan", "show": ["run-log-v4#/observed", "run-log-v4#/deviation"] },
    { "id": "allocate", "title": "Can the project lead approve the two-hour move today?", "show": ["allocation-v1#/request", "allocation-v1#/tradeoff", "allocation-v1#/review"] }
  ],
  "notes": [
    { "slideId": "plan", "cue": "State the planned count and day before giving status.", "refs": ["plan-v3#/milestone"] },
    { "slideId": "deviation", "cue": "Reconcile the passed and queued counts against the plan.", "refs": ["plan-v3#/milestone", "run-log-v4#/observed", "run-log-v4#/deviation"] },
    { "slideId": "allocate", "cue": "Ask for approve or defer today; restate the consequence and follow-up.", "refs": ["allocation-v1#/request", "allocation-v1#/tradeoff", "allocation-v1#/review"] }
  ]
}
```

## Seven-minute conference talk for a broad research audience

Keep the qualifier both on slide and in speech. The draft budgets 7:20, so flag the overrun before rehearsal and trim 20 seconds from setup. Never move the limitation to backup to make the slot.

```json
{
  "id": "conference",
  "audience": "Conference attendees from other methods areas",
  "budget": 420,
  "records": {
    "guide-abstract-v2": { "setup": "We compared finds with and without a printed guide.", "result": "With the guide, participants found two more cards on average.", "qualifier": "The small pilot leaves the size of the improvement uncertain." },
    "guide-methods-v1": { "sampling": "The pilot used volunteers from one lab; no second site was tested." }
  },
  "main": [
    { "id": "setup", "title": "Can a printed guide help people find cards?", "show": ["guide-abstract-v2#/setup"], "seconds": 110 },
    { "id": "result", "title": "The guide helped in this pilot", "show": ["guide-abstract-v2#/result", "guide-abstract-v2#/qualifier"], "seconds": 245 },
    { "id": "close", "title": "The size of the gain is still uncertain", "show": ["guide-abstract-v2#/qualifier"], "seconds": 85 }
  ],
  "notes": [
    { "slideId": "setup", "cue": "Explain the comparison without task-specific jargon.", "refs": ["guide-abstract-v2#/setup"] },
    { "slideId": "result", "cue": "Read the result and the uncertainty together.", "refs": ["guide-abstract-v2#/result", "guide-abstract-v2#/qualifier"] },
    { "slideId": "close", "cue": "Leave the audience with the limitation, not a promise of replication.", "refs": ["guide-abstract-v2#/qualifier"] }
  ],
  "backup": [
    { "id": "sampling-q", "title": "Where the pilot ran", "question": "Was the guide tried at another site?", "refs": ["guide-methods-v1#/sampling"] }
  ],
  "cuts": [
    { "slideId": "setup", "remove": "Repeated setup example", "seconds": 20, "reason": "Keep the comparison and all uncertainty wording." }
  ]
}
```

## Separate visual gate

Follow the bundled [offline visual-check procedure](../SKILL.md#check-declared-visual-findings-optional). Review the clipped legend on the actual render, then replay the pinned conflict declaration for the same slide and bytes. The supplied OCR strings are synthetic declarations, not newly measured or independently verified OCR. Check a notes-free export independently of the held draft: the seeded private note should be present in the private file and absent from both the public bytes and the rendered deck. Do not clear the held draft just because notes are absent. Use only original synthetic pages in an offline, disposable browser profile; if no trusted local renderer is selected, record the render as not tested.
