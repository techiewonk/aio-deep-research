# Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Claim-linked appraisal worklist](claim-linked-appraisal-worklist.md)
- [Appraisal handoffs: profiles, coverage and decisions](appraisal-profiles-coverage-and-judgment-handoffs.md)
- [Located appraisal and note previews](located-appraisal-and-note-previews.md)
- Shared appraisal and paper-note replay: [Maturity and dated registry](claim-linked-appraisal-worklist.md#check-denominator-applicability-and-maturity-before-synthesis); [Selected follow-up scoring](located-appraisal-and-note-previews.md#reconcile-judgments-and-study-flow); [Prognosis and prediction](located-appraisal-and-note-previews.md#appraise-scope-before-recommending-reliance); [Priority and versioned note previews](located-appraisal-and-note-previews.md#profile-a-paper-then-preview-changes-to-its-note); [English teaching brief](appraisal-profiles-coverage-and-judgment-handoffs.md#paper-profile-and-teaching-brief). Replay them from the checkout root with `node --test test/research-study-appraisal/located-appraisal-and-note-previews.test.mjs`; it exercises only local, in-memory office records.
