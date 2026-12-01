# Adapt one held result for outreach

These are local drafts for a fictional scheduling exercise, not a real study or a release. The fixed paper excerpt below defines the endpoint for this exercise and uses the comparison in the held record from [the two-audience handoff](two-audience-result-handoff.md). Use the held record for the values and limits; don't treat the drafts as independent evidence.

For each format, keep the comparison, sample limit, and uncertainty together. Explain the endpoint in everyday words in the public copy. Report its body word count separately from the comprehension question, and ask that question without giving the reader the answer. Record why supporting detail was left off the slide. Keep an unapproved quote out of both headline and lead; its presence in a review record is not approval.

## Fixed toy paper excerpt

```json
{
  "id": "toy-scheduling-paper:r1",
  "resultId": "toy-token-delay:r1",
  "endpoint": "Seconds from when a job was ready until it began.",
  "scope": "Three toy runs only.",
  "uncertainty": "It is uncertain whether the difference would recur."
}
```

## Drafts and decisions

```json
{
  "paperId": "toy-scheduling-paper:r1",
  "publicSummary": {
    "wordCount": 120,
    "body": "In three toy runs only, the average wait was 2 seconds shorter when jobs were sent in groups. The comparison was with a fixed schedule. The wait here means the time from when a job was ready until it began. We do not know if the same difference would show up in other runs. These were practice runs, not a test of a system people rely on. The comparison looks only at the time before a job starts. It does not tell us how long the job itself takes. The finding is a reason to look again, not a reason to change how jobs are sent. The test used made up jobs to show how the two schedules were compared.",
    "question": "In your own words, when did the wait clock start and stop?"
  },
  "slide": {
    "caption": "In three toy runs only, the average wait was 2 seconds shorter with grouped jobs than with a fixed schedule. We do not know if the same difference would show up in other runs.",
    "omittedDetail": "The individual wait times for each run are left off the slide so the main comparison and its caveat can be read at a glance; the numbers remain in the held result."
  },
  "press": {
    "headline": "Shorter average wait with grouped jobs in three toy runs",
    "lead": "In three toy runs only, the average wait was 2 seconds shorter with grouped jobs than with a fixed schedule. We do not know if the same difference would show up in other runs.",
    "quoteReview": {
      "attribution": "Fictional scheduling lab",
      "proposedText": "We expect this to work everywhere.",
      "decision": "pending",
      "disposition": "omit from headline and lead"
    }
  }
}
```

Count body words as contiguous ASCII letters or digits for this example. The test's plain-language screen checks sentence length and avoids a short list of technical terms. A version that deletes the uncertainty sentence still passes that screen and falls under the length cap, but fails the separate evidence check. The screen is not a readability grade or a substitute for asking a reader. No reader response, quote approval, or release is recorded.

## Held derivative review

Freeze the authoritative result and its locator. Record revision, population, signed effect with unit, comparator, limitation and lower/upper uncertainty bounds. Independently transcribe those fields from each draft into its own `facts` record alongside `id`, `locale` and `prose`. Mark missing fields unknown rather than filling from the source. Keep expected and observed values distinct; identify the exact source line for a changed comparator, dropped caveat or strengthened claim. In the [two-draft replay](derivative-and-methods-provenance.md#prepare-a-derivative-fidelity-record), expanding enrolled ages 20–29 to all adults and dropping a caveat are independent failures. The [literal replay](manuscript-revision-handoffs.md#manuscript-draft-and-handoff-checks) detects the seeded `associated with` to `caused` change; it is not an arbitrary meaning checker.

Bind review to the exact source and each draft, including its prose; a source change reopens both, while a draft change reopens that draft's review. Where review also covers audience or an exact visual, bind those inputs in the same record and reopen on change. A matching record cannot clear a finding or release a corrected draft. For locale caps and byte-surrogate selection, use the separate [bilingual package check](evidence-linked-abstract-replay.md#held-bilingual-package).

Map each outreach question to a located finding or leave it open; retain the audience's question and needed definitions. For disagreeing observations, attribute each to its own record and setting without inventing an explanation. In the [public summary example](manuscript-revision-evidence.md#prepare-a-public-summary-without-overstating-the-result), carry the three-run scope and uncertainty about recurrence into the summary and caption plan; leave the causal question unanswered. A changed visual reopens review even if the text still matches.

In the [release worklist](draft-preflight-and-outreach.md#outreach-and-release-handoff), review headlines for causal or universal wording and keep unsigned quotes outside drafts. For a reused figure record exact revision, source locator, proposed alt text and permission; hold missing reporting items and unchecked embargo separately. Actual audience-understanding evidence, editorial clearance and scope-specific distribution permission are separate observations. No send, approval or export follows from these local checks.
