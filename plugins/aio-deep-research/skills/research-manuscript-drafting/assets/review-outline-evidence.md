# Check a review outline before drafting

Use this planning check when the input is review evidence and no new data collection is proposed. Declare both facts explicitly; the checker does not infer them from manuscript text. It does not select or check a proposal or empirical manuscript route.

From the manuscript-drafting skill directory, run:

```text
node scripts/check-review-outline-evidence.mjs review-evidence no-proposed-data-collection PLAN CLAIMS SOURCE [REVIEW]
```

Use the local `manuscript-plan` and optional `manuscript-plan-review` v1 records described in [the drafting skill](../SKILL.md). The helper delegates their validation to `check-manuscript-plan.mjs`; the whole-file SHA-256 pins for `CLAIMS` and `SOURCE`, exact UTF-8 byte anchors, budget, owned open items, and optional approval of the exact `PLAN` bytes still apply. The helper does not edit any input or record an approval.

- Use canonical IDs `review-question`, `review-methods`, `appraisal`, `limitations`, `discussion`, and `conclusion` as applicable. Name each theme `theme-<id>`. Appraisal, limitations, and at least one theme must have separate slots. Titles are for readers: a proposal-only `data-collection` slot cannot become appraisal by changing its title.
- In theme claims, use `evidence` pins only for sources the reviewer has identified as primary support for those claims. Keep secondary context in a non-theme slot. If primary evidence is missing, leave `evidence` empty and use `open` to record an owner and reason. The claim and its theme's word allocation remain visible; the theme is `blocked`. The checker validates the recorded pins, not the source's role or claim support.
- Slots outside the review outline are reported in `excludedSectionIds`; they and displays assigned to them are omitted from the returned review outline. `submittedWords` counts the submitted plan's allocations; `allocatedWords` counts the review outline's allocations. Exclusions are blockers, not silent corrections: revise the plan and request approval for its new bytes.

## Synthetic example

A toy archive contains a primary record for Tray A and an inventory of the archive's coverage, but no primary record for Tray B. The outline assigns 120 words to Tray A, 100 to Tray B, and 40 to a separate limitations slot. The two placed displays are the Tray A table and an inventory table in limitations. Of the three seeded claims, only Tray B's is unsupported; `archive-reviewer` owns the open item. The inventory supports a statement about record coverage, not a claim about Tray B's contents. In the incomplete outline the checker selects `review`, reports missing appraisal, preserves Tray B's 100 words and blocked disposition, and leaves the outline `not-ready` even with a matching approval declaration.

### Located support and bounded gap

Carry exact appraised passages into supporting themes; use the [narrative coverage example](review-narrative-evidence-coverage.md) for the appraised “Three of eight clay tiles split in this tray” (Tray log, line 2). In the [mixed-depth outline replay](draft-preflight-and-outreach.md#evidence-and-manuscript-preflight), the observed claim has `Results, line 2`. Preserve the bounded gap there: “The held Tray A record has no repeat count for that tray.” The other item's `Abstract, line 1` documents reading coverage, not the uninspected mechanism; leave that theme blocked with its owner. Neither record shows that the broader literature lacks evidence.

Exit 0 means `recorded-review-ready` for the supplied records, not authorization to draft or a scientific appraisal. Exit 1 means blockers remain or the input declarations do not select the review route. Use `other-evidence` or `proposed-data-collection` in the corresponding argument when either declaration does not hold. Exit 2 means the inputs could not be checked.
