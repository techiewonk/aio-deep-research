# Decision and handoff checks

Use the local ESM helper `skills/research-decision-memory/scripts/check-decision-and-handoff-records.mjs` on authorized records you already have. The helper returns drafts and audit findings in memory. It does not authenticate actors or sources, approve a decision, deliver a brief, update a milestone ledger, or release anything. The examples use fictional paper-folding records.

From the source checkout root, run both fragments:

```sh
node --test test/research-decision-memory/scripts/check-decision-and-handoff-records.test.mjs
```

## Draft minutes, replay a handoff, or prepare a brief

- `draftMinutes({ source, revision, lines })` reads explicitly marked lines: `Dissent:`, `Question:`, `Proposal:`, `Decision:`, and `Action:`. For a stated owner or deadline, use `Action [owner|YYYY-MM-DD]: text`; leave either slot empty if unstated. Each item points to its original 1-based line, even when unmarked lines are skipped. `confirmed-decision` means the source line explicitly recorded a decision; it is not proof of approval. The result keeps unknown fields `null` and requires review before any milestone update. This is not an interpreter for unmarked conversation.
- `replayExchange(events)` reads an ordered stream with unique event IDs and a declared `actor` on each event. `note` and `reply` need `output`, `revision`, and `text`; a reply needs an earlier note on that exact output revision. The first note establishes that output's owner in the replay. An `offer` needs the current owner and exact `output` and `revision`, plus the recipient in `to`. An `ack` needs the unused `offerId` and the named recipient as actor. If the result revision or ownership has changed since the offer, the acknowledgment is stale and leaves the current owner unchanged. A reply never confers approval. This is replay of supplied records, not a shared storage service or a transfer of real ownership.
- `localStatusBrief({ decision, backfill })` formats a `pending` decision with `method`, `owner`, `responseBy`, `consequence`, and `evidence`, then lists a `complete` backfill with `summary` and `evidence`. Missing inputs are not inferred. The draft is returned to the caller only.

## Audit decision reuse and follow-up

`followUpAudit({ scope, asOf, decisions, actions })` checks records with the exact requested scope. Use ISO calendar dates. A decision has `id`, `revision`, `scope`, `subject`, `choice`, `status` (`approved` or `proposed`), and `expiresOn` (date or `null`). Matching subjects with different current approved choices conflict. A recorded approval remains current through its expiry date; an expired approval stays visible but is not a current choice. There is no automatic winner. Expiry or conflict blocks automatic reuse pending a recorded human disposition outside this helper. No findings does not authorize reuse.

An action has `id`, `scope`, `locator`, `status` (`open` or `complete`), `visibility` (`public` or `restricted`), and `due` (date or `null`). Only open actions with a date before `asOf` are overdue. Valid fields are not authorization. Keep `localReview` in the approved workspace: it contains exact references, including restricted locators. For a redacted index, serialize only `exportIndex`, which contains counts and a fixed reuse status, not input text, identifiers, or locators. This helper does not decide whether even those counts are safe to disclose.
