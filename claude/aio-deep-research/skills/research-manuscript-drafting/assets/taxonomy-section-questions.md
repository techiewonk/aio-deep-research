# Taxonomy to subsection brief

Before drafting, turn each retained taxonomy leaf into reader questions, evidence requirements, and pass conditions. Keep an unsupported subsection visible rather than treating a fitting word budget, a placed display, or a recorded approval as a substitute for evidence.

## Synthetic example: tile sorting

| Subsection and focus | Reader questions | Required evidence | Pass condition |
| --- | --- | --- | --- |
| Methods: tile sorting | How was tile sorting performed? What inputs and decision rules were used? | Dated procedure covering the inputs and sorting and tie rules. | A reader can reconstruct the procedure and its boundaries, and every claim has current evidence and no open dispute. |
| Synthesis: coverage across tile sets | What do the records show about coverage across tile sets? Where does the evidence stop or disagree? | Pinned comparisons identifying the observed sets, coverage limits, and any counterexamples. | The conclusion stays within the observed cases and acknowledges disagreements or missing coverage. Every claim has current evidence and no open dispute. |

The Methods procedure table is placed in Methods and has a pinned source for the sorting and tie claims. The coverage table is placed in Synthesis for the disputed “every set” claim but has no source. The Synthesis editor owns both the unresolved claim and the unfulfilled table; the Synthesis subsection has no supporting source. Do not fill either gap by inference.

Remove the tag appendix in a declared scope reduction and retain the reviewed Methods and Synthesis sections with their order, allocations, claims, and pins unchanged. A recorded approval of the base plan does not carry over. Even a fresh plan approval does not remove the evidence and display blockers; the revised allocation is 220 of 250 words.

### Roster gated support and dissent

Use the [classification replay](manuscript-revision-handoffs.md#manuscript-draft-and-handoff-checks) to check the supplied placements against the supplied category roster. Exclude a misplaced record from the subsection evidence pack without silently reassigning it. Give dissent its own locator and block only sections that lack a correctly placed supporting record. Roster agreement does not appraise the record, assign new work or prove actual approval.

## Run the check

```sh
node skills/research-manuscript-drafting/scripts/check-taxonomy-section-questions.mjs TAXONOMY BASE_PLAN REVISED_PLAN CLAIMS SOURCES [REVIEW]
```

`BASE_PLAN`, `REVISED_PLAN`, and optional `REVIEW` follow the [manuscript plan checker](../scripts/check-manuscript-plan.mjs). Both plans pin the same local `CLAIMS` and `SOURCES` files and use exact byte spans. Supply a UTF-8 JSON `TAXONOMY` record (up to 16 KiB) with these fields:

- `kind`: `taxonomy-section-questions`; `schemaVersion`: `1`.
- `revision`: `basePlanSha256`, `revisedPlanSha256`, `reason`, `removedSectionIds`, and `reviewedSectionIds`. Use SHA-256 of the exact plan bytes. The revised section sequence must be the base sequence minus only the declared removals. The checker compares each declared reviewed section's complete plan record.
- `sections`: ordered leaves, each with `sectionId`, `category` (`methods` or `synthesis`), and a plain-text `focus`. Supply one leaf per revised section.
- `displayDecisions`: ordered placements, each with `displayId` and `claimIds` belonging to the display's section. The plan provides the section, owner, and exact source pin, or `null` for an unfulfilled display.

Exit `0` means no checked blockers; `1` gives a JSON handoff with blockers and owners; `2` rejects invalid records or mismatched revision pins. The handoff reports the taxonomy digest separately. A plan approval applies only to the plan bytes. The checker verifies pins and structural coverage; a reviewer must still judge whether the text actually supports the assertions and meets the stated pass conditions.
