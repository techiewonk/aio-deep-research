# Pilot falsifier and stop plan

This example uses invented appointment scenarios, comparator revisions and artifact IDs. It screens a prospective plan for handoff; it does not run a pilot, grant permission, or verify that a planned artifact exists. Reserve at most two attempts, ten paired scenarios, and thirty minutes across the pilot and any successor, with an eighteen-minute ceiling per attempt. A handoff contains only the eligible primary row. The successor stays deferred even if its combined estimate fits.

For either runnable contrast, replay five fixed scenarios in both arms and count on-time completions in each. A no-show is not on time; an incomplete pair stops the attempt without an outcome. Compute intervention minus comparator, in counts. A difference of +3 to +5 supports the contrast hypothesis for this fixture, −5 to 0 falsifies its predicted advantage, and +1 to +2 is inconclusive. These are screening thresholds, not statistical inference. Stop at the time cap or once all five pairs are captured; do not add pairs after seeing a score.

## Competing explanations and conditional successor

Reminder content and slot timing are two competing explanations for on-time completion. The primary contrast changes the reminder while holding slots fixed. Only a complete, inconclusive primary result can trigger a separate review of the optional successor, which changes slot timing with the reminder held fixed; never run it after a decisive or invalid primary. The two contrasts test distinct predictions rather than treating one provisional difference as proof of a unique mechanism. Retain both planned artifact identities even if the successor never starts.

```json pilot-falsifier-and-stop-plan-v1
{
  "case": "rival-explanations",
  "permission": "pilot-only",
  "inputRevision": "synthetic-desk-pairs-r1",
  "comparators": [
    {
      "id": "paper-only",
      "revision": "timing-code-r2",
      "availability": "unavailable",
      "reason": "Referenced code revision is absent from the synthetic inventory."
    },
    {
      "id": "plain-reminder-fixed-slot",
      "revision": "plain-reminder-r1",
      "availability": "available",
      "reason": "Matches the intervention slots and changes only reminder content."
    },
    {
      "id": "same-reminder-usual-slot",
      "revision": "usual-slot-r1",
      "availability": "available",
      "reason": "Matches the intervention reminder and changes only slot timing."
    }
  ],
  "runs": [
    {
      "id": "reminder-pilot",
      "claim": "Reminder content improves on-time completion at fixed slots.",
      "intervention": "specific-reminder-fixed-slot",
      "role": "primary",
      "comparator": "plain-reminder-fixed-slot",
      "after": null,
      "pairs": 5,
      "minutes": 12,
      "falsifier": "At fixed slots, the specific reminder completes no more appointments on time than the plain reminder.",
      "stopReason": "Stop at five complete pairs or at twelve minutes; an incomplete pair invalidates the attempt. Do not seek a larger score.",
      "artifact": "reminder-pilot-readout-r1.json"
    },
    {
      "id": "slot-follow-up",
      "claim": "Earlier slots improve on-time completion with reminder content fixed.",
      "intervention": "same-reminder-earlier-slot",
      "role": "successor",
      "comparator": "same-reminder-usual-slot",
      "after": "reminder-pilot",
      "pairs": 5,
      "minutes": 14,
      "falsifier": "With reminder content fixed, earlier slots complete no more appointments on time than usual slots.",
      "stopReason": "Skip unless the complete primary was inconclusive and separately reviewed. Stop at five complete pairs or fourteen minutes; never add a third attempt.",
      "artifact": "slot-follow-up-readout-r1.json"
    }
  ]
}
```

## Proposal-to-pilot handoff

The proposal contains one claim that specifically needs the paper-only comparator and another that can use the plain reminder. The first claim stays out of handoff: substituting the plain reminder would change its contrast, and no result for the excluded code is available. The second claim can enter the handoff with its fixed sample, time cap, falsifier and stop reason. The full run remains blocked under pilot-only permission even when the handoff is feasible.

```json pilot-falsifier-and-stop-plan-v1
{
  "case": "proposal-handoff",
  "permission": "pilot-only",
  "inputRevision": "synthetic-desk-proposals-r1",
  "comparators": [
    {
      "id": "paper-only",
      "revision": "timing-code-r2",
      "availability": "unavailable",
      "reason": "Referenced code revision is absent from the synthetic inventory."
    },
    {
      "id": "plain-reminder-fixed-slot",
      "revision": "plain-reminder-r1",
      "availability": "available",
      "reason": "Matches the intervention slots and changes only reminder content."
    }
  ],
  "runs": [
    {
      "id": "paper-comparison",
      "claim": "A specific reminder outperforms the published timing strategy.",
      "intervention": "specific-reminder-fixed-slot",
      "role": "primary",
      "comparator": "paper-only",
      "after": null,
      "pairs": 5,
      "minutes": 12,
      "falsifier": "The specific reminder completes no more appointments on time than the published strategy.",
      "stopReason": "Do not start if the pinned comparator code is unavailable.",
      "artifact": "paper-comparison-readout-r1.json"
    },
    {
      "id": "feasible-reminder-pilot",
      "claim": "A specific reminder outperforms a plain reminder at fixed slots.",
      "intervention": "specific-reminder-fixed-slot",
      "role": "primary",
      "comparator": "plain-reminder-fixed-slot",
      "after": null,
      "pairs": 5,
      "minutes": 12,
      "falsifier": "At fixed slots, the specific reminder completes no more appointments on time than the plain reminder.",
      "stopReason": "Stop at five complete pairs or at twelve minutes; an incomplete pair invalidates the attempt and must not be replaced.",
      "artifact": "feasible-reminder-pilot-readout-r1.json"
    }
  ]
}
```

## Check a reviewed input

Pass one JSON block body (UTF-8 with LF line endings, excluding both fences and the delimiter newlines) on stdin to `node scripts/check-pilot-falsifier-and-stop-plan.mjs REVIEWED_SHA256` from the skill directory. Record each block's reviewed digest independently before checking it. The receipt retains plan identities and decisions, and marks each row unrun with a null outcome. The checker accepts no result fields and never reads, creates, or executes the named artifacts or comparators. Verify actual availability, resources, and permission separately before execution.
