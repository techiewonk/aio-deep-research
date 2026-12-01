# research-reviewer-response references

Worked examples and method guides for the research-reviewer-response skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="revision-intake-and-venue-packet-replays"></a>

## Local revision and response checks

Use these replays for bounded, fictional handoffs based on explicitly supplied local records. Run the base skill's handoff check separately for its exact-byte receipt contract. It accepts only `accepted` and `declined`; do not label a blocked or disputed item `declined` to get a passing receipt. The checks below do not authorize edits or submission, verify scientific conclusions, or record peer review.

### Intake and closure

1. Record a stable ID, verbatim request, owner, and triage kind. Keep a separate row for each conflicting request. The local model recognizes `typo`, `dissent`, `analysis` (missing inputs), `scope` (uncommitted), `ambiguous`, and `frozen-outcome`. Check whether an ostensibly editorial request changes a frozen outcome before classifying it as a typo.
2. For an eligible typo, record the one-based line number and the exact before and after lines. A supplied author decision must approve that exact issue and edit on that exact draft. A changed draft or proposal needs a fresh decision. Clarify ambiguous requests and send changes to frozen outcomes for an explicit amendment decision; neither path permits a preview edit.
3. Preview the queue without writing the draft. Compare the actual candidate, marked draft, and letter with the approved preview. Record exact before and after text and current artifact digests only for verified fixes. Keep all other rows open with their reasons.

The fictional display-guide fixture has two incompatible default requests: `r1` keeps automatic and corrects `Default: automtic.` to `Default: automatic.` on line 2; `r2` wants manual and stays disputed. Only `r1` is verified, with `[r1] Default: automatic.` on line 2 of the marked draft and `r1 | line 2 | Default: automatic.` in the letter. `r3` needs missing logs, `r4` has a stale approval, `r5` needs clarification, `r6` needs an amendment decision, and `r7` is out of the committed scope. No other row enters the edit queue.

Record the original deadline with a named zone and explicit offset. In the fixture, **2026-11-01 01:30 UTC−04:00, America/New_York** is **2026-11-01 05:30 UTC**. At the repeated 01:30 with offset UTC−05:00, it would instead be 06:30 UTC. Preview the approved typo before verifying the marked draft and letter; defer the blocked comparison. The requested extension is unconfirmed and does not replace the deadline.

### Venue packet and follow-up

- Keep the same expected comment IDs in the author working draft and the shorter response. Include a reply for each, even when it reports a dispute or a blocker. Count the rendered short draft, including IDs, spaces and LF separators, with no final LF. The fixture uses whitespace-delimited words (cap 100) and, in a separate variant, Unicode code points (cap 101). These are fictional counting rules; check the actual venue rule separately before using a limit elsewhere.
- Annotate every promise in the drafts with the matching checklist ID. For each promise, check current approval and the exact edit in the candidate. Inventory response-related changes in the draft comparison and link each edit back to a promise/response. Reject missing replies, over-limit text, unapproved or unfulfilled promises, and unlinked edits. The check does not infer promises from prose or determine which omitted changes were response-related.
- Keep a full issue ledger locally. The local follow-up draft (`followUp().text`) lists only IDs whose status or issue-state note changed. The new note for `r2` records that the request was reiterated without a resolution; the delta contains only `r2`, which remains disputed. An unchanged dispute stays in the local ledger, not in the delta.

### Run the fixture

From the repository root, use the trusted preinstalled Node runtime: `node --test test/research-reviewer-response/scripts/check-revision-intake-and-venue-packet.test.mjs`. No external input is needed. The in-memory helper in `../scripts/check-revision-intake-and-venue-packet.mjs` works on bounded LF text with single-line replacements and explicit local records supplied by the caller. `approvalSubject` binds a stated decision to exact inputs; it does not authenticate who made the decision. `checkClosure` compares the current artifacts directly, `scheduleRevision` converts the stated deadline and orders feasible tasks by priority, and `checkPacket` and `followUp` validate structured drafts and issue states. Use manual review for anything outside those constraints.

### Local two-round response packet

The checkout replay uses a fictional pegboard review. It does not connect to a venue, modify a candidate, or send a response. Apply the ID coverage, counting conventions, and ledger rules in [Venue packet and follow-up](#venue-packet-and-follow-up), with the additional gates below.

1. Start from the existing packet inputs: `comments`, exact LF `prior` and `candidate`, `responseEdits`, and the `promises` checklist. Keep unresolved concerns and disputes in the ledger rather than treating a shorter draft as evidence of closure. Set `venue` to a cap with unit `words` or `characters`; the pegboard fixture sets a 22-word cap.
2. Supply `author` (a longer working draft) and `short` (the proposed paste text). Both use `{ id, sentences }` rows and cover all the same issue IDs. Classify each supplied single-line sentence as `reply` (no claim or commitment), `claim`, or `commitment`. A claim or commitment requires `evidenceIds` resolving to `evidence` rows `{ id, issueId, sentence, locator }` for the same issue and exact wording. Keep source/revision and location in the declared locator. An anchor is a pointer for review, not a finding that the source supports the sentence.
3. Each commitment sentence also supplies `commitmentId`, naming a checklist row for its issue. The row needs a declared `approved` decision whose `subject` matches the exact issue, prior and edit (`approvalSubject`) and whose `sentenceSubject` matches that edit subject, the commitment ID, and the sentence text (`commitmentSubject`). Reuse the same commitment ID only for the same wording. The existing packet check verifies the declared approval and the exact single-line candidate edit separately. Do not compute matching hashes as a substitute for obtaining a decision. An unapproved planned experiment stays open; do not replace it with an unsupported claim of completed work.
4. Supply `previous` and `current` ledgers with `{ id, state, note }` rows for all original issues. If a disputed issue's note changes without resolution, preserve its disputed state in both the ledger and the delta. The same local cap applies to both paste drafts, counting their ID prefixes and separators; neither text ends with a newline. A blocked check returns diagnostic codes and no paste or follow-up draft. `authorDraft` remains working text, never a substitute for a blocked output.

`checkVenueResponse` in `../scripts/check-two-round-venue-response.mjs` composes the existing packet and follow-up checks. It validates declared sentence kinds, anchors, edits and decisions; it does not discover unmarked promises in prose, authenticate approvals, decide whether a concern was actually resolved, verify evidence, or observe a rendered venue form. Keep those checks open until the relevant observations or decisions are available. A passing fixture is not submission authorization.

From the checkout root, run the single shared test with the preinstalled Node runtime:

```sh
node --test test/research-reviewer-response/two-round-venue-response.test.mjs
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Local revision and response checks](#revision-intake-and-venue-packet-replays)
- [Local two-round response packet](#local-two-round-response-packet)
