# Six-page manuscript plan

Check an abstract-to-appendix allocation before drafting. The page plan records **planned space**, not the length of a built manuscript. No files are rendered, compiled, or modified.

## Prepare the records

First prepare the evidence-linked `manuscript-plan` JSON, the claim snapshot, and the evidence snapshot used by `check-manuscript-plan.mjs`. Give both figures a section, an owner, and an exact source span. For an unsupported scaling claim, leave `evidence` empty and record the missing experiment or analysis and its owner in the claim's `open` item. A planned experiment is not a result.

Create a UTF-8 JSON page plan with four fields:

- `kind`: `manuscript-page-plan`
- `schemaVersion`: `1`
- `manuscriptPlanSha256`: the independently recorded lowercase SHA-256 of the exact manuscript plan file. That file, in turn, pins the claim and evidence snapshots.
- `sections`: 2–24 ordered `{ "sectionId": "…", "quarterPages": 1 }` records. Use unique IDs. Begin with `abstract` and end with `appendix`. Reserve space for any claim-free sections here, and include every section from the evidence-linked plan in its original order. Each allocation is a positive whole number of quarter-pages; all must sum to 24. Include the figures' space in their respective section allocations.

For example, a synthetic six-page outline could use:

| Section ID | Quarter-pages | Notes |
| --- | ---: | --- |
| `abstract` | 1 | Summary |
| `introduction` | 3 | Scope |
| `methods` | 4 | Figure 1: setup |
| `results` | 8 | Figure 2: bounded observations |
| `discussion` | 4 | Scaling claim withheld; `analysis-owner` still needs to run the scaling experiment |
| `references` | 2 | References |
| `appendix` | 2 | Supplementary detail |

Inspect the plan and its findings before recording a decision. Keep the declaration in a **separate** UTF-8 JSON file with `kind` set to `manuscript-page-plan-review`, `schemaVersion` set to `1`, and fields `pagePlanSha256`, `reviewerId`, and `decision`. Use the independently retained SHA-256 of the exact reviewed page-plan bytes, the declaring reviewer's ID, and `approved`, `pending`, or `declined`. Do not refresh a stale pin to bypass review. Changes to the allocation bytes, including whitespace, need a new declaration; changes to the manuscript plan also need a new page-plan pin. A declaration is not authenticated and cannot clear evidence findings.

### Separate figure and prose allotments

In the [venue overlay example](draft-preflight-and-outreach.md#evidence-and-manuscript-preflight), track prose and figure quarter-pages separately before adding them (up to eight figure quarter-pages within 24 total). Reconcile the sum with the section allocations above without counting figure space twice. Check each section against its own allotment even when the total fits. Map each planned figure to an adjudicated claim and exact supporting locator; preserve unresolved figures as owned blockers, not drafts or silently omitted rows. This is planned space with no rendered observation. The overlay does not add fields to the page-plan schema above.

## Run the check

```sh
node skills/research-manuscript-drafting/scripts/check-manuscript-page-plan.mjs page-plan.json manuscript-plan.json claims.txt evidence.txt
node skills/research-manuscript-drafting/scripts/check-manuscript-page-plan.mjs page-plan.json manuscript-plan.json claims.txt evidence.txt page-review.json
```

Use trusted local paths. Each page-plan or page-review record is limited to 32 KiB; the underlying checker limits its inputs to 256 KiB each. Extra fields and duplicate JSON keys are rejected. Exit `0` means the declared plan-review gate passed, `1` returns a JSON report with blockers, and `2` indicates an invalid input or checker error. The report separates `plannedPages` from `renderedPages` (always `null` here). For actual page count and placement, measure the final venue-formatted render separately; this check is not a submission or release decision.
