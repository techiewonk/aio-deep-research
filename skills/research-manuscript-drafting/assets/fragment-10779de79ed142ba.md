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
