# Draft evidence records for research decision memory

Use `../scripts/check-scoped-decision-record-drafts.mjs` from this skill for local, read-only projections of explicitly selected and annotated records. These functions do not collect notes, interpret raw transcripts, verify consent, authenticate sources, or evaluate an actual approval. Keep the revision-qualified locators with the excerpts in the approved workspace.

## Prepare the inputs

- `draftImprovement({ scope, topic, recommendation, notes })`: Supply a reviewer-written recommendation and notes tagged `support` or `contrary`. Each note must carry the same scope and topic, affirmative consent, an excerpt and a locator. Two distinct supporting locators are required. The draft cites recurrence separately from contrary evidence, including corrections. It preserves supplied verification markers and timestamps without treating a correction as deletion or supersession. A draft always has a null disposition and holds promotion for an explicit human review; this helper cannot approve or apply it.
- `recordMeeting({ authorized, entries })`: Supply an authorized, annotated excerpt; each entry has a kind, locator and excerpt. Preserve proposals, dissent, later confirmed decisions and open questions separately. Only recorded `confirmedOwner` and `confirmedDue` fields assign an action; missing values stay null. A `tentative-file-request` stays `not-filed`, with no write or delivery. A confirmed decision in the excerpt is not an approval issued by this helper.
- `recordConsultation(affected)`: Supply affected roles, incentives, decision-critical flags and any located replies. Preserve contradictory replies and missing roles explicitly. A missing critical reply leaves the packet incomplete; even a packet ready for review carries no implied consent or authority.
- `recordFailedHandoff({ observations, hypothesis, verification })`: Supply located timestamped observations, an unsupported hypothesis and a verification action with a recorded owner, criterion and due date. Order the timeline by observed time, leave the cause unknown and keep verification open. For the separate closeout step, a done label is insufficient: a verified passing check with an evidence locator must match the current criterion before closure. Carry unchecked actions forward with their owner and date, and retain dissent.

## Replay the synthetic cases

From the checkout root:

```sh
node --test --test-name-pattern 'F-1928a229|F-3e2fff78|10a7388c consolidated' test/research-decision-memory/scripts/check-scoped-decision-record-drafts.test.mjs test/research-decision-memory/scripts/check-independent-review-and-evidence-linked-closeout.test.mjs
```

The first test file exercises the draft records and dated verification action. The companion closeout case distinguishes a verified current check from absent, unverified and stale checks. The proposal cases compare rule bytes before and after and check that source notes are unchanged. These are local synthetic replays, not real approval, release authority, monitoring, filing, delivery, deletion, promotion or agent activation.
