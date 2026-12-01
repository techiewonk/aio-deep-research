# Two-audience result handoff

This first-party synthetic example is a local manuscript-drafting exercise, not a report of a real study. Pin the held result and the two original drafts separately. Allow wording and emphasis to change by audience, but carry the comparison, value, and qualification together. A draft can match the held result and still be on hold.

Keep the proposed parent-facing angle in the decision record, not in either draft. Ask the toy editorial reviewer for a decision on the angle; keep the parent draft out of release while that decision is pending. The toy audience labels are not people, addresses, or delivery targets. No requests or drafts were sent. Neither rendering nor passing a check approves an angle or authorizes release.

## Held source and decision

```json
{
  "id": "toy-token-delay:r1",
  "origin": "first-party-synthetic",
  "status": "held",
  "delaysSeconds": {
    "fixed": [11, 13, 12],
    "batched": [10, 11, 9]
  },
  "qualification": "This describes three toy runs only; it is uncertain whether the difference would recur.",
  "angle": {
    "audience": "toy-parent-group",
    "proposal": "Lead with what batching would mean for school pickup.",
    "decision": "pending",
    "requestedReviewer": "toy-editorial-reviewer",
    "reason": "The toy result does not establish any effect on school pickup."
  },
  "release": "withheld",
  "delivery": "not-sent"
}
```

## Original: researchers

```markdown
## Researcher draft (toy researcher group)

Mean delay was 2 s lower with batching than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Check the paired inputs before considering a larger evaluation.
```

## Original: parents

```markdown
## Parent draft (toy parent group)

With batching, the wait was 2 seconds shorter on average than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Treat the comparison as an example, not a reason to change a schedule.
```

## Consolidated review copy

```markdown
# Held local review copy

Result reference: toy-token-delay:r1.

## Researcher draft (toy researcher group)

Mean delay was 2 s lower with batching than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Check the paired inputs before considering a larger evaluation.

## Parent draft (toy parent group)

With batching, the wait was 2 seconds shorter on average than with the fixed schedule.

This describes three toy runs only; it is uncertain whether the difference would recur.

Treat the comparison as an example, not a reason to change a schedule.

## Decision and delivery

Decision requested from toy editorial reviewer: parent-facing angle pending. Parent draft withheld. No delivery attempted.
```

Check each original on its own. In the consolidated copy, check both complete draft sections, in order, and the pending decision separately. Do not count the repeated result as new evidence or take the presence of a decision note as approval. Return a changed result, missing qualification, causal headline, unapproved quote, or included pending angle for review; do not rewrite the held source.
