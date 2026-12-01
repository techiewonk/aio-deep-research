# Criterion-linked screening replay

This offline exercise uses three fictional reports about a paper-folding guide. The two abstracts are for retrieval triage only. Eligibility is a separate review of pinned full text; a report with only metadata remains pending, even if its title seems decisive.

From the study-screening skill directory, run `node scripts/check-criterion-linked-screening-replay.mjs` to replay the example below. No search is run. The checker verifies record consistency and locates exact excerpts; it does not determine whether an excerpt justifies the reviewer’s judgment.

1. Freeze the protocol and assign each eligibility rule a stable criterion ID. In abstract triage, award one point for each distinct signal backed by a quote: adult participants (`C-POP`) and a timed task (`C-MEASURE`). In this exercise, one or more points means `advance`; otherwise `hold` for human review. A triage score is not an eligibility judgment.
2. In full-text review, record the reviewer’s criterion-level judgment (`met` or `not-met`) and its source revision, one-based page number, and verbatim excerpt. Reassess changed documents against their new revision; do not reuse a locator from a different revision. Here, any unassessed criterion keeps the review pending; a complete review includes only when every criterion is met.
3. Keep a metadata-only report pending and record the missing full text as the reason. Do not supply criteria judgments based on its title. This replay is not a final selection count.

Each revision is the SHA-256 of the UTF-8 bytes of `JSON.stringify()` on the relevant JSON value: the protocol criteria array, the abstract string, or the ordered full-text pages array. Printed page labels in a real source may differ from the one-based positions used here. `FOLD-A` scores 1 and is included on full-text review; `FOLD-B` scores 2 but is excluded on full-text review; `FOLD-C` is unscored and pending.

```json
{
  "schemaVersion": 1,
  "protocol": {
    "revision": "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a",
    "criteria": [
      { "id": "C-POP", "rule": "Participants are adults." },
      { "id": "C-MEASURE", "rule": "Task completion time is measured." }
    ]
  },
  "reports": [
    {
      "id": "FOLD-A",
      "abstract": {
        "revision": "762a764faa083c6d32fcc48efeeb63c686d6c3cae9e2f21e945d7da073310a4d",
        "text": "Adults tried a folding guide. The abstract discusses ease of use.",
        "signals": [{ "criterionId": "C-POP", "quote": "Adults tried a folding guide." }]
      },
      "fullText": {
        "revision": "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2",
        "pages": ["Methods: Volunteers were all at least 18 years old.", "Measures: A stopwatch recorded each task completion time."]
      },
      "review": {
        "protocolRevision": "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a",
        "assessments": [
          { "criterionId": "C-POP", "judgment": "met", "revision": "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2", "page": 1, "quote": "Volunteers were all at least 18 years old." },
          { "criterionId": "C-MEASURE", "judgment": "met", "revision": "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2", "page": 2, "quote": "A stopwatch recorded each task completion time." }
        ]
      }
    },
    {
      "id": "FOLD-B",
      "abstract": {
        "revision": "53f6cb7d3349c4737d2c8484ed8b512abe41c9a2fdd048ff2ff923d204341b46",
        "text": "Adults tried a folding guide. The abstract reports a timed task.",
        "signals": [{ "criterionId": "C-POP", "quote": "Adults tried a folding guide." }, { "criterionId": "C-MEASURE", "quote": "a timed task" }]
      },
      "fullText": {
        "revision": "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04",
        "pages": ["Methods: All participants were aged 12 to 15.", "Measures: A stopwatch recorded each task completion time."]
      },
      "review": {
        "protocolRevision": "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a",
        "assessments": [
          { "criterionId": "C-POP", "judgment": "not-met", "revision": "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04", "page": 1, "quote": "All participants were aged 12 to 15." },
          { "criterionId": "C-MEASURE", "judgment": "met", "revision": "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04", "page": 2, "quote": "A stopwatch recorded each task completion time." }
        ]
      }
    },
    {
      "id": "FOLD-C",
      "title": "A paper-folding guide for children",
      "abstract": null,
      "fullText": null,
      "review": null
    }
  ]
}
```
