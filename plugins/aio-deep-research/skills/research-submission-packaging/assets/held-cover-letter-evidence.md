# Held cover letter: local rehearsal

**Fictional fixture only. Do not send or submit.** The recipient is an invented editorial role, not a contact. The result is a count from the three synthetic rows below, not a research finding. No declaration, approval, or transfer is recorded.

Each fenced block is a separate evidence record. The payload starts after the opening fence and ends with one LF before the closing fence. The focused test retains SHA-256 pins for the original UTF-8 bytes; do not replace them when replaying a changed input.

## Candidate and dated fit

```candidate
Title: Counting explicit labels in a toy index
Revision: toy-index-r1
Table 1, label column:
A | present
B | present
C | absent
Table 1 result: 2 of 3 synthetic records carry an explicit label.
```

```checklist
Recipient: Methods Notes Editor, Lantern Index Rehearsal Journal (fictional)
Fit reviewed on: 2026-11-29
Fit rationale: The fictional Methods Notes section asks for worked examples that readers can check from a small table.
Required declaration: author approval
```

## Review receipt

The synthetic reviewer checks the result by counting the three rows, not by trusting the result sentence. The receipt binds that statement and location to both the candidate and the dated fit/checklist. Author approval is not part of this review.

```review
{
  "schemaVersion": 1,
  "candidateSha256": "969693c4b263345ba9e7889e853cf69fd71a6faa5b94ad98f3823a8fdd9e0b26",
  "checklistSha256": "d14415129cccf29dbea3355b1dd0ccbee7848ffe9c23e09ff997da5f5183722c",
  "resultLocator": "Table 1",
  "resultText": "2 of 3 synthetic records carry an explicit label.",
  "outcome": "reviewed"
}
```

## Held letter

```letter
[FICTIONAL LOCAL DRAFT — HELD; DO NOT SEND]
To: Methods Notes Editor, Lantern Index Rehearsal Journal (fictional)
Re: Counting explicit labels in a toy index

Dear Methods Notes Editor,

The note walks readers through a label count they can verify directly: 2 of 3 synthetic records carry an explicit label (Table 1). The fit review of 2026-11-29 points to the Methods Notes section because it asks for worked examples readers can check from a small table.

Required declaration — author approval: PENDING (not confirmed).
```

## Acceptance comparison

- **Original** (`S-2180704a7e8feb32`, criteria prefix `61a436639bc7`): the letter names the fictional editor and section, cites the exact reviewed result and location, and gives the date and reason for fit. Author approval is explicitly pending; the letter contains no attestation or transfer claim.
- **Consolidated**: the unmodified candidate and checklist reconcile with the reviewed result and held letter. A result-affecting edit or a material checklist change makes the prepared letter stale. Keep the original letter and receipt as historical records; do not present the old letter as current or carry its review over to revised bytes. Get a new review before preparing a revised draft.

Run `node --test test/research-submission-packaging/assets/held-cover-letter-evidence.test.mjs` from the checkout. This is bounded fixture evidence, not a product validator, an independent review of a real manuscript or venue, a release decision, or evidence for other criteria hashes.
