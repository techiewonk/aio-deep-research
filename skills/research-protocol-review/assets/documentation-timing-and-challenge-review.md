# Protocol desk-review packet

Use this packet alongside the protocol review when the inputs are held, versioned records. It covers a fictional document inventory, classroom exercise, timestamp register, administrative procedures, and synthetic reviewer briefs. It does not establish compliance, verify access or independence, approve an SOP, or authorize execution.

From the checkout root, replay the shared fixture:

```sh
node --test test/research-protocol-review/scripts/check-desk-review.test.mjs
```

The fixture imports `skills/research-protocol-review/scripts/check-desk-review.mjs`. The functions accept in-memory records; they do not fetch files, perform proposed tests, or contact reviewers. The owner's existing pilot handoff still governs exact-candidate closure. The check uses owner-local helpers that mirror the peer-review line/digest locator and decision-memory review staging. The fixture still uses the peer-review locator as an independent reference. The data-preparation event-window checker chooses surrounding trading sessions for a single timestamp; it does not resolve multiple captures of a composite event. The existing revision-verification dissent replay checks an unresolved repair sequence, not the evidence for a proposed retraction.

## Documentation and comprehension

- `documentationCrosswalk`: Pin the supplied requirements revision. For each clause, record its locator, applicability, and either expected record revisions or the rationale for exclusion. In the fixture, the held manual revision is stale, a register is missing, one exclusion lacks a rationale, and another remains unresolved. Keep the justified digital-only exclusion and the current inventory. Remediate missing or obsolete records and unresolved applicability first, then follow up on missing exclusion rationales. Return a local review list, not a certification or regulatory disposition.
- `comprehensionCheck`: Give it named exclusion rules and question IDs referencing those rules. For this narrow question type the pinned source must literally say `Exclude records where <label> is <value>.`; the answer and rationale come from that line. It renders its own prompts and rejects an undeclared rule, an arbitrary prompt, or stale evidence. Distribute only `learner` before the exercise; keep `key` separate for review afterward. No delivery or learner outcome is observed.

## Timing and procedure revisions

- `endpointPreflight`: Pin an inclusive UTC window and the expected source registers for each component. Check every supplied capture against the window. The toy composite checks whether at least one component is in the window when all captures are complete and agree within each component. Conflicting or missing captures route to adjudication and leave the composite value unset, even if another component agrees. No clinical classification or adjudication is performed.
- `procedureRevision`: Preserve the notes in source order with step IDs, locators and control IDs. When revising, retain the predecessor, owner, proposed effective date and change rationale. Changed text, position or control adds a deviation and reopens the affected control on the new revision. Keep a missing reviewer role visible; a decision for the prior revision does not count for the current one. Even a matching decision record is not verified approval, and the checker never activates a procedure.

## Challenge ledger

Record the original judgments and each round before making the recommendation. `challengeLedger` retains the synthetic roles' judgments and dissent alongside the supplied recommendation. Staging labels describe only declared timing and isolation. A request to retract a finding without new evidence leaves it open. A request with a new, exact source location and supplied rationale records a proposed change; locating a passage does not prove the rebuttal's substance. The fixture schedules the least-cost predeclared test tied to the blocking assumption and records what result would change the verdict. It does not perform that test or establish access. The decision owner still has to review the recommendation and evidence; no role output counts as human sign-off.
