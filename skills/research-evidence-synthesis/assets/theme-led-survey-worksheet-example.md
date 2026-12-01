# Theme-led literature survey worksheet

This worked example uses a fictional local archive of paper-folding workshop reports. The journal names, records and passages are invented. The goal is to produce a thematic account that a reviewer can trace to the searched issue records, not a pooled result or a claim about real workshops.

## Question and search routes

Did a printed folding guide shorten completion time in the observed workshops? What conditions might explain the disagreement? Run the first five routes in order; count a failed attempt against the cap. The four `tag` routes match exact tags across **available** issues. Report an exact empty result only for that named, completely scanned set; it excludes the inaccessible issue. The two lenses are prompts for the **same reviewer**, not independent reviews or additional sources.

| Route | Subsection or purpose | Query question | Expected outcome |
| --- | --- | --- | --- |
| M | Methods and timing | Which records describe paired timing? (`paired-timing`) | A, B; both compare timing with and without the guide, but in different workshops |
| C | Counterevidence | Which records could challenge or qualify a speed benefit? (`countercheck`) | B, C; B gives an opposite result, and C describes storage only |
| E | Search for video timing | Does an available issue index a video timing record? (`video-timing`) | Completed scan; zero matches in the available issue set |
| X | Archive exception | Can the Fold Ledger 2024-Q3 issue be read? | Read fails; no result count |
| T | Storage theme | Which records describe storage? (`storage`) | C alone; thin storage theme |
| F | Storage follow-up | Is there a second record about reuse of stored guides? (`reuse`) | Unrun at the five-attempt cap; do not infer any result |

## Evidence matrix and merged outline

| Record and passage | Stance on shorter completion time | Query routes |
| --- | --- | --- |
| A, `/0/passage` | Supports in the Maple workshop | M |
| B, `/0/passage` | Contradicts in the Birch workshop | M, C |
| C, `/0/passage` | Absent: the report describes storage but does not measure time | C, T |

Under **Guide and completion time**, combine Methods and timing with Counterevidence in one narrative. List B once in the bibliography and retain both M and C as its routes. Keep **Storage** separate because C provides no timing comparison.

## Checked toy survey

In the Maple workshop the guide shortened completion time [A], whereas in the Birch workshop it lengthened completion time [B]. These results differ by workshop; they do not establish a direction for workshops in general. The storage report [C] did not measure completion time, so it neither supports nor contradicts a speed benefit.

Only one available record describes storage [C]. This theme is thin, not empty. At the attempt cap, leave route F unrun and attach it to this theme for a later pass. The completed video timing search (E) was empty in the available issue set; the failed issue read (X) provides no evidence about that issue's coverage.

Reject this coherence edit even though it retains the citation: “In all workshops the guide shortened completion time [A].” The passage cited as A describes Maple alone. Keep the workshop-specific claim in the checked survey.

## Coverage and toy bibliography

| Journal | Planned issues (2023–24, Q1–Q4) | Readable | Inaccessible | Relevant records in readable issues |
| --- | ---: | ---: | --- | --- |
| Paper Forms Quarterly | 8 | 8 | None | 2: A, C |
| Fold Ledger | 8 | 7 | 2024-Q3 | 1: B |

- A: Paper Forms Quarterly, 2023-Q2, “Maple paired timing,” `/0/passage`.
- B: Fold Ledger, 2024-Q1, “Birch paired timing,” `/0/passage`.
- C: Paper Forms Quarterly, 2024-Q4, “Guide storage log,” `/0/passage`.

## Replay data

Expand both journals over both years and four quarters. Materialize an empty record array for each readable issue not listed under `records`; leave the inaccessible issue file absent. In a replay, pin each cited passage to the SHA-256 of the issue bytes and the JSON Pointer shown above. Do not substitute an empty array for a missing issue file.

```json
{
  "journals": {"forms": "Paper Forms Quarterly", "fold": "Fold Ledger"},
  "years": [2023, 2024],
  "unavailable": "fold-2024-Q3",
  "cap": 5,
  "routes": [
    {"id": "M", "tag": "paired-timing"},
    {"id": "C", "tag": "countercheck"},
    {"id": "E", "tag": "video-timing"},
    {"id": "X", "issue": "fold-2024-Q3"},
    {"id": "T", "tag": "storage"},
    {"id": "F", "tag": "reuse"}
  ],
  "records": {
    "forms-2023-Q2": [{"id": "A", "title": "Maple paired timing", "tags": ["paired-timing"], "stance": "supports", "passage": "In the Maple workshop the guide shortened completion time."}],
    "fold-2024-Q1": [{"id": "B", "title": "Birch paired timing", "tags": ["paired-timing", "countercheck"], "stance": "contradicts", "passage": "In the Birch workshop the guide lengthened completion time."}],
    "forms-2024-Q4": [{"id": "C", "title": "Guide storage log", "tags": ["countercheck", "storage"], "stance": "absent", "passage": "Guides were stored in the tray; completion time was not measured."}]
  }
}
```
