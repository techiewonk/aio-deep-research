# research-decision-memory references

Worked examples and method guides for the research-decision-memory skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="byte-pinned-decision-stewardship"></a>

## Decision stewardship records

Use these R44 record patterns to review local fictional examples. Inputs are supplied in memory; no files or external services are discovered or updated. `fixture-pin-matched` means a unique locator and SHA-256 matched the supplied bytes. It does not establish who acted, whether a real person consented or authorized an action, when something happened, or whether a scientific claim is supported. Missing or disputed evidence stays open.

| Record | What to preserve and check |
| --- | --- |
| Contribution ledger | Pin the draft and explicit revision note separately. Record their declared origins as tool draft and human revision in the fixture; keep disputed or unlinked attribution `unknown`, even when the disputed note's bytes match. Do not certify authorship. |
| Observation register | Capture only records marked consented in the fixture, by exact scope and task type. Derive a stable ID from scope, task type, exclusive subject and exact statement. Merge repeated pointers without merging distinct notes on the same exclusive subject; retain conflicting IDs and distinguish matched from unverified pointers. A deferred lesson stays an observation, not a decision or policy. |
| Consultation | Declare roles and identify decision-critical respondents before evaluating replies. An affected steward requires a linked reply. Preserve the agreed review point and replies pinned to the decision revision, including contradictions and gaps. If no unique approver is named, record the gap rather than assigning authority. Even complete consultation means ready for review, not approved. |
| Handoff | Reuse the local exchange replay for revision-specific replies and stale acknowledgments. Tie the offer's evidence pin to the offered revision and require the named receiver's explicit fixture decision at the same locator and digest. A late receipt stays in the log but does not change the prior fixture owner. A byte match without that decision is insufficient. |
| Design review | Preserve the selected and rejected options, trade-offs, consequences, rationale, evidence and supersession pointer. A failing check tied to the declared reopen rule requests review. When converting a legacy note, copy its original scope and rejected option without treating conversion as new approval. |
| Pivot review | Reuse the expiry audit. Preserve the objective and original scope, and describe fallback scope and success criteria. Keep the original test parked unless the fixture records the designated access condition, exact scope and matching evidence locator and digest. Reopen for review only; do not authorize access. |
| Forecast resolution | Record a predicted reduction in mistaken completions per eligible attempt before the fixture outcome. Compare rates only for original, resolved forecasts with a matching definition of an eligible attempt. List exclusions separately and use the number of scored forecasts as the scoring denominator. A higher comparable error rate requests reconsideration; an unmatched denominator is unscored. Fixture timestamps are not proof of actual timing. |
| Issue intake | Link duplicate reports to the same pinned toy output and distinguish an out-of-scope request from an unverified link. Every disposition remains a proposal pending owner confirmation. |

The pure reducers are in `skills/research-decision-memory/scripts/check-byte-pinned-decision-stewardship.mjs`. From the checkout root run `node --test test/research-decision-memory/scripts/check-byte-pinned-decision-stewardship.test.mjs`. The fixture only exercises record handling; it does not grant authorization or stand in for real evidence.

<a id="campaign-status-receipts"></a>

## Campaign status receipts

Use `campaignReceipt` to read a synthetic campaign snapshot without running another attempt. Supply `access: { project, allowedProjects }` from a caller-authorized context, not from the snapshot. Use unique attempt and proposal IDs and unique evidence locators within the project. Evidence is resolved only among artifacts in the selected project. Each pin supplies `locator` and expected `sha256`; the check hashes the supplied artifact `bytes` and reports whether the observed digest matches. A missing or ambiguous locator is not a byte mismatch. This does not authenticate the caller or validate the classification of the inputs.

### Recorded budget and attempts

Pass a project-labeled `snapshot` and `artifacts`. The snapshot supplies the declared `authorizedTotal`, the list of completed `attempts`, and ordered `proposals`. An out-of-scope snapshot returns `unavailable`. A total that is not a safe integer or is below the attempt count, or an ID collision across attempts and proposals, returns `unverified-budget`.

The remaining budget is the recorded total minus the number of recorded attempts, regardless of outcome. A matching pin is required to report a `failed-run` or `valid-null`. A recorded failed check is a `failed-run` even when the observation says `no-difference`. A `valid-null` requires both recorded passing checks and that observation. Without matching evidence, or when neither condition applies, the outcome is `unverified`. Matching bytes do not independently establish that a run occurred or that its checks passed.

### Unexecuted proposals and owner disposition

Proposals are assessed in order. With one remaining attempt, the first proposal is `within-recorded-budget-not-executed` and a second is `held-insufficient-budget`. Neither status authorizes any action.

An optional `ownerDecision` is included only if its actor matches the owner named in the snapshot, its choice is `keep` or `discard`, and its attempt is traceable to a reported `failed-run` or `valid-null` with matching evidence. Otherwise the disposition is absent. The receipt is `report-only`: it records the stated choice and the supporting evidence, not live authorization or verified identity.

### Checkout replay

From the checkout root, run `node --test test/research-decision-memory/scripts/check-project-scoped-decision-receipts.test.mjs`. The companion test calls the [receipt checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-decision-memory/scripts/check-project-scoped-decision-receipts.mjs) with supplied synthetic rows and bytes. R44 identifies fixture provenance, not execution of a promotion gate. The replay does not run campaign branches, store decisions, or grant approval.

<a id="decision-and-handoff-checks"></a>

## Decision and handoff checks

Use the local ESM helper `skills/research-decision-memory/scripts/check-decision-and-handoff-records.mjs` on authorized records you already have. The helper returns drafts and audit findings in memory. It does not authenticate actors or sources, approve a decision, deliver a brief, update a milestone ledger, or release anything. The examples use fictional paper-folding records.

From the source checkout root, run both fragments:

```sh
node --test test/research-decision-memory/scripts/check-decision-and-handoff-records.test.mjs
```

### Draft minutes, replay a handoff, or prepare a brief

- `draftMinutes({ source, revision, lines })` reads explicitly marked lines: `Dissent:`, `Question:`, `Proposal:`, `Decision:`, and `Action:`. For a stated owner or deadline, use `Action [owner|YYYY-MM-DD]: text`; leave either slot empty if unstated. Each item points to its original 1-based line, even when unmarked lines are skipped. `confirmed-decision` means the source line explicitly recorded a decision; it is not proof of approval. The result keeps unknown fields `null` and requires review before any milestone update. This is not an interpreter for unmarked conversation.
- `replayExchange(events)` reads an ordered stream with unique event IDs and a declared `actor` on each event. `note` and `reply` need `output`, `revision`, and `text`; a reply needs an earlier note on that exact output revision. The first note establishes that output's owner in the replay. An `offer` needs the current owner and exact `output` and `revision`, plus the recipient in `to`. An `ack` needs the unused `offerId` and the named recipient as actor. If the result revision or ownership has changed since the offer, the acknowledgment is stale and leaves the current owner unchanged. A reply never confers approval. This is replay of supplied records, not a shared storage service or a transfer of real ownership.
- `localStatusBrief({ decision, backfill })` formats a `pending` decision with `method`, `owner`, `responseBy`, `consequence`, and `evidence`, then lists a `complete` backfill with `summary` and `evidence`. Missing inputs are not inferred. The draft is returned to the caller only.

### Audit decision reuse and follow-up

`followUpAudit({ scope, asOf, decisions, actions })` checks records with the exact requested scope. Use ISO calendar dates. A decision has `id`, `revision`, `scope`, `subject`, `choice`, `status` (`approved` or `proposed`), and `expiresOn` (date or `null`). Matching subjects with different current approved choices conflict. A recorded approval remains current through its expiry date; an expired approval stays visible but is not a current choice. There is no automatic winner. Expiry or conflict blocks automatic reuse pending a recorded human disposition outside this helper. No findings does not authorize reuse.

An action has `id`, `scope`, `locator`, `status` (`open` or `complete`), `visibility` (`public` or `restricted`), and `due` (date or `null`). Only open actions with a date before `asOf` are overdue. Valid fields are not authorization. Keep `localReview` in the approved workspace: it contains exact references, including restricted locators. For a redacted index, serialize only `exportIndex`, which contains counts and a fixed reuse status, not input text, identifiers, or locators. This helper does not decide whether even those counts are safe to disclose.

<a id="decision-follow-up-and-closure"></a>

## Research decision follow-up

From the checkout root: `node --test test/research-decision-memory/scripts/check-decision-follow-up-and-closure.test.mjs`.

One fictional card-layout project exercises the following handoffs. The functions in `scripts/check-decision-follow-up-and-closure.mjs` work on supplied records in memory. A pin is an `{id, revision}` pair scoped to the named project or record set. Matching a pin or flag does not authenticate the record, establish consent, or grant authority. `fixture-closed` is a modeled result only.

### Amend an obligation

`amendmentRegister` uses the pinned clause and study lookup from the existing obligation projection. In the April fixture, link the superseded retention clause to the amendment effective May 1 and keep the earlier April internal deadline separate. List controls only if they point to that study and the superseded clause in the project. The other study is not affected. Keep the item open unless the review supplied for the named owner and the verified passing closure receipt both identify the amended clause, the affected study, and the same set of controls. A receipt for the old threshold or a different control does not transfer.

### Brief the owner without inventing reviewers

`lensBrief` takes required dimensions and supplied contributions. For each contribution, preserve what the lens can judge, why it was selected, its assumption, and the reason for its position. In the example, the method lens favors expansion and the governance lens rejects the access assumption. Keep both reasons, and condition the recommendation on resolving the objection and obtaining missing accessibility coverage. The technical and participant notes do not substitute for the missing perspective. No new reviewer or endorsement is created.

### Follow up on a quality issue

`milestoneFollowUp` extends the local handoff chronology with pinned target and completion records and a calendar-day delay. Keep both contradictory explanations in dated source order, report the cause as unresolved, and name one dated verification action with an owner.

`recurringIssue` checks one frozen threshold for one issue revision. Record one escalation at the second distinct missed review date; further misses stay on that issue. Leave it open unless a verified passing retest matches both pins, occurs after the latest miss, and comes from a role different from the implementation owner and the prior reviewers. The check compares the supplied role labels; it cannot establish real independence.

### Preserve a design choice during review

`decisionThreshold` carries the frozen minimum, stop rule, and dissent into a pending review when the pinned check misses the criterion at or after the scheduled revisit. Keep the recorded choice intact. `traceChoices` only labels an item `recorded-approved` when a single matching approval record is supplied for the exact choice revision, owner, and scope. Keep a diff-only choice as evidence of what was implemented and route it to the owner; it is not evidence of approval.

### Draft a scoped improvement, not a rule change

`improvementProposal` groups scoped reports by case identity, not note count. Keep duplicate notes linked to their case and preserve contrary evidence, including an older conflicting note. Two distinct supporting cases are needed for a draft. The draft proposes one uniquely located line replacement in the pinned subproject rubric and leaves that rubric and the broader rule bytes intact. The existing workflow-change review rules still govern held-out evaluation; the proposal records that requirement and the need for recorded owner approval. It neither runs an evaluation nor promotes or writes any rule.

<a id="decision-memory-receipt-index"></a>

## Local decision-memory receipts

Use the [synthetic fixture index](#verified-fragment-fixtures) to find the current checkout references, or go directly to the relevant check:

- [History (`lookupHistory`)](#history)
- [Campaign (`campaignReceipt`)](#recorded-budget-and-attempts)
- [Evidence retrieval (`evidenceReceipt`)](#evidence-retrieval)
- [Effective-date lookup (`factAt`)](#effective-date-lookup)

From the checkout root, run `node --test test/research-decision-memory/scripts/check-project-scoped-decision-receipts.test.mjs` for the original R44 synthetic replay. The existing [receipt checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-decision-memory/scripts/check-project-scoped-decision-receipts.mjs) reads supplied records and bytes; it does not store decisions, run a branch, or grant approval.

<a id="decision-option-risk-and-tradeoff-review"></a>

## Decision option risk and tradeoff review

These synthetic examples address two different reviews of proposed options. Neither changes an existing decision, grants approval, or serves as the reversible pilot contract.

### Consequential decision pre-mortem

For each option, record the assumption, a distinct plausible failure, dissent, and a risk score (likelihood × impact, each on a 1–3 scale). A reversible queue preview might slow dispatch (2 × 1 = 2); a short trial may miss slow shifts. The reversal is to discard the preview and restore the original queue. An irreversible synthetic data-use commitment that removes the only join key might prevent reconciliation (2 × 3 = 6); retain the objection that pending corrections may still need that key.

Before committing, declare a watch metric, threshold, action, and review owner. The sample observation records one pending correction. It meets the declared threshold of one and produces a review or stop handoff to the data reviewer, depending on the declared action. A missing trigger or matching observation blocks the proposal; a below-threshold reading only leaves it awaiting a decision. The example does not monitor the metric or send or schedule a review.

### Advisory tradeoff

Write separate rationales for both plans, then record who critiques which plan before proposing a next step. The two-week archive is available now but has lower expected precision. A larger stratified sample may improve precision if four additional shift exports are available. The archive side questions late-shift export coverage; the stratified side questions whether two weeks represent quiet shifts. Keep the archive-side dissent: do not assume late-shift records exist. Propose checking a permitted export inventory for missing shifts and explicitly link the check to the unresolved coverage assumption. The labeled fixture voices are not independent evidence of feasibility, and the proposal is advisory only.

### Replay from the checkout

From the repository root, run `node --test --test-name-pattern='11dbcf98|250eaab8|98e3b4b7|e200c2d2' test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. The `decisionPremortem` criteria `11dbcf98` and `250eaab8` check ranked risks, retained dissent, and the handoff and blocking rules. The `adviseSampling` criteria `98e3b4b7` and `e200c2d2` check labeled reciprocal critiques, dissent, and the proposed check tied to unresolved feasibility. These local synthetic checks cover the original and consolidated requirements and do not assign ledger credit.

<a id="decision-review-examples-index"></a>

## Decision review examples

The examples are now organized by review task. They use synthetic records only: none grants approval, changes a prior decision, monitors a watch point, contacts a reviewer, activates an agent, or demonstrates real feasibility or adoption.

### Interface decision

[Review the measured-cart API contract and rejected zero fill](#interface-decision).

### Consequential decision pre-mortem

[Rank distinct risks and declare a review trigger before commitment](#consequential-decision-pre-mortem).

### Rollout and adoption review

[Review training and rollback handoffs](#rollout-proposal-and-rollback), [compare screening rates on the same cohort](#screening-rates-on-the-same-cohort), and [assess later use and bypass evidence](#later-use-and-bypass-evidence).

### Advisory tradeoff

[Exchange labeled critiques and propose a feasibility check](#advisory-tradeoff).

### Replay from the checkout

From the repository root, run `node --test test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. Each subtest labels its packet fragment and criterion digest prefix and checks both the original and consolidated requirements using synthetic local records. The replay does not assign ledger credit.

<a id="independent-review-and-evidence-linked-closeout"></a>

## Review decisions and close research actions

Use these local projections to keep frozen review inputs, dissent, and closure evidence together without treating a report as a decision. Supply already recorded synthetic inputs; this helper does not seal submissions, verify evidence or people, monitor revisit dates, or authorize any change. An authorized reviewer must respond separately to resolve a disputed decision.

### Independent review packet

Pass the two frozen versions to `reviewPacket` with numeric submission and comparison-open times on the same scale, recorded exposure flags, separate late amendments, and dissent. A frozen review is independent only if it predates comparison and explicitly records no prior exposure. Keep the late amendment alongside, not in place of, the originals. The synthesized disposition remains `pending-authority`.

### Evidence-linked closeout

- `closeout` closes an action in the report only when its passing verification references the current criterion and includes an evidence pointer. A `done` marker is not verification. Keep the other action's owner and due date for the next review; retain dissent regardless of closure.
- `revisitMinimum` compares a recorded result with the frozen minimum on or after the ISO revisit date. A miss with evidence opens an owned `retain`, `revise`, or `reverse` recommendation for disposition; it does not supersede the decision.
- `taskReflections` selects completed studies by exact task type. Lessons remain provisional, while corrective results carry the same closure and carry-forward fields as the closeout.
- `reviewControl` records the positive finding and the missed prespecified control separately. Assign a corrective action with owner and date and link it to the missed-control record. That link explains why the action exists; it does not verify the correction.
- `traceDeviation` retains failed and pivoted branch records with actor and evidence, and preserves the original plan beside the recorded human disposition. Close only for the exact completed artifact and current approved amendment with a matching passing verification. An old invariant remains visible as obsolete and cannot close the record. A tool's suggestion cannot substitute for a recorded human disposition.

### Checkout verification

From the repository root, run `node --test test/research-decision-memory/scripts/check-independent-review-and-evidence-linked-closeout.test.mjs`. The cases below use the first eight characters of the frozen criterion digest; each has separate original and consolidated observations. They use fictional shelf studies only. Packet `B-a47f89375e5e0482` supplies the acceptance criteria and provenance; no upstream implementation is used.

| Fragment | Criterion | Original observation | Consolidated observation |
| --- | --- | --- | --- |
| `F-24c48c386282f557` | `84b3cdfc` | Exposed frozen view is non-independent; dissent and pending authority remain. | Two frozen views and a distinct late amendment remain. |
| `F-24c48c386282f557` | `97c52b58` | Independent submissions and post-discussion amendment keep separate versions and dissent. | Versions stay separate and pending even with both originals independent. |
| `F-24c48c386282f557` | `10a7388c` | A checked action closes, but a done-only action carries into the next review. | Unverified or stale checks cannot close it; owner, date, and dissent remain. |
| `F-24c48c386282f557` | `20ed27f6` | Missed frozen minimum opens an owned, evidenced disposition recommendation. | The revisit retains dissent without closing unevidenced work. |
| `F-fdab67756eaab1e1` | `5a4143fa` | Task-type retrieval returns both the provisional lesson and verified closure. | The unsupported action carries forward with owner and date; dissent stays. |
| `F-fdab67756eaab1e1` | `5e2746a5` | Failed and pivoted branches and their evidence remain; actors distinguish tool suggestion from recorded human disposition. | Both branches remain and the old check cannot close the record. |
| `F-fdab67756eaab1e1` | `6c4f1a4f` | Positive finding and missed control stay separate; one corrective action cites the omission. | The omission link does not close the action; verified current closure and dissent stay. |
| `F-fdab67756eaab1e1` | `86ba5f90` | The completed deviation, original plan, amendment and passing check are linked; the obsolete invariant is flagged. | Both branches remain and only the current approved amendment can close. |

<a id="missing-measurement-interface-review"></a>

## Missing-measurement interface review

### Interface decision

Choose what to estimate before choosing what the API returns. For the synthetic cart durations `[0, null, 12]`, the measured-cart mean is 6 seconds across two measured carts, with one measurement missing. The measured zero contributes to the mean; `null` does not. Reject zero fill: it returns 4 seconds across three carts with the same missing count, but answers a different question. Require explicit `null` rather than an omitted duration. If all measurements are missing, return a `null` mean and a denominator of zero.

| API field | Requirement |
| --- | --- |
| `rows` | R1: retain one input row per sampled cart. |
| `rows[].seconds` | R2: express measured duration in seconds; `null` is unmeasured. |
| `meanSeconds` | R3: average measured durations only; return `null` when none are measured. |
| `denominator` | R4: expose the number of contributing carts. |
| `missing` | R5: expose how many sampled carts lack a measurement. |

### Replay from the checkout

From the repository root, run `node --test --test-name-pattern=0d419928 test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. Criterion `0d419928` (measured-cart API decision and rejected zero fill) checks both responses against the same estimand and checks the all-missing case. The local `compareMissingValues` fixture compares in-memory results; it does not change an API, approve a contract, or assign ledger credit.

<a id="project-scoped-decision-lookups"></a>

## Project-scoped decision lookups

Use these read-only checks to retrieve decision history, attributed evidence, or the fact effective on a given date from a synthetic project snapshot. Supply `access: { project, allowedProjects }` from a caller-authorized context, not from the records being queried. Use unique record IDs and evidence locators within the project. The checks filter rows and artifacts by project before checking locator uniqueness. A pin supplies `locator` and expected `sha256`; the check hashes the supplied artifact `bytes` and compares the observed digest with that expectation. A missing or ambiguous locator is not a byte mismatch. The checks do not authenticate callers, validate record classification, or detect sensitive material copied into an allowed record.

### History

Pass an exact `topic`, `records`, and `artifacts` to `lookupHistory`. It groups active decisions, superseded decisions, and past outcomes separately. A supersession link is retained only if it points to a unique, distinct superseded entry in the same lookup. Closed failures and rejected fixes keep their recorded statuses; the same symptom can have separate outcomes with different causes.

Fix and prevention pins make closure `current` when both match, `stale` when either has changed bytes, and `unverified` when a pin cannot be resolved and neither shows a change. Reconsideration stays on `hold` unless a project-local `newObservations` entry for the record matches the stated condition and supplies matching evidence with a digest distinct from the closure pins. That produces `review-needed`, not a reopened record or a recommendation to repeat the work.

### Evidence retrieval

Pass an exact `topic`, `notes`, and `artifacts` to `evidenceReceipt`. Each returned note has a matching local pin and keeps its author, claim, locator, and recorded review status. A contradiction links two distinct returned notes; it does not decide which claim is true. A note without a matching pin is not retrieved as evidence.

### Effective-date lookup

Pass an exact `topic`, a calendar date `asOf` (`YYYY-MM-DD`), two `facts`, and `artifacts` to `factAt`. The facts need distinct IDs, distinct effective dates, and matching pins at distinct locators. The later row must name the earlier row in `supersedes` and mark the relationship `recorded` or `disputed`. Before the earlier date there is no effective fact. With a recorded relationship, the later fact takes effect on its date, inclusive. A dispute returns both evidence pointers and no winner. An unresolved pair or missing, ambiguous, or changed pins leave the result insufficient. This is a two-fact lookup, not a temporal graph.

### Checkout replay

From the checkout root, run `node --test test/research-decision-memory/scripts/check-project-scoped-decision-receipts.test.mjs`. The companion test calls the [receipt checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-decision-memory/scripts/check-project-scoped-decision-receipts.mjs) with supplied synthetic rows and bytes. R44 identifies fixture provenance, not execution of a promotion gate. The replay does not store decisions or grant approval.

<a id="reversible-research-brief-and-pilot-review"></a>

## Reversible research choices

Companion to `research-decision-memory` (R44). These examples use fictional inputs only. A brief proposes a choice; a pilot review proposes a reversal. Neither approves, changes, or supersedes a decision. Keep the prior revision until a separate owner disposition is actually recorded.

### Assemble a brief

Explain the practical protocol change first. Compare both options with the unchanged approach, naming the tradeoff and evidence for each. Keep numbers beside their input IDs and revisions; keep failed replication and unmeasured outcomes visible. Do not infer a finding from missing or restricted data. Omit questions with recorded answers. End with a conditional recommendation and a dated choice limited in scope, not a decision presented as approved.

The first JSON block supplies two independent inputs to `buildBrief`: one for the plain-language protocol change and one for the synthetic results round. Times are minutes per fictional batch. The reported savings are the difference between the comparison and candidate means, not a pooled or precision-adjusted estimate.

```json
{
  "protocol": {
    "change": "Instead of tagging each sheet by hand, try suggesting a tag that a reviewer can accept or correct.",
    "options": [
      {"id":"try-suggestions","tradeoff":"Less typing, but reviewers still have to catch wrong tags.","evidenceIds":["timing","agreement"]},
      {"id":"write-short-guide","tradeoff":"No software change, but the guide takes time to write.","evidenceIds":["agreement"]},
      {"id":"keep-hand-tagging","tradeoff":"No retraining, but the typing workload stays the same.","evidenceIds":["timing"]}
    ],
    "evidence": [
      {"id":"timing","status":"estimate","inputId":"paper-batch-a"},
      {"id":"agreement","status":"not-measured","outcome":"How often reviewers choose the same tag","accessLimit":"Reviewers can see sample sheets, not the restricted answer key."}
    ],
    "inputs": {"paper-batch-a":{"revision":"a-v1","comparison":[10,12],"candidate":[8,10]}},
    "questions": [
      {"text":"Who checks suggested tags?","recordedAnswer":"The sample batch reviewer."},
      {"text":"Should the next sample test suggestions or a short guide?"}
    ],
    "recommendation":"Test suggestions only if a permitted reviewer can check tag agreement; otherwise keep hand tagging.",
    "nextChoice":{"owner":"fictional protocol reviewer","date":"2026-12-15","scope":"choose suggestions or a short guide for one sample batch"}
  },
  "round": {
    "change": "Put commonly used labels first so reviewers can find them faster.",
    "options": [
      {"id":"fixed-shortlist","tradeoff":"Fast in the first batch; did not reproduce in the second.","evidenceIds":["first","repeat"]},
      {"id":"batch-shortlist","tradeoff":"Can match local labels, but adds setup and has not been timed.","evidenceIds":["batch-timing"]},
      {"id":"keep-alphabetical","tradeoff":"Predictable order; no setup and no demonstrated speed gain.","evidenceIds":["first","repeat"]}
    ],
    "evidence": [
      {"id":"first","status":"estimate","inputId":"round-a"},
      {"id":"repeat","status":"failed-replication","inputId":"round-b"},
      {"id":"batch-timing","status":"not-measured","outcome":"Timing with a batch-specific shortlist"}
    ],
    "inputs": {
      "round-a":{"revision":"round-a-v1","comparison":[20,22],"candidate":[14,16]},
      "round-b":{"revision":"round-b-v2","comparison":[20,22],"candidate":[21,23]}
    },
    "questions": [{"text":"Should one more mixed-label batch test a batch-specific shortlist?"}],
    "recommendation":"Test a batch-specific shortlist only if a mixed-label batch is available; otherwise keep alphabetical order.",
    "nextChoice":{"owner":"fictional round reviewer","date":"2026-12-16","scope":"decide whether to run one mixed-label batch, with no default change"}
  },
  "labelPilot": {
    "options": [
      {"id":"annotate-now","staffHours":12,"reversible":false,"decisionChangingInformation":"How many annotations the unreleased label guide would invalidate"},
      {"id":"wait-for-guidance","staffHours":0,"delayDays":14,"reversible":true,"decisionChangingInformation":"Whether the guide resolves ambiguous labels"},
      {"id":"small-pilot","staffHours":2,"scope":"ten duplicate sheets","reversible":true,"decisionChangingInformation":"Whether reviewed labels actually reduce subsequent work"}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"labels-v1","rule":"Keep the current labels for the full collection."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional label lead","date":"2026-12-15","expectedRevision":"labels-pilot-v1","action":"Compare weekly annotation times with the unchanged approach."},
    "rule":{"minimumShortfallHoursPerWeek":3,"proposal":"Drop the trial labels on the duplicate sheets; keep labels-v1 for the full collection."},
    "observation":{"date":"2026-12-15","revision":"labels-pilot-v1","hoursSavedPerWeek":0}
  }
}
```

### Review a reversible pilot

Compare committing now, waiting for new information, and a staged action when all three are available. Record option costs, displaced work, effects on affected groups, what might change the decision, and when the decision is due. Record the original forecast separately from the dated verification and comparison observations. Review only the recorded revision with an assigned owner and matching verification date. If the scheduled check is missing, leave it open rather than recording zero. A shortfall equal to or above the recorded threshold can produce a reversal proposal, never an executed rollback. Preserve the decision and forecast even when the result contradicts them.

The next examples separate opportunity cost, participant burden, pre-collection reversal, and forecast history. For the follow-up example, record the reversal criterion and review the mock results before the first irreversible collection. The example does not schedule collection or change the protocol.

```json
{
  "annotation": {
    "options": [
      {"id":"new-scheme","staffHours":12,"displacedWork":{"task":"transcript checks","staffHours":8}},
      {"id":"unchanged-baseline","staffHours":4,"displacedWork":{"task":"transcript checks","staffHours":0}}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"tags-v1","rule":"Use existing tags."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional annotation lead","date":"2026-12-15","expectedRevision":"tags-v2-sample","action":"Compare weekly staff time with tags-v1."},
    "rule":{"minimumShortfallHoursPerWeek":2,"proposal":"Reverse the proposed adoption and continue tags-v1."},
    "observation":{"date":"2026-12-15","revision":"tags-v2-sample","hoursSavedPerWeek":0}
  },
  "measurement": {
    "options": [
      {"id":"extra-self-check","researcherHoursSavedPerWeek":3,"extraMinutesPerParticipant":6,"rollbackStaffHours":2},
      {"id":"retain-interview","researcherHoursSavedPerWeek":0,"extraMinutesPerParticipant":0,"rollbackStaffHours":0}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"measure-v1","rule":"Use the existing interview prompt."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional measurement lead","date":"2026-12-15","expectedRevision":"measure-v2-sample","action":"Check staff time records and fictional participant time logs; budget two staff hours to restore the prior form."},
    "rule":{"minimumShortfallHoursPerWeek":2,"proposal":"Remove the added self-check and restore the previous form."},
    "observation":{"date":"2026-12-15","revision":"measure-v2-sample","hoursSavedPerWeek":0}
  },
  "followUp": {
    "options": [
      {"id":"mandatory","workload":{"participantMinutesPerPerson":10,"analystHoursPerWeek":2},"laterInterpretability":{"participants":"Everyone can clarify their first answer.","analysts":"Can compare reasons across all mock responses."}},
      {"id":"optional","workload":{"participantMinutesPerPerson":0,"analystHoursPerWeek":5},"laterInterpretability":{"participants":"People who skip it have no recorded clarification.","analysts":"Missing clarifications may reflect who chose to respond, not a lack of reasons."}}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"follow-v1","rule":"Keep follow-up optional."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional follow-up lead","date":"2026-12-15","expectedRevision":"follow-v2-mock","action":"Compare analyst time on mock responses before irreversible collection."},
    "rule":{"recordedOn":"2026-12-01","beforeIrreversibleCollectionOn":"2026-12-16","minimumShortfallHoursPerWeek":2,"proposal":"Remove the mandatory setting before irreversible collection and keep follow-up optional."},
    "observation":{"date":"2026-12-15","revision":"follow-v2-mock","hoursSavedPerWeek":0}
  },
  "switchReview": {
    "options": [{"id":"try-batched-sorting"},{"id":"keep-existing-sort"}],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"sorting-v1","rule":"Sort batches individually.","recordedOn":"2026-11-25"},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional sorting lead","date":"2026-12-15","expectedRevision":"sorting-v2-sample","action":"Log the weekly time difference after two weeks."},
    "rule":{"minimumShortfallHoursPerWeek":3,"proposal":"Stop the trial of batched sorting and retain the prior sort rule."},
    "observation":{"date":"2026-12-15","revision":"sorting-v2-sample","hoursSavedPerWeek":0}
  }
}
```

From the checkout root, run `node --test test/research-decision-memory/scripts/check-reversible-research-choices.test.mjs` to check both sets using only local fixture data. Add `--test-name-pattern=F-272ddfc2825ad3fd` before the path for the brief and label pilot checks, or `--test-name-pattern=F-4879142130b8909f` for the other pilot checks.

<a id="revision-pinned-decision-records"></a>

## Research decision records

From the checkout root: `node --test test/research-decision-memory/scripts/check-revision-pinned-decision-records.test.mjs`.

The shared fixture uses invented records for a card-sorting project. The functions in `scripts/check-revision-pinned-decision-records.mjs` project supplied records in memory. They do not fetch artifacts, run experiments, validate scientific claims, authenticate people, grant access or change a recorded decision. Treat the project scope and its allowed projects as inputs from the caller, not from the records. References are `{id, revision}` pairs; artifact revisions have meaning only inside their project.

### Link claims and plan a follow-up

- `evidencePack` reads an exact claim and projects its declared links in input order, up to a caller-supplied limit of 1–50 entries. Put the records that must be visible first; the receipt counts omitted links. Missing, out-of-scope and ambiguous targets do not fall back to another revision. A discard carries its reason. A reproduced result fits `empirical-support`, not `formal-proof`; a declared proof fits the latter without any check of correctness.
- `directionReview` compares original and proposed criteria against exact input pins. Preserve both criteria and the alternative that earlier reviews left out. Name a single decision owner; the recommendation is not an approval.
- `proposeNextTest` compares the exact plan pins of supplied run records and separates eligible results from incompatible or unverified runs. It reuses the local campaign receipt to recognize a checked null with matching bytes. Give one candidate test and its rationale; the projection attaches eligible exact references only when it has at least two distinct comparable completions and a valid null. It does not adjudicate the rationale or authorize execution.
- `beliefUpdate` applies a supplied likelihood ratio to binary prior odds. Report the posterior and its threshold comparison next to the named follow-up. Crossing the threshold is not execution authority; the calculation does not validate how the prior, likelihood ratio or threshold was obtained.

### Reconcile revision changes

- `readingLedger` sorts supplied shortlist revisions by recorded date. Normalize DOI forms for identity matching only; a note match must still resolve to the explicitly pinned revision. Each row retains its report revision, repeat marker, reading tier and independent appraisal. No DOI lookup is performed.
- `reviewRule` requires a unique current revision of the named rule in scope and an exact same-rule predecessor marked superseded. Cite the current rule; show the predecessor as history, not a second binding rule.
- `obligationChange` records the pinned old and amended excerpts, the single linked study, the effective date, the internal date and the review owner. Potential applicability stays open. Authorized institutional interpretation and checked closure evidence must come from outside this projection.
- `revisitAccessPivot` preserves the original objective, prior scope and parked test after expiry. A broken measurement does not settle the causal premise; record a proposed replacement test separately. Only the exact, scope-matching synthetic access trigger can move the example from parked to reopened for review. This models a state transition, not a real grant or evidence of permission.
- `glossaryDecision` carries a scoped definition only where a pinned schema and prior decision agree. Leave competing terms unresolved when the same records do not cover them. `stageBrief` shows a decision in a stage block only for that stage's exact pinned artifact. A new revision changes that block, not other stages or the history.
- `coauthorReview` preserves proposals and dissent and names a decision owner. Record whether the old acceptance still applies; a material change in the supplied claim scope invalidates it for the new candidate. This is a revision/scope check, not automatic semantic review or a new acceptance.

### Check a synthetic archived receipt

`checkSignedReceipt` checks the exact UTF-8 receipt bytes under an Ed25519 public key whose SHA-256 over DER SubjectPublicKeyInfo was pinned separately. A passing signature and a matching separately supplied policy revision are different checks. Keep key ownership and action authorization as `not-assessed` regardless of the signature outcome. The fixture uses throwaway keys and includes altered bytes, a signature under the wrong key, and the right signature paired with a stale policy expectation. It proves nothing about an actual signer, policy or action.

<a id="rollout-and-adoption-review"></a>

## Rollout and adoption review

### Rollout proposal and rollback

Record training status, the responsible owner, the handoff revision, and the review date for each team. Cart Alpha is trained but remains `proposed`; the Alpha lead owns `alpha@1` and the January 9 recheck. Cart Beta stays `paused-training` with the Beta lead, `beta@1`, and a January 10 recheck. Record the rollback separately: the screening lead owns restoration to `screening checklist@1` and the January 12 recheck. These are declared handoffs, not an authorized release or an executed rollback.

### Screening rates on the same cohort

Divide both the screening count and the error count by the eligible item count. Compare rates only when the frozen cohort basis and eligible count both match. In the synthetic 20-item cohort, screening coverage goes from 12/20 to 16/20 and errors per eligible item from 3/20 to 2/20. Reject a different cohort even if its count matches; reject a changed eligible count even if the cohort label matches. If the follow-up is missing or invalid, leave the comparison open.

### Later use and bypass evidence

Assess adoption separately from the rollout proposal. Count only later, permitted, eligible items. Require a cited use record for the handoff revision before counting the item as verified use. In the sample, `cart-31@1#handoff` records use of `checklist@2`, while `cart-32@1#old-checklist` records a bypass. Report one verified use out of two, and leave the bypass follow-up open under the screening lead. Missing or stale evidence means use is unverified, not that a bypass was observed. An empty eligible set has no rate. These fixture observations do not establish actual adoption.

### Replay from the checkout

From the repository root, run `node --test --test-name-pattern='3bbfe18c|52a189ec|7e0b5665' test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. The `reviewRollout` criteria `3bbfe18c` and `52a189ec` check the training pause, matched-denominator rules, and rollback handoff. The `observeAdoption` criterion `7e0b5665` checks revision-bound use and an open bypass follow-up. These local synthetic checks cover the original and consolidated requirements, are separate from the reversible pilot contract, and do not assign ledger credit.

<a id="scoped-decision-record-drafts"></a>

## Draft evidence records for research decision memory

Use `../scripts/check-scoped-decision-record-drafts.mjs` from this skill for local, read-only projections of explicitly selected and annotated records. These functions do not collect notes, interpret raw transcripts, verify consent, authenticate sources, or evaluate an actual approval. Keep the revision-qualified locators with the excerpts in the approved workspace.

### Prepare the inputs

- `draftImprovement({ scope, topic, recommendation, notes })`: Supply a reviewer-written recommendation and notes tagged `support` or `contrary`. Each note must carry the same scope and topic, affirmative consent, an excerpt and a locator. Two distinct supporting locators are required. The draft cites recurrence separately from contrary evidence, including corrections. It preserves supplied verification markers and timestamps without treating a correction as deletion or supersession. A draft always has a null disposition and holds promotion for an explicit human review; this helper cannot approve or apply it.
- `recordMeeting({ authorized, entries })`: Supply an authorized, annotated excerpt; each entry has a kind, locator and excerpt. Preserve proposals, dissent, later confirmed decisions and open questions separately. Only recorded `confirmedOwner` and `confirmedDue` fields assign an action; missing values stay null. A `tentative-file-request` stays `not-filed`, with no write or delivery. A confirmed decision in the excerpt is not an approval issued by this helper.
- `recordConsultation(affected)`: Supply affected roles, incentives, decision-critical flags and any located replies. Preserve contradictory replies and missing roles explicitly. A missing critical reply leaves the packet incomplete; even a packet ready for review carries no implied consent or authority.
- `recordFailedHandoff({ observations, hypothesis, verification })`: Supply located timestamped observations, an unsupported hypothesis and a verification action with a recorded owner, criterion and due date. Order the timeline by observed time, leave the cause unknown and keep verification open. For the separate closeout step, a done label is insufficient: a verified passing check with an evidence locator must match the current criterion before closure. Carry unchecked actions forward with their owner and date, and retain dissent.

### Replay the synthetic cases

From the checkout root:

```sh
node --test --test-name-pattern 'F-1928a229|F-3e2fff78|10a7388c consolidated' test/research-decision-memory/scripts/check-scoped-decision-record-drafts.test.mjs test/research-decision-memory/scripts/check-independent-review-and-evidence-linked-closeout.test.mjs
```

The first test file exercises the draft records and dated verification action. The companion closeout case distinguishes a verified current check from absent, unverified and stale checks. The proposal cases compare rule bytes before and after and check that source notes are unchanged. These are local synthetic replays, not real approval, release authority, monitoring, filing, delivery, deletion, promotion or agent activation.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Reversible research choices](#reversible-research-brief-and-pilot-review)
- [Decision and handoff checks](#decision-and-handoff-checks)
- [Project-scoped decision lookups](#project-scoped-decision-lookups): decision history, attributed evidence, and effective-date queries.
- [Campaign status receipts](#campaign-status-receipts): recorded budget, attempt outcomes, unexecuted proposals, and owner disposition.
- [Draft evidence records for research decision memory](#scoped-decision-record-drafts)
- [Missing-measurement interface](#interface-decision): measured-cart mean, real zero, and rejected zero fill.
- [Decision option risks](#consequential-decision-pre-mortem) and [advisory tradeoffs](#advisory-tradeoff): precommitment triggers, dissent, and unresolved feasibility.
- [Rollout handoffs](#rollout-proposal-and-rollback), [screening rates](#screening-rates-on-the-same-cohort), and [later use or bypass](#later-use-and-bypass-evidence): keep release proposals distinct from adoption evidence.
- [Review decisions and close research actions](#independent-review-and-evidence-linked-closeout)
- [Research decision records](#revision-pinned-decision-records)
- [Decision stewardship records](#byte-pinned-decision-stewardship)
- [Research decision follow-up](#decision-follow-up-and-closure)
